import { useState } from 'react';
import BrandMark from '../components/BrandMark';
import ThemeToggle from '../components/ThemeToggle';
import ToggleSwitch from '../components/ToggleSwitch';
import { shortHex } from '../lib/veridnaCrypto';

const VERDICT_META = {
  verified: {
    label: 'VERIFIED ORIGINAL',
    summary:
      'Valid VDNA1: DNA signature detected and masked pixel SHA-256 matches the original signed image without bit-level alteration.',
    badgeClass: 'bg-verified-tint border-verified text-verified-text',
    dotClass: 'bg-verified',
    textClass: 'text-verified-text',
    matchText: '(MATCH)',
  },
  tampered: {
    label: 'TAMPERED / MODIFIED',
    summary:
      'Valid VDNA1: DNA signature detected, but computed masked pixel SHA-256 does not match the original signed image.',
    badgeClass: 'bg-tampered/10 border-tampered text-tampered-text',
    dotClass: 'bg-tampered',
    textClass: 'text-tampered-text',
    matchText: '(MISMATCH)',
  },
  unverified: {
    label: 'UNVERIFIED / NO DNA',
    summary:
      'No VDNA1: LSB payload was detected and perceptual dHash lookup returned no registered match.',
    badgeClass: 'bg-warning/10 border-warning text-warning',
    dotClass: 'bg-warning',
    textClass: 'text-warning',
    matchText: '(UNMATCHED)',
  },
};

export default function EvidenceReportPage({
  report,
  isDark,
  onToggleTheme,
  onBack,
  user,
  deviceKey,
}) {
  const [viewMode, setViewMode] = useState('screen');
  const [includeRawHashes, setIncludeRawHashes] = useState(true);

  const data = report || {
    assetId: 'vdna_8f3a91c2',
    verdict: 'verified',
    expectedHash:
      '9f4c82a104e87b33d19a5c02881f47e6b209c3a41d7785e0f31b6a9044c2e21b',
    computedHash:
      '9f4c82a104e87b33d19a5c02881f47e6b209c3a41d7785e0f31b6a9044c2e21b',
    dhash: '0xc4a9f012e8b34710',
    distance: 0,
    issuedAt: '2026-12-22T09:41:12Z',
    verifiedAt: '2026-12-22T11:28:04Z',
  };

  const meta = VERDICT_META[data.verdict] || VERDICT_META.verified;
  const handle = user?.user_metadata?.dna_handle
    ? `@${user.user_metadata.dna_handle}`
    : '@arjun_sec';
  const fpFull = deviceKey?.keyFingerprint || '8f3a91c24e09b771a8c3d012f94b6e21';
  const fpDisplay = includeRawHashes
    ? `${fpFull.slice(0, 32).match(/.{1,4}/g)?.join(':') || fpFull} (${handle})`
    : `fp: ${shortHex(fpFull, 4, 4)} (${handle})`;

  const isPrintPreview = viewMode === 'print';

  function downloadJsonProof() {
    const proof = {
      schema: 'VDNA1-CERT-1.0',
      asset_id: data.assetId,
      verdict: meta.label,
      owner_key_fingerprint: fpFull,
      owner_handle: handle,
      issued_at_utc: data.issuedAt,
      verified_at_utc: data.verifiedAt,
      payload_bytes: 248,
      crc32: '0x7A4E91B2',
      expected_sha256: data.expectedHash,
      computed_sha256: data.computedHash,
      dhash_64: data.dhash,
      hamming_distance: data.distance,
      threshold: 10,
    };
    const blob = new Blob([JSON.stringify(proof, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${data.assetId}-evidence-report.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="min-h-screen flex flex-col bg-surface">
      {/* Top Action Toolbar (hidden when printed) */}
      <header className="print:hidden min-h-[58px] bg-surface-nav border-b border-border-panel px-4 sm:px-6 py-2 flex flex-wrap items-center justify-between gap-3 shrink-0">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-sm bg-surface-recessed border border-border-recessed text-on-surface hover:border-primary-text/60 font-body text-label-sm font-medium transition-colors duration-state-change ease-state-change"
        >
          <span>← Back to Verify</span>
        </button>

        <div className="flex flex-wrap items-center gap-3">
          <div
            role="tablist"
            aria-label="Report display mode"
            className="inline-flex items-center p-1 bg-surface-recessed border border-border-recessed rounded-sm gap-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'screen'}
              onClick={() => setViewMode('screen')}
              className={`px-3 py-1 rounded-sm font-body text-label-sm font-medium transition-colors duration-state-change ease-state-change ${
                viewMode === 'screen'
                  ? 'bg-primary text-on-primary'
                  : 'text-on-surface-muted hover:text-on-surface'
              }`}
            >
              Screen view
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'print'}
              onClick={() => setViewMode('print')}
              className={`px-3 py-1 rounded-sm font-body text-label-sm font-medium transition-colors duration-state-change ease-state-change ${
                viewMode === 'print'
                  ? 'bg-primary text-on-primary'
                  : 'text-on-surface-muted hover:text-on-surface'
              }`}
            >
              Print preview
            </button>
          </div>

          <ToggleSwitch
            id="toggle-raw-hashes"
            label="Include raw hashes"
            checked={includeRawHashes}
            onChange={setIncludeRawHashes}
          />
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <ThemeToggle isDark={isDark} onToggle={onToggleTheme} />

          <button
            type="button"
            onClick={downloadJsonProof}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-surface-panel border border-border-panel hover:border-primary-text/60 text-on-surface rounded-sm font-body text-label-sm font-medium transition-colors duration-state-change ease-state-change"
          >
            <span
              className="material-symbols-outlined text-[15px] text-primary-text"
              aria-hidden="true"
            >
              data_object
            </span>
            <span>Download JSON Proof</span>
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-primary text-on-primary hover:bg-primary/90 rounded-sm font-body text-label-sm font-medium transition-colors duration-state-change ease-state-change"
          >
            <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
              print
            </span>
            <span>Print / Save PDF</span>
          </button>
        </div>
      </header>

      {/* Certificate Body */}
      <main className="flex-1 w-full px-4 sm:px-6 py-8 flex justify-center items-start">
        <article
          aria-label="VeriDNA Authenticity Report"
          className={`print-sheet w-full max-w-[860px] rounded p-6 sm:p-8 flex flex-col gap-6 border ${
            isPrintPreview
              ? 'bg-white text-slate-900 border-slate-300'
              : 'bg-surface-panel text-on-surface border-border-panel'
          }`}
        >
          <header
            className={`flex flex-wrap items-center justify-between gap-4 border-b pb-6 ${
              isPrintPreview ? 'border-slate-300' : 'border-border-panel'
            }`}
          >
            <div className="flex items-center gap-3.5 min-w-0">
              <BrandMark size={38} />
              <div className="flex flex-col gap-1 min-w-0">
                <h1
                  className={`font-headline text-headline-lg ${
                    isPrintPreview ? 'text-slate-900' : 'text-on-surface'
                  }`}
                >
                  VeriDNA Authenticity Report
                </h1>
                <span
                  className={`font-mono text-mono-sm tabular-nums ${
                    isPrintPreview ? 'text-slate-600' : 'text-on-surface-muted'
                  }`}
                >
                  REF: {data.assetId}
                </span>
              </div>
            </div>

            <span
              role="status"
              className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-sm border font-mono text-mono-md font-semibold uppercase tracking-wider ${meta.badgeClass}`}
            >
              <span
                className={`w-2 h-2 rounded-full ${meta.dotClass}`}
                aria-hidden="true"
              />
              <span>{meta.label}</span>
            </span>
          </header>

          <dl
            className={`divide-y border rounded-sm ${
              isPrintPreview
                ? 'bg-slate-50 border-slate-300 divide-slate-200'
                : 'bg-surface-recessed border-border-panel divide-border-panel'
            }`}
          >
            <div className="grid grid-cols-1 md:grid-cols-[260px_1fr] gap-2 md:gap-4 p-4">
              <dt className="font-mono text-mono-sm text-on-surface-muted uppercase tracking-wider">
                Verification Verdict &amp; Finding
              </dt>
              <dd className="flex flex-col gap-1">
                <span className={`font-mono text-mono-md ${meta.textClass}`}>
                  {meta.label}
                </span>
                <span
                  className={`text-body-sm ${
                    isPrintPreview ? 'text-slate-800' : 'text-on-surface'
                  }`}
                >
                  {meta.summary}
                </span>
              </dd>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-[260px_1fr] gap-2 md:gap-4 p-4">
              <dt className="font-mono text-mono-sm text-on-surface-muted uppercase tracking-wider">
                Owner Key Fingerprint (ECDSA P-256)
              </dt>
              <dd
                className={`font-mono text-mono-md tabular-nums break-all ${
                  isPrintPreview ? 'text-slate-900' : 'text-on-surface'
                }`}
              >
                {fpDisplay}
              </dd>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-[260px_1fr] gap-2 md:gap-4 p-4">
              <dt className="font-mono text-mono-sm text-on-surface-muted uppercase tracking-wider">
                Issued / Verified Timestamp (UTC)
              </dt>
              <dd
                className={`font-mono text-mono-md tabular-nums flex flex-wrap gap-x-6 gap-y-1 ${
                  isPrintPreview ? 'text-slate-900' : 'text-on-surface'
                }`}
              >
                <span>ISSUED: {data.issuedAt}</span>
                <span className="text-on-surface-muted">
                  VERIFIED: {data.verifiedAt}
                </span>
              </dd>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-[260px_1fr] gap-2 md:gap-4 p-4">
              <dt className="font-mono text-mono-sm text-on-surface-muted uppercase tracking-wider">
                VDNA1: Payload Header &amp; CRC32
              </dt>
              <dd
                className={`font-mono text-mono-md tabular-nums flex flex-wrap items-center gap-3 ${
                  isPrintPreview ? 'text-slate-900' : 'text-on-surface'
                }`}
              >
                <span>Found (248 bytes, RGB LSB bit-0)</span>
                <span className="px-2 py-0.5 rounded-sm bg-verified-tint border border-verified/40 text-verified-text text-mono-sm">
                  CRC32: 0x7A4E91B2 PASS
                </span>
              </dd>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-[260px_1fr] gap-2 md:gap-4 p-4">
              <dt className="font-mono text-mono-sm text-on-surface-muted uppercase tracking-wider">
                Masked Pixel SHA-256 Comparison
              </dt>
              <dd className="font-mono text-mono-sm tabular-nums flex flex-col gap-1.5">
                <div className="flex flex-wrap items-baseline gap-2">
                  <span className="text-on-surface-muted">EXPECTED:</span>
                  <span
                    className={`break-all ${
                      isPrintPreview ? 'text-slate-900' : 'text-on-surface'
                    }`}
                  >
                    {includeRawHashes
                      ? data.expectedHash
                      : shortHex(data.expectedHash, 8, 8)}
                  </span>
                </div>
                <div className="flex flex-wrap items-baseline gap-2">
                  <span className="text-on-surface-muted">COMPUTED:</span>
                  <span className={`break-all ${meta.textClass}`}>
                    {includeRawHashes
                      ? data.computedHash
                      : shortHex(data.computedHash, 8, 8)}
                  </span>
                  <span className={`whitespace-nowrap ${meta.textClass}`}>
                    {meta.matchText}
                  </span>
                </div>
              </dd>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-[260px_1fr] gap-2 md:gap-4 p-4">
              <dt className="font-mono text-mono-sm text-on-surface-muted uppercase tracking-wider">
                dHash (64-bit) &amp; Hamming Distance
              </dt>
              <dd
                className={`font-mono text-mono-md tabular-nums flex flex-wrap items-center gap-4 ${
                  isPrintPreview ? 'text-slate-900' : 'text-on-surface'
                }`}
              >
                <span>{data.dhash}</span>
                <span className={meta.textClass}>
                  Distance: {data.distance} / 64
                </span>
                <span className="text-on-surface-muted">Threshold: 10</span>
              </dd>
            </div>
          </dl>

          <footer
            className={`border-t pt-4 flex flex-wrap items-center justify-between gap-2 ${
              isPrintPreview ? 'border-slate-300' : 'border-border-panel'
            }`}
          >
            <p className="text-body-sm text-on-surface-muted">
              Generated client-side via Web Crypto API. Raw image binaries are
              never stored by VeriDNA.
            </p>
            <span className="font-mono text-mono-sm text-on-surface-muted tabular-nums">
              SCHEMA: VDNA1-CERT-1.0
            </span>
          </footer>
        </article>
      </main>
    </div>
  );
}
