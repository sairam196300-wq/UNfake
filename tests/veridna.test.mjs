import assert from 'node:assert/strict';
import {
  buildCanonicalPayloadString,
  computeJwkFingerprint,
  hexToBytes,
  signCanonicalPayload,
  verifyCanonicalSignature,
} from '../src/lib/veridnaCrypto.js';
import {
  buildFramedBytes,
  computeCanonicalPixelHash,
  embedBytesIntoRgbLsb,
  embedDnaIntoImageData,
  extractVdnaPayload,
  getRgbLsbCapacityBytes,
  verifyImageDataDna,
} from '../src/lib/lsbStego.js';

function makeSyntheticImageData(width, height, alphaValue = 200) {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < data.length; i += 4) {
    const px = i >> 2;
    data[i] = (px * 17 + 31) & 0xff;
    data[i + 1] = (px * 29 + 73) & 0xff;
    data[i + 2] = (px * 43 + 11) & 0xff;
    data[i + 3] = alphaValue;
  }
  return { width, height, data };
}

function cloneImageData(img) {
  return {
    width: img.width,
    height: img.height,
    data: new Uint8ClampedArray(img.data),
  };
}

async function makeKeyFixture() {
  const kp = await crypto.subtle.generateKey(
    { name: 'ECDSA', namedCurve: 'P-256' },
    false,
    ['sign', 'verify']
  );
  const publicJwk = await crypto.subtle.exportKey('jwk', kp.publicKey);
  const keyFingerprint = await computeJwkFingerprint(publicJwk);
  return {
    privateKey: kp.privateKey,
    publicKey: kp.publicKey,
    publicJwk,
    keyFingerprint,
  };
}

const results = [];

async function runCase(id, name, fn) {
  try {
    const detail = await fn();
    results.push({ id, name, pass: true, detail });
    console.log(`[PASS] ${id}) ${name}${detail ? ` — ${detail}` : ''}`);
  } catch (err) {
    results.push({ id, name, pass: false, detail: err.message });
    console.error(`[FAIL] ${id}) ${name} — ${err.message}`);
  }
}

await runCase(
  'a',
  'ECDSA P-256 key gen, SHA-256 fingerprint, canonical hex signing & verify',
  async () => {
    const key = await makeKeyFixture();
    assert.equal(key.privateKey.extractable, false, 'private key must be non-extractable');
    assert.match(key.keyFingerprint, /^[0-9a-f]{64}$/, 'fingerprint must be 64-char hex SHA-256');

    const fields = {
      assetId: 'vdna_unit_0001',
      pixelHash: 'a'.repeat(64),
      createdAt: '2026-12-22T12:30:00.000Z',
      keyFingerprint: key.keyFingerprint,
    };
    const { canonical, signatureHex } = await signCanonicalPayload(key.privateKey, fields);
    assert.equal(canonical, buildCanonicalPayloadString(fields));
    assert.match(signatureHex, /^[0-9a-f]+$/, 'signature must be lowercase hex');
    assert.equal(signatureHex.length % 2, 0, 'signature hex must have even length');

    const valid = await verifyCanonicalSignature(key.publicJwk, fields, signatureHex);
    assert.equal(valid, true, 'valid hex signature must verify');
    const rejected = await verifyCanonicalSignature(
      key.publicJwk,
      { ...fields, assetId: 'vdna_tampered' },
      signatureHex
    );
    assert.equal(rejected, false, 'modified canonical payload must fail verification');
    return `fp=${key.keyFingerprint.slice(0, 12)}…, sigHexLen=${signatureHex.length}`;
  }
);

await runCase(
  'b',
  'LSB steganography round-trip (RGB bit 0 only, alpha untouched, AUTHENTIC)',
  async () => {
    const key = await makeKeyFixture();
    const img = makeSyntheticImageData(48, 48, 213);
    const preHash = await computeCanonicalPixelHash(img);
    const embedded = await embedDnaIntoImageData(img, key, {
      assetId: 'vdna_roundtrip',
      issuedAt: '2026-12-22T12:31:00.000Z',
    });
    const postHash = await computeCanonicalPixelHash(img);
    assert.equal(preHash, postHash, 'masked pixel SHA-256 must stay invariant after LSB embedding');

    for (let i = 3; i < img.data.length; i += 4) {
      assert.equal(img.data[i], 213, `alpha byte at ${i} must remain untouched`);
    }

    const verify = await verifyImageDataDna(img, {
      localDeviceKey: key,
      dhashHex: 'c4a9f012e8b34710',
    });
    assert.equal(verify.status, 'AUTHENTIC');
    assert.equal(verify.signatureValid, true);
    assert.equal(verify.pixelHashMatch, true);
    assert.equal(verify.extracted.assetId, 'vdna_roundtrip');
    assert.equal(verify.extracted.pixelHash, embedded.pixelSha256);
    assert.equal(verify.extracted.signature_hex, embedded.signatureHex);
    assert.equal(verify.keySource, 'local_fallback');
    return `framed=${embedded.framedByteLength}B, capacity=${embedded.capacityBytes}B, status=${verify.status}`;
  }
);

await runCase(
  'c',
  'One-pixel tamper test (+2 on single RGB channel above LSB)',
  async () => {
    const key = await makeKeyFixture();
    const img = makeSyntheticImageData(48, 48, 255);
    await embedDnaIntoImageData(img, key, {
      assetId: 'vdna_tamper_px',
      issuedAt: '2026-12-22T12:32:00.000Z',
    });
    const tampered = cloneImageData(img);
    const targetIdx = 4000; // safely past header/payload region, R channel
    tampered.data[targetIdx] = (tampered.data[targetIdx] + 2) & 0xff;

    const verify = await verifyImageDataDna(tampered, { localDeviceKey: key });
    assert.equal(verify.signatureValid, true, 'embedded signature should still be valid');
    assert.equal(verify.pixelHashMatch, false, 'pixel hash must detect +2 single-channel change');
    assert.equal(verify.status, 'TAMPERED (pixel hash mismatch)');
    return `status=${verify.status}`;
  }
);

await runCase(
  'd',
  'Invalid signature test (alter 1 byte of signature_hex)',
  async () => {
    const key = await makeKeyFixture();
    const img = makeSyntheticImageData(48, 48, 255);
    const embedded = await embedDnaIntoImageData(img, key, {
      assetId: 'vdna_bad_sig',
      issuedAt: '2026-12-22T12:33:00.000Z',
    });

    const sigBytes = hexToBytes(embedded.signatureHex);
    sigBytes[0] ^= 0xff;
    const corruptedSigHex = Array.from(sigBytes)
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');

    const forgedImg = cloneImageData(img);
    const { framed } = buildFramedBytes({
      ...embedded.payload,
      signature_hex: corruptedSigHex,
    });
    embedBytesIntoRgbLsb(forgedImg, framed);

    const extracted = extractVdnaPayload(forgedImg);
    assert.ok(extracted, 'framed payload should still parse');
    const verify = await verifyImageDataDna(forgedImg, { localDeviceKey: key });
    assert.equal(verify.signatureValid, false, 'altered signature must fail ECDSA verify');
    assert.equal(verify.status, 'TAMPERED (invalid signature)');
    return `status=${verify.status}`;
  }
);

await runCase(
  'e',
  'Missing header / JPEG-like buffer test',
  async () => {
    const key = await makeKeyFixture();
    const plain = makeSyntheticImageData(32, 32, 255);
    assert.equal(extractVdnaPayload(plain), null);
    const verify = await verifyImageDataDna(plain, { localDeviceKey: key });
    assert.equal(verify.status, 'NO VERIDNA PAYLOAD FOUND');
    assert.equal(verify.extracted, null);
    return `status=${verify.status}`;
  }
);

await runCase(
  'f',
  'Capacity rejection test (tiny image buffer)',
  async () => {
    const key = await makeKeyFixture();
    const tiny = makeSyntheticImageData(10, 10, 255); // 37 bytes max RGB-LSB capacity
    const cap = getRgbLsbCapacityBytes(tiny.width, tiny.height);
    await assert.rejects(
      () => embedDnaIntoImageData(tiny, key, { assetId: 'vdna_tiny' }),
      /Image capacity too small/i
    );
    return `capacity=${cap}B cleanly rejected`;
  }
);

const failed = results.filter((r) => !r.pass);
console.log(`\nSummary: ${results.length - failed.length}/${results.length} tests passed.`);
if (failed.length > 0) {
  process.exit(1);
}
