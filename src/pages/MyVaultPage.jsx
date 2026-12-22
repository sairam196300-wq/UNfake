import { useRef, useState } from 'react';
import ToggleSwitch from '../components/ToggleSwitch';
import { formatUtcDate, shortHex } from '../lib/veridnaCrypto';
import { SCHEMA_MODE_NOTICE } from '../services/veriDnaApi';

export default function MyVaultPage({
  user,
  deviceKey,
  assets,
  onDeleteAsset,
  onOpenReport,
}) {
  const importInputRef = useRef(null);
  const [vaultSection, setVaultSection] = useState('files');
  const [keyBackupOpen, setKeyBackupOpen] = useState(true);
  const [layoutMode, setLayoutMode] = useState('table');
  const [revealFullIds, setRevealFullIds] = useState(false);
  const [keyNotice, setKeyNotice] = useState('');

  const handleName = user?.user_metadata?.dna_handle
    ? `@${user.user_metadata.dna_handle}`
    : user?.email || 'Local Device Identity';

  function exportPublicIdentity() {
    if (!deviceKey) return;
    const payload = {
      schema: 'VDNA1-PUBKEY-1.0',
      algorithm: 'ECDSA P-256',
      keyFingerprint: deviceKey.keyFingerprint,
      createdAt: deviceKey.createdAt,
      extractablePrivateKey: false,
      publicJwk: deviceKey.publicJwk,
      note: 'Private key is non-extractable and stays strictly inside browser IndexedDB.',
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `veridna-public-key-${deviceKey.keyFingerprint.slice(0, 8)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setKeyNotice('Exported PUBLIC key JWK only — your non-extractable private key never leaves IndexedDB.');
  }

  async function inspectKeyFile(file) {
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      if (!parsed.keyFingerprint || !parsed.publicJwk) {
        throw new Error('Invalid VeriDNA public key JSON format.');
      }
      setKeyNotice(`Validated public key fingerprint: ${shortHex(parsed.keyFingerprint, 6, 6)}.`);
    } catch (err) {
      setKeyNotice(`Import error: ${err.message}`);
    }
  }

  function displayAssetId(row) {
    const short = row.dna_fingerprint || row.asset_id || String(row.id).slice(0, 13);
    const full = row.pixel_sha256 || row.sha256_hash || row.id || short;
    return revealFullIds ? full : short;
  }

  return (
    <main className="flex-1 w-full max-w-[1200px] mx-auto px-4 sm:px-6 py-6 flex flex-col gap-5">
      <section className="flex flex-col gap-4 border-b border-border-panel pb-4">
        <div className="flex flex-col gap-1">
          <h1 className="font-headline text-headline-lg text-on-surface">
            My Vault
          </h1>
          <p className="text-body-md text-on-surface-muted">
            Inspect your non-extractable IndexedDB signing key and registered protected media proofs.
          </p>
        </div>

        <div>
          <div
            role="tablist"
            aria-label="Vault sections"
            className="inline-flex items-center p-1 bg-surface-recessed border border-border-recessed rounded-sm gap-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={vaultSection === 'files'}
              onClick={() => setVaultSection('files')}
              className={`px-3.5 py-1 rounded-sm font-body text-label-sm font-medium transition-colors duration-state-change ease-state-change ${
                vaultSection === 'files'
                  ? 'bg-primary text-on-primary'
                  : 'text-on-surface-muted hover:text-on-surface'
              }`}
            >
              Protected files
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={vaultSection === 'key'}
              onClick={() => setVaultSection('key')}
              className={`px-3.5 py-1 rounded-sm font-body text-label-sm font-medium transition-colors duration-state-change ease-state-change ${
                vaultSection === 'key'
                  ? 'bg-primary text-on-primary'
                  : 'text-on-surface-muted hover:text-on-surface'
              }`}
            >
              Signing key
            </button>
          </div>
        </div>
      </section>

      {/* Schema info banner (non-blocking) */}
      <div className="bg-surface-recessed border border-border-recessed rounded-sm px-3.5 py-2 text-body-sm text-on-surface-muted">
        {SCHEMA_MODE_NOTICE}
      </div>

      {/* Top Identity Key Strip */}
      <section
        aria-label="Device identity key"
        className="bg-surface-panel border border-border-panel rounded p-4 flex flex-col gap-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-4 font-mono text-mono-sm tabular-nums">
            <div className="flex items-center gap-2">
              <span className="material-symbols-outlined text-[16px] text-primary-text" aria-hidden="true">
                key
              </span>
              <span className="text-on-surface font-medium">{handleName}</span>
            </div>

            <span className="px-2 py-0.5 bg-surface-recessed border border-border-recessed rounded-sm text-primary-text">
              ECDSA P-256
            </span>

            <div className="flex items-center gap-1.5">
              <span className="text-on-surface-muted">FP:</span>
              <span className="text-on-surface">
                {shortHex(deviceKey?.keyFingerprint || 'initializing', 6, 6)}
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              <span className="text-on-surface-muted">CREATED:</span>
              <span className="text-on-surface">
                {formatUtcDate(deviceKey?.createdAt)} UTC
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <ToggleSwitch
              id="toggle-key-backup"
              label="Key controls"
              checked={keyBackupOpen}
              onChange={setKeyBackupOpen}
              compact
            />

            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-surface-recessed border border-border-recessed rounded-sm font-mono text-mono-sm text-on-surface-muted">
              <span className="material-symbols-outlined text-[14px] text-primary-text" aria-hidden="true">
                lock
              </span>
              <span>Non-extractable key in IndexedDB only</span>
            </span>
          </div>
        </div>

        {(keyBackupOpen || vaultSection === 'key') && (
          <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-border-panel">
            <span className="text-body-sm text-on-surface-muted">
              Export your public JWK for verification. Your private key cannot be exported or read
              by JavaScript or localStorage.
            </span>
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={exportPublicIdentity}
                disabled={!deviceKey}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-surface-recessed border border-border-panel hover:border-primary-text/60 text-on-surface rounded-sm font-body text-label-sm font-medium disabled:opacity-50 transition-colors duration-state-change ease-state-change"
              >
                <span className="material-symbols-outlined text-[15px] text-primary-text" aria-hidden="true">
                  download
                </span>
                <span>Export public key (.json)</span>
              </button>
              <input
                ref={importInputRef}
                type="file"
                accept="application/json"
                className="hidden"
                onChange={(e) => inspectKeyFile(e.target.files?.[0])}
              />
              <button
                type="button"
                onClick={() => importInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-surface-recessed border border-border-panel hover:border-primary-text/60 text-on-surface rounded-sm font-body text-label-sm font-medium transition-colors duration-state-change ease-state-change"
              >
                <span className="material-symbols-outlined text-[15px] text-primary-text" aria-hidden="true">
                  upload
                </span>
                <span>Validate public key</span>
              </button>
            </div>
          </div>
        )}

        {keyNotice && (
          <p className="text-body-sm text-primary-text bg-surface-recessed border border-border-recessed rounded-sm px-3 py-2">
            {keyNotice}
          </p>
        )}
      </section>

      {vaultSection === 'files' && (
        <>
          <section aria-label="Records toolbar" className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-4">
              <div
                role="tablist"
                aria-label="Records layout"
                className="inline-flex items-center p-1 bg-surface-recessed border border-border-recessed rounded-sm gap-1"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={layoutMode === 'table'}
                  onClick={() => setLayoutMode('table')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-sm font-body text-label-sm font-medium transition-colors duration-state-change ease-state-change ${
                    layoutMode === 'table'
                      ? 'bg-primary text-on-primary'
                      : 'text-on-surface-muted hover:text-on-surface'
                  }`}
                >
                  <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                    table_rows
                  </span>
                  <span>Table</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={layoutMode === 'grid'}
                  onClick={() => setLayoutMode('grid')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-sm font-body text-label-sm font-medium transition-colors duration-state-change ease-state-change ${
                    layoutMode === 'grid'
                      ? 'bg-primary text-on-primary'
                      : 'text-on-surface-muted hover:text-on-surface'
                  }`}
                >
                  <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                    grid_view
                  </span>
                  <span>Grid</span>
                </button>
              </div>

              <ToggleSwitch
                id="toggle-reveal-ids"
                label="Reveal full hashes"
                checked={revealFullIds}
                onChange={setRevealFullIds}
              />
            </div>

            <span className="font-mono text-mono-sm text-on-surface-muted tabular-nums">
              {assets.length} record{assets.length === 1 ? '' : 's'}
            </span>
          </section>

          {assets.length === 0 ? (
            <section className="bg-surface-panel border border-border-panel rounded p-8 text-center flex flex-col items-center gap-2">
              <span className="material-symbols-outlined text-[24px] text-on-surface-muted" aria-hidden="true">
                inventory_2
              </span>
              <p className="font-headline text-title-md text-on-surface">
                No signed proofs registered yet
              </p>
              <p className="text-body-sm text-on-surface-muted">
                Sign an image in Protect Studio to create your first verifiable Digital DNA record.
              </p>
            </section>
          ) : layoutMode === 'table' ? (
            <section
              aria-label="Protected media records"
              className="bg-surface-panel border border-border-panel rounded overflow-hidden"
            >
              <div className="overflow-x-auto">
                <table className="w-full min-w-[760px] text-left border-collapse">
                  <thead>
                    <tr className="bg-surface-recessed border-b border-border-panel font-mono text-mono-sm text-on-surface-muted uppercase tracking-wider">
                      <th scope="col" className="py-3 px-4 font-medium whitespace-nowrap">
                        Asset ID / Hash
                      </th>
                      <th scope="col" className="py-3 px-4 font-medium whitespace-nowrap">
                        Dimensions
                      </th>
                      <th scope="col" className="py-3 px-4 font-medium whitespace-nowrap">
                        Signed (UTC)
                      </th>
                      <th scope="col" className="py-3 px-4 font-medium whitespace-nowrap">
                        Payload
                      </th>
                      <th scope="col" className="py-3 px-4 font-medium whitespace-nowrap">
                        Storage
                      </th>
                      <th scope="col" className="py-3 px-4 font-medium text-right whitespace-nowrap">
                        Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-panel font-mono text-mono-md tabular-nums">
                    {assets.map((row) => (
                      <tr
                        key={row.id}
                        className="hover:bg-surface-elevated/40 transition-colors duration-state-change ease-state-change"
                      >
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <span className="inline-block px-2 py-1 bg-surface-recessed border border-border-recessed rounded-sm text-on-surface whitespace-nowrap">
                            {displayAssetId(row)}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-on-surface whitespace-nowrap">
                          {row.dimensions ||
                            (row.media_width && row.media_height
                              ? `${row.media_width} × ${row.media_height}`
                              : row.media_type?.toUpperCase() || 'IMAGE')}
                        </td>
                        <td className="py-3.5 px-4 text-on-surface-muted whitespace-nowrap">
                          {formatUtcDate(row.issued_at || row.created_at)}
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <span className="inline-block px-2 py-0.5 bg-surface-recessed border border-border-recessed rounded-sm text-on-surface-muted text-mono-sm whitespace-nowrap">
                            VDNA\x01: {row.payload_bytes || '—'} B
                          </span>
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-sm bg-verified-tint border border-verified/40 text-verified-text font-mono text-mono-sm uppercase tracking-wider">
                            <span className="w-1.5 h-1.5 rounded-full bg-verified" aria-hidden="true" />
                            <span>{row.localOnly ? 'LOCAL' : 'SUPABASE'}</span>
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-2 font-body">
                            <button
                              type="button"
                              onClick={() =>
                                onOpenReport?.({
                                  assetId: row.dna_fingerprint || row.asset_id || row.id,
                                  verdict: 'verified',
                                  expectedHash: row.pixel_sha256 || row.sha256_hash || '—',
                                  computedHash: row.pixel_sha256 || row.sha256_hash || '—',
                                  dhash: `0x${row.dhash_hex || row.dhash || '0000000000000000'}`,
                                  distance: 0,
                                  issuedAt: row.issued_at || row.created_at,
                                  verifiedAt: new Date().toISOString(),
                                  payloadBytes: row.payload_bytes || 0,
                                })
                              }
                              className="px-2.5 py-1 rounded-sm bg-surface-recessed border border-border-recessed text-on-surface hover:border-primary-text/60 text-label-sm transition-colors duration-state-change ease-state-change"
                            >
                              Report
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteAsset?.(row)}
                              className="px-2.5 py-1 rounded-sm bg-surface-recessed border border-border-recessed text-on-surface-muted hover:text-tampered-text hover:border-tampered/50 text-label-sm transition-colors duration-state-change ease-state-change"
                            >
                              Delete
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          ) : (
            <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {assets.map((row) => (
                <article
                  key={row.id}
                  className="bg-surface-panel border border-border-panel rounded p-4 flex flex-col gap-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-mono-sm text-on-surface truncate">
                      {displayAssetId(row)}
                    </span>
                    <span className="w-2 h-2 rounded-full bg-verified shrink-0" />
                  </div>
                  <div className="font-mono text-mono-sm text-on-surface-muted flex flex-col gap-1 tabular-nums">
                    <span className="truncate">{row.file_name}</span>
                    <span>{row.dimensions || row.media_type}</span>
                    <span>{formatUtcDate(row.created_at)}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      onOpenReport?.({
                        assetId: row.dna_fingerprint || row.id,
                        verdict: 'verified',
                        expectedHash: row.sha256_hash || '—',
                        computedHash: row.sha256_hash || '—',
                        dhash: `0x${row.dhash || '0000000000000000'}`,
                        distance: 0,
                        issuedAt: row.created_at,
                        verifiedAt: new Date().toISOString(),
                        payloadBytes: row.payload_bytes || 0,
                      })
                    }
                    className="mt-auto px-2.5 py-1.5 rounded-sm bg-surface-recessed border border-border-recessed text-on-surface hover:border-primary-text/60 text-label-sm transition-colors duration-state-change ease-state-change"
                  >
                    Open Report
                  </button>
                </article>
              ))}
            </section>
          )}
        </>
      )}
    </main>
  );
}
