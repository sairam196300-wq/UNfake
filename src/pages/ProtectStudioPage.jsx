import { useEffect, useRef, useState } from 'react';
import ToggleSwitch from '../components/ToggleSwitch';
import {
  getRgbLsbCapacityBytes,
  protectImageWithDna,
} from '../lib/lsbStego';
import { formatBytes, shortHex } from '../lib/veridnaCrypto';
import {
  addProtectedAsset,
  saveProofRecord,
} from '../services/veriDnaApi';

const DEFAULT_SAMPLE = {
  fileName: 'press_briefing_atrium_raw.png',
  previewUrl: '/images/press_briefing_atrium_raw.png',
  width: 1920,
  height: 1080,
  fileSizeBytes: 1888582,
  colorSpace: 'sRGB IEC61966-2.1 (RGBA)',
  isSample: true,
};

const PIPELINE_STEPS = [
  'Mask RGB bit-0 & SHA-256 hash',
  'Sign canonical payload (ECDSA P-256)',
  'Embed VDNA\\x01 header + LSB JSON',
  'Export lossless PNG & save metadata',
];

export default function ProtectStudioPage({
  user,
  deviceKey,
  onAssetCreated,
  onOpenReport,
}) {
  const fileInputRef = useRef(null);
  const [sourceTab, setSourceTab] = useState('preview');
  const [media, setMedia] = useState(DEFAULT_SAMPLE);
  const [mediaFile, setMediaFile] = useState(null);
  const [dragActive, setDragActive] = useState(false);

  const [includeTimestamp, setIncludeTimestamp] = useState(true);
  const [autoDownload, setAutoDownload] = useState(false);
  const [expandRawLog, setExpandRawLog] = useState(true);

  const [signing, setSigning] = useState(false);
  const [stepStates, setStepStates] = useState(['WAIT', 'WAIT', 'WAIT', 'WAIT']);
  const [statusMessage, setStatusMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [protectedPngBlob, setProtectedPngBlob] = useState(null);
  const [result, setResult] = useState(null);

  // Clean up object URLs on unmount/change
  useEffect(() => {
    return () => {
      if (media.previewUrl && media.previewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(media.previewUrl);
      }
    };
  }, [media.previewUrl]);

  const lsbCapacity = getRgbLsbCapacityBytes(media.width, media.height);
  const payloadBytes = result?.framedByteLength ?? 290;
  const capacityPct =
    lsbCapacity > 0 ? ((payloadBytes / lsbCapacity) * 100).toFixed(3) : '0.000';

  function loadSelectedFile(file) {
    if (!file || !file.type.startsWith('image/')) {
      setErrorMessage('Please choose a valid PNG, JPEG, or WebP image file.');
      return;
    }
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      setMedia({
        fileName: file.name,
        previewUrl: objectUrl,
        width: img.naturalWidth,
        height: img.naturalHeight,
        fileSizeBytes: file.size,
        colorSpace: `${file.type.toUpperCase().replace('IMAGE/', '')} (RGBA)`,
        isSample: false,
      });
      setMediaFile(file);
      setProtectedPngBlob(null);
      setResult(null);
      setStepStates(['WAIT', 'WAIT', 'WAIT', 'WAIT']);
      setErrorMessage('');
      setStatusMessage(`Loaded ${file.name} locally — ready to sign and embed Digital DNA.`);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      setErrorMessage('Unable to read image dimensions.');
    };
    img.src = objectUrl;
  }

  function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function handleDownloadProtected() {
    if (!protectedPngBlob || !result) {
      setStatusMessage('Click "Sign & embed Digital DNA" first to generate the watermarked PNG.');
      return;
    }
    downloadBlob(protectedPngBlob, `${result.payload.assetId}_protected.png`);
  }

  async function handleSignAndEmbed() {
    if (!deviceKey) {
      setErrorMessage('Device signing key is still initializing. Please try again in a moment.');
      return;
    }

    setSigning(true);
    setErrorMessage('');
    setStatusMessage('');
    setStepStates(['RUN', 'WAIT', 'WAIT', 'WAIT']);

    try {
      const source = mediaFile || media.previewUrl;
      const out = await protectImageWithDna(source, deviceKey, {
        includeTimestamp,
      });

      setStepStates(['OK', 'OK', 'OK', 'RUN']);
      setProtectedPngBlob(out.pngBlob);
      setResult(out);

      const proofInput = {
        assetId: out.payload.assetId,
        userId: user?.id || null,
        keyFingerprint: out.payload.keyFingerprint,
        pixelSha256: out.pixelSha256,
        dhashHex: out.dhashHex,
        signatureHex: out.signatureHex,
        mediaWidth: out.mediaWidth,
        mediaHeight: out.mediaHeight,
        issuedAt: out.issuedAt,
      };

      const savedProof = await saveProofRecord(proofInput);

      const recordDisplay = {
        id: out.payload.assetId,
        asset_id: out.payload.assetId,
        file_name: media.fileName,
        media_type: 'image',
        file_size_bytes: out.pngBlob.size,
        storage_path: `local/${out.payload.assetId}_protected.png`,
        sha256_hash: out.pixelSha256,
        pixel_sha256: out.pixelSha256,
        dna_fingerprint: out.payload.assetId,
        key_fingerprint: out.payload.keyFingerprint,
        dimensions: `${out.mediaWidth} × ${out.mediaHeight}`,
        media_width: out.mediaWidth,
        media_height: out.mediaHeight,
        payload_bytes: out.framedByteLength,
        dhash: out.dhashHex,
        dhash_hex: out.dhashHex,
        signature_hex: out.signatureHex,
        protection_mode: 'invisible_watermark',
        status: 'protected',
        created_at: out.issuedAt,
        issued_at: out.issuedAt,
        localOnly: savedProof.localOnly,
      };

      if (user) {
        try {
          const inserted = await addProtectedAsset({
            user_id: user.id,
            file_name: recordDisplay.file_name,
            media_type: 'image',
            file_size_bytes: recordDisplay.file_size_bytes,
            storage_path: recordDisplay.storage_path,
            sha256_hash: recordDisplay.sha256_hash,
            dna_fingerprint: recordDisplay.dna_fingerprint,
            protection_mode: 'invisible_watermark',
            status: 'protected',
          });
          onAssetCreated?.({
            ...recordDisplay,
            ...inserted,
            localOnly: false,
          });
          setStatusMessage(
            `Embedded VDNA1 (${out.framedByteLength} bytes, hex sig) in lossless PNG and registered proof metadata.`
          );
        } catch (dbErr) {
          onAssetCreated?.(recordDisplay);
          setStatusMessage(
            `Embedded VDNA1 (${out.framedByteLength} bytes, hex sig) locally; Supabase note: ${dbErr.message}`
          );
        }
      } else {
        onAssetCreated?.(recordDisplay);
        setStatusMessage(
          `Embedded VDNA1 (${out.framedByteLength} bytes, hex sig) in lossless PNG locally. Download the PNG and test it in Verify Scanner!`
        );
      }

      setStepStates(['OK', 'OK', 'OK', 'OK']);
      if (autoDownload) {
        downloadBlob(out.pngBlob, `${out.payload.assetId}_protected.png`);
      }
    } catch (err) {
      setErrorMessage(err.message);
      setStepStates(['OK', 'ERR', 'WAIT', 'WAIT']);
    } finally {
      setSigning(false);
    }
  }

  return (
    <main className="flex-1 w-full max-w-[1200px] mx-auto px-4 sm:px-6 py-6 flex flex-col gap-5">
      {/* Compact header row */}
      <section className="flex flex-wrap items-center justify-between gap-4 border-b border-border-panel pb-4">
        <div className="flex flex-col gap-1">
          <h1 className="font-headline text-headline-lg text-on-surface">
            Protect Studio
          </h1>
          <p className="text-body-md text-on-surface-muted">
            Sign media with non-extractable ECDSA P-256 and embed an invisible{' '}
            <span className="font-mono text-on-surface">VDNA\x01</span> RGB-LSB mark.
          </p>
        </div>

        <div className="inline-flex items-center gap-2 px-3 py-1.5 bg-surface-recessed border border-border-recessed rounded-sm text-on-surface-muted font-mono text-mono-sm">
          <span
            className="material-symbols-outlined text-[15px] text-primary-text"
            aria-hidden="true"
          >
            lock
          </span>
          <span>Client-side only • Image stays on device</span>
        </div>
      </section>

      {/* 2-column layout (58% / 42%) */}
      <div className="grid grid-cols-1 lg:grid-cols-[58fr_42fr] gap-5 items-stretch">
        {/* Left Panel: Source Media */}
        <article className="bg-surface-panel border border-border-panel rounded p-5 flex flex-col gap-4 min-w-0">
          <header className="flex items-center justify-between gap-4 border-b border-border-panel pb-3">
            <div className="flex items-center gap-2">
              <span
                className="material-symbols-outlined text-[18px] text-primary-text"
                aria-hidden="true"
              >
                image
              </span>
              <h2 className="font-headline text-title-md text-on-surface">
                Source Media
              </h2>
            </div>

            <div
              role="tablist"
              aria-label="Source Media view"
              className="inline-flex items-center p-1 bg-surface-recessed border border-border-recessed rounded-sm gap-1"
            >
              {['preview', 'metadata'].map((tab) => {
                const active = sourceTab === tab;
                return (
                  <button
                    key={tab}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setSourceTab(tab)}
                    className={`px-3 py-1 rounded-sm font-body text-label-sm font-medium capitalize transition-colors duration-state-change ease-state-change ${
                      active
                        ? 'bg-primary text-on-primary'
                        : 'text-on-surface-muted hover:text-on-surface'
                    }`}
                  >
                    {tab}
                  </button>
                );
              })}
            </div>
          </header>

          {sourceTab === 'preview' ? (
            <div className="flex-1 flex flex-col gap-3">
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragActive(true);
                }}
                onDragLeave={() => setDragActive(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragActive(false);
                  loadSelectedFile(e.dataTransfer?.files?.[0]);
                }}
                className={`relative flex-1 bg-surface-recessed border border-dashed rounded-sm p-3 flex flex-col gap-2.5 transition-colors duration-state-change ease-state-change ${
                  dragActive ? 'border-primary-text' : 'border-border-panel'
                }`}
              >
                <span
                  className="pointer-events-none absolute -top-px -left-px w-3 h-3 border-t-2 border-l-2 border-primary-text"
                  aria-hidden="true"
                />
                <span
                  className="pointer-events-none absolute -top-px -right-px w-3 h-3 border-t-2 border-r-2 border-primary-text"
                  aria-hidden="true"
                />
                <span
                  className="pointer-events-none absolute -bottom-px -left-px w-3 h-3 border-b-2 border-l-2 border-primary-text"
                  aria-hidden="true"
                />
                <span
                  className="pointer-events-none absolute -bottom-px -right-px w-3 h-3 border-b-2 border-r-2 border-primary-text"
                  aria-hidden="true"
                />

                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-mono-sm text-on-surface-muted truncate tabular-nums">
                    {media.fileName}
                  </span>
                  <span className="px-2 py-0.5 bg-surface-panel border border-border-panel rounded-sm font-mono text-mono-sm text-on-surface tabular-nums shrink-0">
                    {media.width} × {media.height} px
                  </span>
                </div>

                <div className="relative w-full aspect-video bg-surface border border-border-recessed rounded-sm overflow-hidden">
                  <img
                    src={media.previewUrl}
                    alt="Loaded source media for VeriDNA cryptographic signing"
                    className="w-full h-full object-cover"
                  />
                </div>

                <div className="flex items-center justify-between gap-2 pt-0.5">
                  <span className="font-mono text-mono-sm text-on-surface-muted tabular-nums">
                    RGB LSB • Alpha untouched • {formatBytes(media.fileSizeBytes)}
                  </span>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="hidden"
                    onChange={(e) => loadSelectedFile(e.target.files?.[0])}
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-surface-panel border border-border-panel hover:border-primary-text/60 rounded-sm font-body text-label-sm text-on-surface transition-colors duration-state-change ease-state-change"
                  >
                    <span
                      className="material-symbols-outlined text-[14px] text-primary-text"
                      aria-hidden="true"
                    >
                      upload_file
                    </span>
                    <span>Replace file</span>
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <div className="flex items-center gap-2 text-body-sm text-on-surface">
                  <span
                    className="w-1.5 h-1.5 rounded-full bg-primary-text shrink-0"
                    aria-hidden="true"
                  />
                  <span>Output: Lossless PNG (preserves LSB bits)</span>
                </div>
                <span className="text-body-sm text-warning">
                  Warning: JPEG conversion or messaging-app compression destroys embedded DNA bits.
                </span>
              </div>
            </div>
          ) : (
            <div className="flex-1 flex flex-col gap-3">
              <div className="bg-surface-recessed border border-border-recessed rounded-sm divide-y divide-border-recessed font-mono text-mono-sm tabular-nums">
                <div className="flex items-center justify-between gap-2 px-3.5 py-2.5">
                  <span className="text-on-surface-muted">FILE NAME</span>
                  <span className="text-on-surface truncate">{media.fileName}</span>
                </div>
                <div className="flex items-center justify-between gap-2 px-3.5 py-2.5">
                  <span className="text-on-surface-muted">DIMENSIONS</span>
                  <span className="text-on-surface">
                    {media.width} × {media.height} px (
                    {(media.width * media.height).toLocaleString()} px)
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 px-3.5 py-2.5">
                  <span className="text-on-surface-muted">COLOR SPACE</span>
                  <span className="text-on-surface">{media.colorSpace}</span>
                </div>
                <div className="flex items-center justify-between gap-2 px-3.5 py-2.5">
                  <span className="text-on-surface-muted">RGB LSB CAPACITY</span>
                  <span className="text-on-surface">
                    {lsbCapacity.toLocaleString()} bytes available (Alpha skipped)
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 px-3.5 py-2.5">
                  <span className="text-on-surface-muted">FRAMED PAYLOAD</span>
                  <span className="text-primary-text">
                    {payloadBytes} bytes ({capacityPct}% capacity)
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 px-3.5 py-2.5">
                  <span className="text-on-surface-muted">SIGNING KEY</span>
                  <span className="text-on-surface">
                    ECDSA P-256 non-extractable (fp:{' '}
                    {shortHex(deviceKey?.keyFingerprint || 'pending', 4, 4)})
                  </span>
                </div>
              </div>
              <p className="text-body-sm text-on-surface-muted">
                Every R, G, and B byte is masked with <span className="font-mono">&amp; 0xFE</span>{' '}
                (with image width and height included) before SHA-256 hashing so embedding the
                VDNA\x01 payload never invalidates verification.
              </p>
            </div>
          )}
        </article>

        {/* Right Panel: Cryptographic Pipeline */}
        <article className="bg-surface-panel border border-border-panel rounded p-5 flex flex-col gap-4 min-w-0">
          <header className="flex items-center justify-between gap-2 border-b border-border-panel pb-3">
            <div className="flex items-center gap-2">
              <span
                className="material-symbols-outlined text-[18px] text-primary-text"
                aria-hidden="true"
              >
                memory
              </span>
              <h2 className="font-headline text-title-md text-on-surface">
                Cryptographic Pipeline
              </h2>
            </div>
            <span className="font-mono text-mono-sm text-on-surface-muted tabular-nums">
              IndexedDB P-256
            </span>
          </header>

          <ol className="relative flex flex-col gap-3" aria-label="Pipeline execution steps">
            {PIPELINE_STEPS.map((label, idx) => {
              const state = stepStates[idx];
              const dotClass =
                state === 'OK'
                  ? 'bg-verified'
                  : state === 'RUN'
                    ? 'bg-warning'
                    : state === 'ERR'
                      ? 'bg-tampered'
                      : 'bg-on-surface-muted/40';
              const textClass =
                state === 'OK'
                  ? 'text-verified-text'
                  : state === 'RUN'
                    ? 'text-warning'
                    : state === 'ERR'
                      ? 'text-tampered-text'
                      : 'text-on-surface-muted';

              return (
                <li
                  key={label}
                  className="relative flex items-center justify-between gap-3 bg-surface-recessed border border-border-recessed rounded-sm px-3 py-2.5"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={`w-2 h-2 rounded-full shrink-0 ${dotClass}`}
                      aria-hidden="true"
                    />
                    <span className="font-mono text-mono-sm text-on-surface-muted tabular-nums shrink-0">
                      0{idx + 1}
                    </span>
                    <span className="font-mono text-mono-md text-on-surface truncate">
                      {label}
                    </span>
                  </div>
                  <span className={`font-mono text-mono-sm shrink-0 ${textClass}`}>
                    {state}
                  </span>
                </li>
              );
            })}
          </ol>

          <div className="flex flex-col gap-2.5 border-t border-border-panel pt-3">
            <span className="font-mono text-mono-sm uppercase tracking-wider text-on-surface-muted">
              Controls
            </span>

            <div className="flex flex-col gap-2">
              <ToggleSwitch
                id="toggle-iso-timestamp"
                label="Include ISO timestamp"
                checked={includeTimestamp}
                onChange={setIncludeTimestamp}
                compact
              />
              <ToggleSwitch
                id="toggle-auto-download"
                label="Auto-download PNG"
                checked={autoDownload}
                onChange={setAutoDownload}
                compact
              />
              <ToggleSwitch
                id="toggle-raw-log"
                label="Expand raw crypto log"
                checked={expandRawLog}
                onChange={setExpandRawLog}
                compact
              />
            </div>
          </div>

          {expandRawLog && (
            <div className="bg-surface-recessed border border-border-recessed rounded-sm px-3 py-2.5 font-mono text-mono-sm tabular-nums flex flex-col gap-1">
              <div className="flex items-center gap-2 text-on-surface">
                <span className={result ? 'text-verified-text' : 'text-on-surface-muted'}>
                  {result ? '[OK]' : '[--]'}
                </span>
                <span className="text-on-surface-muted">SHA-256:</span>
                <span className="truncate">
                  {result ? shortHex(result.payload.pixelHash, 6, 6) : 'awaiting sign'}
                </span>
              </div>
              <div className="flex items-center gap-2 text-on-surface">
                <span className={result ? 'text-verified-text' : 'text-on-surface-muted'}>
                  {result ? '[OK]' : '[--]'}
                </span>
                <span className="text-on-surface-muted">SIG(hex):</span>
                <span className="truncate">
                  {result ? shortHex(result.signatureHex, 6, 6) : 'awaiting sign'}
                </span>
              </div>
              <div className="flex items-center gap-2 text-on-surface">
                <span className={result ? 'text-verified-text' : 'text-on-surface-muted'}>
                  {result ? '[OK]' : '[--]'}
                </span>
                <span className="text-on-surface-muted">FRAME:</span>
                <span>
                  {result
                    ? `VDNA\\x01 + ${result.payloadByteLength}B JSON (${result.framedByteLength}B total)`
                    : '9B header + JSON payload'}
                </span>
              </div>
            </div>
          )}

          {errorMessage && (
            <p className="text-body-sm text-tampered-text bg-surface-recessed border border-tampered/50 rounded-sm px-3 py-2">
              {errorMessage}
            </p>
          )}

          {statusMessage && !errorMessage && (
            <p className="text-body-sm text-primary-text bg-surface-recessed border border-border-recessed rounded-sm px-3 py-2">
              {statusMessage}
            </p>
          )}

          <footer className="mt-auto pt-1">
            <button
              type="button"
              disabled={signing}
              onClick={handleSignAndEmbed}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-primary text-on-primary rounded font-body text-label-md font-medium hover:bg-primary/90 disabled:opacity-60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary transition-colors duration-state-change ease-state-change"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                enhanced_encryption
              </span>
              <span>{signing ? 'Signing & embedding…' : 'Sign & embed Digital DNA'}</span>
            </button>
          </footer>
        </article>
      </div>

      {/* Bottom Output Bar */}
      <section
        aria-label="Signed output summary"
        className="bg-surface-panel border border-border-panel rounded px-5 py-3.5 flex flex-wrap items-center justify-between gap-4"
      >
        <div className="flex flex-wrap items-center gap-4 sm:gap-6 font-mono text-mono-md tabular-nums">
          <div className="flex items-center gap-2">
            <span className="text-on-surface-muted">ASSET ID:</span>
            <span className="text-on-surface">
              {result?.payload.assetId || '—'}
            </span>
          </div>

          <span className="hidden sm:inline-block h-4 w-px bg-border-panel" aria-hidden="true" />

          <div className="flex items-center gap-2">
            <span className="text-on-surface-muted">DHASH:</span>
            <span className="text-on-surface">
              {result?.dhash || '—'}
            </span>
          </div>

          <span className="hidden sm:inline-block h-4 w-px bg-border-panel" aria-hidden="true" />

          {result ? (
            <button
              type="button"
              onClick={() =>
                onOpenReport?.({
                  assetId: result.payload.assetId,
                  verdict: 'verified',
                  statusLabel: 'AUTHENTIC',
                  expectedHash: result.payload.pixelHash,
                  computedHash: result.payload.pixelHash,
                  dhash: `0x${result.dhash}`,
                  distance: 0,
                  issuedAt: result.payload.createdAt,
                  verifiedAt: new Date().toISOString(),
                  payloadBytes: result.framedByteLength,
                })
              }
              className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-sm bg-verified-tint border border-verified/40 text-verified-text font-mono text-mono-sm uppercase tracking-wider hover:border-verified transition-colors duration-state-change ease-state-change"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-verified" aria-hidden="true" />
              <span>SIGNED</span>
            </button>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-sm bg-surface-recessed border border-border-recessed text-on-surface-muted font-mono text-mono-sm uppercase tracking-wider">
              <span className="w-1.5 h-1.5 rounded-full bg-on-surface-muted" aria-hidden="true" />
              <span>UNSIGNED</span>
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={handleDownloadProtected}
          disabled={!protectedPngBlob}
          className="inline-flex items-center justify-center gap-2 px-3.5 py-2 bg-surface-elevated text-on-surface border border-border-panel rounded font-body text-label-md font-medium hover:border-primary-text/60 disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary transition-colors duration-state-change ease-state-change"
        >
          <span
            className="material-symbols-outlined text-[16px] text-primary-text"
            aria-hidden="true"
          >
            download
          </span>
          <span>Download Protected PNG</span>
        </button>
      </section>
    </main>
  );
}
