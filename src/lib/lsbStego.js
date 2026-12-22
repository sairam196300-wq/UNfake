import {
  computePseudoDhashFromCanvas,
  sha256Hex,
  signCanonicalPayload,
  verifyCanonicalSignature,
} from './veridnaCrypto.js';

export const VDNA_MAGIC = [0x56, 0x44, 0x4e, 0x41]; // ASCII "VDNA"
export const VDNA_VERSION = 0x01;
export const VDNA_HEADER_BYTES = 9; // 4 magic + 1 version + 4 uint32BE length

/**
 * Loads an image File, Blob, or URL into an offscreen HTML5 Canvas
 * using willReadFrequently: true.
 */
export function loadImageToCanvas(source) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    let revokeUrl = null;

    if (source instanceof Blob) {
      revokeUrl = URL.createObjectURL(source);
    } else if (typeof source === 'string') {
      img.crossOrigin = 'anonymous';
    } else {
      reject(new Error('Unsupported image source.'));
      return;
    }

    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth || img.width;
        canvas.height = img.naturalHeight || img.height;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        ctx.drawImage(img, 0, 0);
        if (revokeUrl) URL.revokeObjectURL(revokeUrl);
        resolve({ canvas, ctx, width: canvas.width, height: canvas.height });
      } catch (err) {
        if (revokeUrl) URL.revokeObjectURL(revokeUrl);
        reject(err);
      }
    };

    img.onerror = () => {
      if (revokeUrl) URL.revokeObjectURL(revokeUrl);
      reject(new Error('Failed to decode image in canvas.'));
    };

    img.src = revokeUrl || source;
  });
}

/**
 * Maximum payload bytes storable in the LSB of R, G, and B channels only
 * (3 bits per pixel, skipping Alpha completely to avoid premultiplied-alpha issues).
 */
export function getRgbLsbCapacityBytes(width, height) {
  const totalBits = width * height * 3;
  return Math.floor(totalBits / 8);
}

/**
 * Canonical pixel hash:
 * Prepends big-endian uint32 width + height, then masks every R, G, and B byte
 * with `& 0xFE` (zeroing bit 0) while skipping Alpha, then computes SHA-256 hex.
 */
export async function computeCanonicalPixelHash(imageData) {
  const { width, height, data } = imageData;
  const pixelCount = width * height;
  const buffer = new Uint8Array(8 + pixelCount * 3);

  const view = new DataView(buffer.buffer);
  view.setUint32(0, width, false);
  view.setUint32(4, height, false);

  let out = 8;
  for (let i = 0; i < data.length; i += 4) {
    buffer[out] = data[i] & 0xfe;
    buffer[out + 1] = data[i + 1] & 0xfe;
    buffer[out + 2] = data[i + 2] & 0xfe;
    out += 3;
  }

  return sha256Hex(buffer);
}

export function buildFramedBytes(payloadObject) {
  const jsonBytes = new TextEncoder().encode(JSON.stringify(payloadObject));
  const framed = new Uint8Array(VDNA_HEADER_BYTES + jsonBytes.length);

  framed[0] = VDNA_MAGIC[0];
  framed[1] = VDNA_MAGIC[1];
  framed[2] = VDNA_MAGIC[2];
  framed[3] = VDNA_MAGIC[3];
  framed[4] = VDNA_VERSION;

  const view = new DataView(framed.buffer);
  view.setUint32(5, jsonBytes.length, false); // big-endian uint32 byte length
  framed.set(jsonBytes, VDNA_HEADER_BYTES);
  return { framed, payloadByteLength: jsonBytes.length };
}

export function embedBytesIntoRgbLsb(imageData, bytes) {
  const { width, height, data } = imageData;
  const maxBytes = getRgbLsbCapacityBytes(width, height);
  if (bytes.length > maxBytes) {
    throw new Error(
      `Image capacity too small: need ${bytes.length} bytes (${bytes.length * 8} RGB LSB bits), ` +
        `but this ${width}×${height} image only holds ${maxBytes} bytes.`
    );
  }

  const totalBits = bytes.length * 8;
  let bitIndex = 0;

  for (let i = 0; i < data.length && bitIndex < totalBits; i += 4) {
    for (let ch = 0; ch < 3 && bitIndex < totalBits; ch += 1) {
      const byteIdx = bitIndex >> 3;
      const bitPos = 7 - (bitIndex & 7); // MSB-first
      const bit = (bytes[byteIdx] >> bitPos) & 1;
      data[i + ch] = (data[i + ch] & 0xfe) | bit;
      bitIndex += 1;
    }
  }
}

export function readBytesFromRgbLsb(imageData, startByteOffset, byteCount) {
  const { width, height, data } = imageData;
  const maxBytes = getRgbLsbCapacityBytes(width, height);
  if (startByteOffset + byteCount > maxBytes) {
    return null;
  }

  const out = new Uint8Array(byteCount);
  const startBit = startByteOffset * 8;
  const endBit = startBit + byteCount * 8;

  for (let bitIdx = startBit; bitIdx < endBit; bitIdx += 1) {
    const pixelIdx = Math.floor(bitIdx / 3);
    const channel = bitIdx % 3; // R=0, G=1, B=2 (skip Alpha)
    const dataIdx = pixelIdx * 4 + channel;
    const bit = data[dataIdx] & 1;

    const relBit = bitIdx - startBit;
    const outByte = relBit >> 3;
    const outShift = 7 - (relBit & 7);
    out[outByte] |= bit << outShift;
  }

  return out;
}

/**
 * Extracts and parses the framed VDNA1 JSON payload from an ImageData buffer.
 * Returns null if magic header, version, length, or JSON syntax are invalid.
 */
export function extractVdnaPayload(imageData) {
  const header = readBytesFromRgbLsb(imageData, 0, VDNA_HEADER_BYTES);
  if (!header) return null;

  const magicMatches =
    header[0] === VDNA_MAGIC[0] &&
    header[1] === VDNA_MAGIC[1] &&
    header[2] === VDNA_MAGIC[2] &&
    header[3] === VDNA_MAGIC[3];
  if (!magicMatches) return null;

  const version = header[4];
  if (version !== VDNA_VERSION) return null;

  const view = new DataView(header.buffer);
  const payloadLength = view.getUint32(5, false);
  const maxBytes = getRgbLsbCapacityBytes(imageData.width, imageData.height);
  if (payloadLength === 0 || payloadLength > maxBytes - VDNA_HEADER_BYTES) {
    return null;
  }

  const payloadBytes = readBytesFromRgbLsb(
    imageData,
    VDNA_HEADER_BYTES,
    payloadLength
  );
  if (!payloadBytes) return null;

  try {
    const jsonText = new TextDecoder().decode(payloadBytes);
    const payload = JSON.parse(jsonText);
    const sigHex = payload?.signature_hex ?? payload?.signature;
    if (
      !payload ||
      typeof payload.assetId !== 'string' ||
      typeof payload.pixelHash !== 'string' ||
      typeof payload.keyFingerprint !== 'string' ||
      typeof payload.createdAt !== 'string' ||
      typeof sigHex !== 'string'
    ) {
      return null;
    }
    return {
      version,
      payloadLength,
      framedLength: VDNA_HEADER_BYTES + payloadLength,
      payload: {
        ...payload,
        signature_hex: sigHex,
      },
    };
  } catch {
    return null;
  }
}

export function canvasToPngBlob(canvas) {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) {
        reject(new Error('Browser failed to export lossless PNG blob.'));
        return;
      }
      resolve(blob);
    }, 'image/png');
  });
}

/**
 * Pure ImageData signing & RGB LSB embedding helper (used by both browser flow and tests).
 */
export async function embedDnaIntoImageData(
  imageData,
  deviceKey,
  options = {}
) {
  if (!deviceKey?.privateKey || !deviceKey?.keyFingerprint) {
    throw new Error('Device signing key is not initialized.');
  }

  const { width, height } = imageData;
  const pixelHash = await computeCanonicalPixelHash(imageData);
  const assetId = options.assetId || `vdna_${pixelHash.slice(0, 8)}`;
  const issuedAt =
    options.issuedAt ||
    (options.includeTimestamp === false
      ? '2026-01-01T00:00:00.000Z'
      : new Date().toISOString());

  const signingFields = {
    assetId,
    pixelHash,
    createdAt: issuedAt,
    keyFingerprint: deviceKey.keyFingerprint,
  };

  const { canonical, signatureHex } = await signCanonicalPayload(
    deviceKey.privateKey,
    signingFields
  );

  const payload = {
    v: 1,
    assetId,
    keyFingerprint: deviceKey.keyFingerprint,
    createdAt: issuedAt,
    pixelHash,
    signature_hex: signatureHex,
  };

  const { framed, payloadByteLength } = buildFramedBytes(payload);
  embedBytesIntoRgbLsb(imageData, framed);

  return {
    width,
    height,
    capacityBytes: getRgbLsbCapacityBytes(width, height),
    payloadByteLength,
    framedByteLength: framed.length,
    canonical,
    signatureHex,
    pixelSha256: pixelHash,
    issuedAt,
    payload,
  };
}

/**
 * Pure ImageData verification helper (used by both browser flow and tests).
 * Exact return statuses:
 * - 'AUTHENTIC'
 * - 'TAMPERED (pixel hash mismatch)'
 * - 'TAMPERED (invalid signature)'
 * - 'NO VERIDNA PAYLOAD FOUND'
 */
export async function verifyImageDataDna(
  imageData,
  { lookupPublicKey, localDeviceKey, dhashHex = null } = {}
) {
  const { width, height } = imageData;
  const computedPixelHash = await computeCanonicalPixelHash(imageData);
  const extracted = extractVdnaPayload(imageData);

  if (!extracted) {
    return {
      status: 'NO VERIDNA PAYLOAD FOUND',
      verdictKey: 'unverified',
      width,
      height,
      mediaWidth: width,
      mediaHeight: height,
      computedPixelHash,
      dhash: dhashHex,
      dhashHex,
      extracted: null,
      signatureValid: false,
      pixelHashMatch: false,
      keySource: 'none',
      keySourceLabel: 'No signer key needed (no payload embedded)',
    };
  }

  const { payload, payloadLength, framedLength } = extracted;

  let resolvedKey = null;
  let keySource = 'missing';
  let keySourceLabel = 'Public key not found in registry or local device';

  if (typeof lookupPublicKey === 'function') {
    try {
      const remote = await lookupPublicKey(payload.keyFingerprint);
      if (remote?.publicJwk) {
        resolvedKey = remote.publicJwk;
        keySource = remote.source || 'supabase';
        keySourceLabel =
          remote.sourceLabel || 'Verified against Supabase public key registry';
      }
    } catch (err) {
      keySourceLabel = `Registry lookup failed (${err.message})`;
    }
  }

  if (
    !resolvedKey &&
    localDeviceKey?.keyFingerprint === payload.keyFingerprint &&
    (localDeviceKey?.publicKey || localDeviceKey?.publicJwk)
  ) {
    resolvedKey = localDeviceKey.publicKey || localDeviceKey.publicJwk;
    keySource = 'local_fallback';
    keySourceLabel =
      'Local device public key (offline / not yet registered in Supabase)';
  }

  const signatureValid = resolvedKey
    ? await verifyCanonicalSignature(
        resolvedKey,
        {
          assetId: payload.assetId,
          pixelHash: payload.pixelHash,
          createdAt: payload.createdAt,
          keyFingerprint: payload.keyFingerprint,
        },
        payload.signature_hex
      )
    : false;

  const pixelHashMatch =
    computedPixelHash.toLowerCase() === payload.pixelHash.toLowerCase();

  let status;
  let verdictKey;
  if (!signatureValid) {
    status = 'TAMPERED (invalid signature)';
    verdictKey = 'tampered';
  } else if (!pixelHashMatch) {
    status = 'TAMPERED (pixel hash mismatch)';
    verdictKey = 'tampered';
  } else {
    status = 'AUTHENTIC';
    verdictKey = 'verified';
  }

  return {
    status,
    verdictKey,
    width,
    height,
    mediaWidth: width,
    mediaHeight: height,
    computedPixelHash,
    dhash: dhashHex,
    dhashHex,
    extracted: payload,
    payloadLength,
    framedLength,
    signatureValid,
    pixelHashMatch,
    keySource,
    keySourceLabel,
  };
}

/**
 * Full browser Protect / Sign pipeline exporting a lossless PNG blob.
 */
export async function protectImageWithDna(source, deviceKey, options = {}) {
  const { canvas, ctx, width, height } = await loadImageToCanvas(source);
  const imageData = ctx.getImageData(0, 0, width, height);
  const dhashHex = await computePseudoDhashFromCanvas(canvas);
  const embedded = await embedDnaIntoImageData(imageData, deviceKey, options);
  ctx.putImageData(imageData, 0, 0);
  const pngBlob = await canvasToPngBlob(canvas);

  return {
    pngBlob,
    mediaWidth: width,
    mediaHeight: height,
    dhash: dhashHex,
    dhashHex,
    ...embedded,
  };
}

/**
 * Full browser Verify pipeline reading from File, Blob, or URL.
 */
export async function verifyImageDna(source, options = {}) {
  const { canvas, ctx, width, height } = await loadImageToCanvas(source);
  const imageData = ctx.getImageData(0, 0, width, height);
  const dhashHex = await computePseudoDhashFromCanvas(canvas);
  return verifyImageDataDna(imageData, { ...options, dhashHex });
}
