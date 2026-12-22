import { supabase } from '../lib/supabaseClient';

/**
 * Target schema mappings specified for VeriDNA:
 *   - veridna_keys:    user_id, dna_handle, public_key_jwk, key_fingerprint
 *   - veridna_records: asset_id, user_id, key_fingerprint, pixel_sha256,
 *                      dhash_hex, signature_hex, media_width, media_height, issued_at
 *
 * NOTE: As of this check, live Supabase project `ejkaauchjrsmxrequgsp` has
 * `profiles`, `protected_assets`, `verification_scans`, and `evidence_reports`
 * (not `veridna_keys` or `veridna_records`). Calls against `veridna_keys` /
 * `veridna_records` attempt the exact schema query first and cleanly fall back
 * to local storage if PostgREST reports the table is missing (PGRST205 / 42P01).
 */
export const SCHEMA_MODE_NOTICE =
  'API mapped to veridna_keys & veridna_records. If those tables are not yet deployed on Supabase, calls fall back locally.';

const LOCAL_KEYS_STORAGE = 'veridna_local_public_keys_v1';
const LOCAL_RECORDS_STORAGE = 'veridna_local_proof_records_v1';

function isMissingTableError(error) {
  if (!error) return false;
  const code = error.code || '';
  const msg = String(error.message || '').toLowerCase();
  return (
    code === 'PGRST205' ||
    code === '42P01' ||
    msg.includes('could not find the table') ||
    msg.includes('does not exist')
  );
}

function readLocalJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function writeLocalJson(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore quota errors in private browsing.
  }
}

// --- Live helper functions (profiles / protected_assets) ---

export async function getCurrentUser() {
  const { data, error } = await supabase.auth.getUser();
  if (error) throw error;
  return data.user;
}

export async function fetchProfiles() {
  const { data, error } = await supabase.from('profiles').select('*');
  if (error) throw error;
  return data;
}

export async function fetchProtectedAssets() {
  const { data, error } = await supabase.from('protected_assets').select('*');
  if (error) throw error;
  return data;
}

export async function addProtectedAsset(record) {
  const { data, error } = await supabase
    .from('protected_assets')
    .insert([record])
    .select()
    .single();
  if (error) throw error;
  return data;
}

export async function deleteProtectedAsset(id) {
  const { error } = await supabase
    .from('protected_assets')
    .delete()
    .eq('id', id);
  if (error) throw error;
}

// --- Exact veridna_keys mapping ---

export function buildVeridnaKeyRow({
  userId = null,
  dnaHandle = null,
  publicKeyJwk,
  keyFingerprint,
}) {
  return {
    user_id: userId,
    dna_handle: dnaHandle,
    public_key_jwk: publicKeyJwk,
    key_fingerprint: keyFingerprint,
  };
}

export async function registerPublicKey({
  userId = null,
  dnaHandle = null,
  publicJwk,
  keyFingerprint,
}) {
  const row = buildVeridnaKeyRow({
    userId,
    dnaHandle,
    publicKeyJwk: publicJwk,
    keyFingerprint,
  });

  // Always cache locally so offline verification keeps working.
  const localKeys = readLocalJson(LOCAL_KEYS_STORAGE, {});
  localKeys[keyFingerprint] = {
    ...row,
    created_at: new Date().toISOString(),
    source: 'local_fallback',
  };
  writeLocalJson(LOCAL_KEYS_STORAGE, localKeys);

  if (!userId) {
    return { ...row, source: 'local_fallback' };
  }

  const { data, error } = await supabase
    .from('veridna_keys')
    .insert([row])
    .select('user_id, dna_handle, public_key_jwk, key_fingerprint')
    .single();

  if (error) {
    if (isMissingTableError(error)) {
      return {
        ...row,
        source: 'local_fallback',
        note: 'veridna_keys table not yet created in live Supabase; cached locally.',
      };
    }
    throw error;
  }

  return { ...data, source: 'supabase' };
}

export async function fetchPublicKeyByFingerprint(keyFingerprint) {
  if (!keyFingerprint) return null;

  const { data, error } = await supabase
    .from('veridna_keys')
    .select('user_id, dna_handle, public_key_jwk, key_fingerprint')
    .eq('key_fingerprint', keyFingerprint)
    .maybeSingle();

  if (!error && data?.public_key_jwk) {
    return {
      userId: data.user_id,
      dnaHandle: data.dna_handle,
      publicJwk: data.public_key_jwk,
      keyFingerprint: data.key_fingerprint,
      source: 'supabase',
      sourceLabel: 'Verified against Supabase veridna_keys registry',
    };
  }

  const localKeys = readLocalJson(LOCAL_KEYS_STORAGE, {});
  const found = localKeys[keyFingerprint];
  if (found?.public_key_jwk) {
    return {
      userId: found.user_id,
      dnaHandle: found.dna_handle,
      publicJwk: found.public_key_jwk,
      keyFingerprint: found.key_fingerprint,
      source: 'local_fallback',
      sourceLabel: error && isMissingTableError(error)
        ? 'Local public-key cache (veridna_keys table not yet deployed)'
        : 'Local device public-key cache',
    };
  }

  return null;
}

// --- Exact veridna_records mapping ---

export function buildVeridnaRecordRow({
  assetId,
  userId = null,
  keyFingerprint,
  pixelSha256,
  dhashHex,
  signatureHex,
  mediaWidth,
  mediaHeight,
  issuedAt,
}) {
  return {
    asset_id: assetId,
    user_id: userId,
    key_fingerprint: keyFingerprint,
    pixel_sha256: pixelSha256,
    dhash_hex: dhashHex,
    signature_hex: signatureHex,
    media_width: mediaWidth,
    media_height: mediaHeight,
    issued_at: issuedAt,
  };
}

export async function saveProofRecord(input) {
  const row = buildVeridnaRecordRow(input);

  const existing = readLocalJson(LOCAL_RECORDS_STORAGE, []);
  const localSaved = {
    ...row,
    id: row.asset_id,
    localOnly: true,
  };
  writeLocalJson(
    LOCAL_RECORDS_STORAGE,
    [localSaved, ...existing.filter((r) => r.asset_id !== row.asset_id)].slice(0, 100)
  );

  if (!row.user_id) {
    return localSaved;
  }

  const { data, error } = await supabase
    .from('veridna_records')
    .insert([row])
    .select(
      'asset_id, user_id, key_fingerprint, pixel_sha256, dhash_hex, signature_hex, media_width, media_height, issued_at'
    )
    .single();

  if (error) {
    if (isMissingTableError(error)) {
      return {
        ...localSaved,
        note: 'veridna_records table not yet created in live Supabase; saved locally.',
      };
    }
    throw error;
  }

  return {
    ...data,
    id: data.asset_id,
    localOnly: false,
  };
}

export async function listProofRecords() {
  const localRows = readLocalJson(LOCAL_RECORDS_STORAGE, []);

  const { data, error } = await supabase
    .from('veridna_records')
    .select(
      'asset_id, user_id, key_fingerprint, pixel_sha256, dhash_hex, signature_hex, media_width, media_height, issued_at'
    )
    .order('issued_at', { ascending: false });

  if (error || !data) {
    return localRows;
  }

  const remoteRows = data.map((row) => ({
    ...row,
    id: row.asset_id,
    localOnly: false,
  }));

  const seen = new Set(remoteRows.map((r) => r.asset_id));
  return [...localRows.filter((r) => !seen.has(r.asset_id)), ...remoteRows];
}

export async function logVerificationScan(scan) {
  return {
    ...scan,
    logged: false,
    note: 'Client-side scan complete.',
  };
}
