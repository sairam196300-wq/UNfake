const DB_NAME = 'veridna_keystore';
const DB_VERSION = 1;
const STORE_NAME = 'keys';
const ACTIVE_KEY_ID = 'device_primary_ecdsa_p256';

function openKeyDb() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is unavailable in this browser environment.'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Failed to open IndexedDB keystore.'));
  });
}

async function idbGet(id) {
  const db = await openKeyDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    const req = store.get(id);
    req.onsuccess = () => resolve(req.result || null);
    req.onerror = () => reject(req.error);
    tx.oncomplete = () => db.close();
  });
}

async function idbPut(record) {
  const db = await openKeyDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const req = store.put(record);
    req.onsuccess = () => resolve(record);
    req.onerror = () => reject(req.error);
    tx.oncomplete = () => db.close();
  });
}

export function bufferToHex(buffer) {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function hexToBytes(hex) {
  if (typeof hex !== 'string') {
    throw new Error('Signature hex must be a string.');
  }
  const normalized = hex.trim().replace(/^0x/i, '');
  if (normalized.length === 0 || normalized.length % 2 !== 0 || !/^[0-9a-fA-F]+$/.test(normalized)) {
    throw new Error('Invalid hex string.');
  }
  const bytes = new Uint8Array(normalized.length / 2);
  for (let i = 0; i < bytes.length; i += 1) {
    bytes[i] = parseInt(normalized.slice(i * 2, i * 2 + 2), 16);
  }
  return bytes;
}

export function shortHex(hex, head = 4, tail = 4) {
  if (!hex || hex.length <= head + tail + 3) return hex ?? '';
  return `${hex.slice(0, head)}…${hex.slice(-tail)}`;
}

export async function sha256Hex(input) {
  const data =
    input instanceof ArrayBuffer || ArrayBuffer.isView(input)
      ? input
      : new TextEncoder().encode(String(input));
  const digest = await crypto.subtle.digest('SHA-256', data);
  return bufferToHex(digest);
}

export async function computeJwkFingerprint(publicJwk) {
  const canonical = JSON.stringify({
    crv: publicJwk.crv,
    kty: publicJwk.kty,
    x: publicJwk.x,
    y: publicJwk.y,
  });
  return sha256Hex(canonical);
}

export function buildCanonicalPayloadString({
  assetId,
  pixelHash,
  createdAt,
  keyFingerprint,
}) {
  return `v1|${assetId}|${pixelHash}|${createdAt}|${keyFingerprint}`;
}

/**
 * Generates a fresh non-extractable ECDSA P-256 key pair and persists it in IndexedDB.
 * The private CryptoKey is never extractable and never serialized to localStorage.
 */
export async function generateAndStoreDeviceKey() {
  const keyPair = await crypto.subtle.generateKey(
    { name: 'ECDSA', namedCurve: 'P-256' },
    false,
    ['sign', 'verify']
  );
  const publicJwk = await crypto.subtle.exportKey('jwk', keyPair.publicKey);
  const keyFingerprint = await computeJwkFingerprint(publicJwk);
  const createdAt = new Date().toISOString();

  const record = {
    id: ACTIVE_KEY_ID,
    algorithm: 'ECDSA P-256',
    extractable: false,
    privateKey: keyPair.privateKey,
    publicKey: keyPair.publicKey,
    publicJwk,
    keyFingerprint,
    createdAt,
  };

  await idbPut(record);
  return record;
}

/**
 * Loads the persisted non-extractable device signing key from IndexedDB,
 * creating one on first use.
 */
export async function getOrCreateDeviceKey() {
  const existing = await idbGet(ACTIVE_KEY_ID);
  if (
    existing &&
    existing.privateKey &&
    existing.publicKey &&
    existing.publicJwk &&
    existing.keyFingerprint
  ) {
    return existing;
  }
  return generateAndStoreDeviceKey();
}

export async function importPublicKeyFromJwk(publicJwk) {
  return crypto.subtle.importKey(
    'jwk',
    publicJwk,
    { name: 'ECDSA', namedCurve: 'P-256' },
    true,
    ['verify']
  );
}

/**
 * Signs canonical string v1|assetId|pixelHash|createdAt|keyFingerprint
 * using ECDSA P-256 with SHA-256, returning lowercase hex (`signatureHex`).
 */
export async function signCanonicalPayload(privateKey, fields) {
  const canonical = buildCanonicalPayloadString(fields);
  const encoded = new TextEncoder().encode(canonical);
  const sigBuffer = await crypto.subtle.sign(
    { name: 'ECDSA', hash: 'SHA-256' },
    privateKey,
    encoded
  );
  return {
    canonical,
    signatureHex: bufferToHex(new Uint8Array(sigBuffer)),
  };
}

/**
 * Verifies a hex-encoded ECDSA P-256 signature against the canonical payload string.
 */
export async function verifyCanonicalSignature(
  publicKeyOrJwk,
  fields,
  signatureHex
) {
  try {
    const publicKey =
      publicKeyOrJwk instanceof CryptoKey
        ? publicKeyOrJwk
        : await importPublicKeyFromJwk(publicKeyOrJwk);
    const canonical = buildCanonicalPayloadString(fields);
    const encoded = new TextEncoder().encode(canonical);
    const sigBytes = hexToBytes(signatureHex);
    return await crypto.subtle.verify(
      { name: 'ECDSA', hash: 'SHA-256' },
      publicKey,
      sigBytes,
      encoded
    );
  } catch {
    return false;
  }
}

export function formatBytes(bytes) {
  if (!bytes && bytes !== 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function formatUtcDate(isoString) {
  if (!isoString) return '—';
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return String(isoString);
  return d.toISOString().replace('T', ' ').slice(0, 19);
}

export async function computePseudoDhashFromCanvas(canvas) {
  const tmp = document.createElement('canvas');
  tmp.width = 9;
  tmp.height = 8;
  const ctx = tmp.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(canvas, 0, 0, 9, 8);
  const { data } = ctx.getImageData(0, 0, 9, 8);
  let bits = '';
  for (let y = 0; y < 8; y += 1) {
    for (let x = 0; x < 8; x += 1) {
      const i1 = (y * 9 + x) * 4;
      const i2 = (y * 9 + x + 1) * 4;
      const g1 = data[i1] * 0.299 + data[i1 + 1] * 0.587 + data[i1 + 2] * 0.114;
      const g2 = data[i2] * 0.299 + data[i2 + 1] * 0.587 + data[i2 + 2] * 0.114;
      bits += g1 > g2 ? '1' : '0';
    }
  }
  let hex = '';
  for (let i = 0; i < 64; i += 4) {
    hex += parseInt(bits.slice(i, i + 4), 2).toString(16);
  }
  return hex;
}

export function hammingDistanceHex64(a, b) {
  if (!a || !b) return 64;
  const ha = a.replace(/^0x/i, '').padStart(16, '0').slice(0, 16);
  const hb = b.replace(/^0x/i, '').padStart(16, '0').slice(0, 16);
  let dist = 0;
  for (let i = 0; i < 16; i += 1) {
    let x = parseInt(ha[i], 16) ^ parseInt(hb[i], 16);
    while (x) {
      dist += x & 1;
      x >>= 1;
    }
  }
  return dist;
}
