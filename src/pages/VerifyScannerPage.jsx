import { useEffect, useRef, useState } from 'react';
import ToggleSwitch from '../components/ToggleSwitch';
import { verifyImageDna } from '../lib/lsbStego';
import { hammingDistanceHex64, shortHex } from '../lib/veridnaCrypto';
import {
  fetchPublicKeyByFingerprint,
  logVerificationScan,
} from '../services/veriDnaApi';

const STATUS_STYLE = {
  AUTHENTIC: {
    borderClass: 'border-l-verified',
    icon: 'verified_user',
    iconClass: 'text-verified-text',
    stampClass: 'text-verified-text',
    finding:
      'Valid VDNA\\x01 payload extracted, ECDSA P-256 signature verified, and masked pixel SHA-256 matches bit-for-bit.',
  },
  'TAMPERED (pixel hash mismatch)': {
    borderClass: 'border-l-tampered',
    icon: 'gpp_bad',
    iconClass: 'text-tampered-text',
    stampClass: 'text-tampered-text',
    finding:
      'ECDSA P-256 signature is valid, but recomputed masked RGB SHA-256 does not match payload.pixelHash — pixels were altered.',
  },
  'TAMPERED (invalid signature)': {
    borderClass: 'border-l-tampered',
    icon: 'gpp_bad',
    iconClass: 'text-tampered-text',
    stampClass: 'text-tampered-text',
    finding:
      'A VDNA\\x01 payload was extracted, but ECDSA P-256 signature verification failed (forged payload or unknown/untrusted signer key).',
  },
  'NO VERIDNA PAYLOAD FOUND': {
    borderClass: 'border-l-warning',
    icon: 'warning',
    iconClass: 'text-warning',
    stampClass: 'text-warning',
    finding:
      'No valid VDNA\\x01 magic header was found in the RGB LSB plane. The image may be unsigned or re-compressed (JPEG strips LSB bits).',
  },
};

export default function VerifyScannerPage({
  deviceKey,
  knownAssets = [],
  onOpenReport,
}) {
  const fileInputRef = useRef(null);
  const [detailMode, setDetailMode] = useState('forensic');
  const [sideBySide, setSideBySide] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [previewMeta, setPreviewMeta] = useState({
    fileName: 'press_briefing_atrium_raw.png',
    dimensions: '1920 × 1080 px',
    previewUrl: '/images/press_briefing_atrium_raw.png',
  });
  const [scanResult, setScanResult] = useState(null);

  useEffect(() => {
    return () => {
      if (previewMeta.previewUrl?.startsWith('blob:')) {
        URL.revokeObjectURL(previewMeta.previewUrl);
      }
    };
  }, [previewMeta.previewUrl]);

  async function runVerification(file) {
    if (!file || !file.type.startsWith('image/')) {
      setErrorMessage('Please drop a valid PNG, JPEG, or WebP image file.');
      return;
    }

    setScanning(true);
    setErrorMessage('');
    const objectUrl = URL.createObjectURL(file);

    try {
      const result = await verifyImageDna(file, {
        lookupPublicKey: fetchPublicKeyByFingerprint,
        localDeviceKey: deviceKey,
      });

      setPreviewMeta({
        fileName: file.name,
        dimensions: `${result.width} × ${result.height} px`,
        previewUrl: objectUrl,
      });

      let matchedAsset = null;
      let dhashDistance = 64;
      if (result.extracted?.assetId) {
        matchedAsset = knownAssets.find(
          (a) => a.dna_fingerprint === result.extracted.assetId
        );
      }
      if (!matchedAsset && result.dhash) {
        for (const a of knownAssets) {
          if (a.dhash) {
            const dist = hammingDistanceHex64(result.dhash, a.dhash);
            if (dist < dhashDistance) {
              dhashDistance = dist;
              matchedAsset = a;
            }
          }
        }
      } else if (matchedAsset?.dhash) {
        dhashDistance = hammingDistanceHex64(result.dhash, matchedAsset.dhash);
      } else if (result.status === 'AUTHENTIC') {
        dhashDistance = 0;
      }

      const enriched = { ...result, dhashDistance, matchedAsset };
      setScanResult(enriched);

      await logVerificationScan({
        scanned_file_name: file.name,
        scanned_hash: result.computedPixelHash,
        verdict: result.status,
      });
    } catch (err) {
      URL.revokeObjectURL(objectUrl);
      setErrorMessage(`Verification error: ${err.message}`);
    } finally {
      setScanning(false);
    }
  }

  const statusText = scanResult?.status || 'NO VERIDNA PAYLOAD FOUND';
  const style = STATUS_STYLE[statusText] || STATUS_STYLE['NO VERIDNA PAYLOAD FOUND'];
  const distance = scanResult?.dhashDistance ?? 64;
  const barPct = Math.min(100, (distance / 64) * 100);

  return (
    <main className="flex-1 w-full max-w-[1200px] mx-auto px-4 sm:px-6 py-6 flex flex-col gap-5">
      {/* Header + controls */}
      <section className="flex flex-wrap items-end justify-between gap-4 border-b border-border-panel pb-4">
        <div className="flex flex-col gap-1">
          <h1 className="font-headline text-headline-lg text-on-surface">
            Verify Scanner
          </h1>
          <p className="text-body-md text-on-surface-muted">
            Drop any PNG, JPEG, or WebP to extract its embedded{' '}
            <span className="font-mono text-on-surface">VDNA\x01</span> payload, verify the ECDSA
            P-256 signature, and check masked RGB SHA-256 integrity.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-4">
          <div
            role="tablist"
            aria-label="Inspection detail level"
            className="inline-flex items-center p-1 bg-surface-recessed border border-border-recessed rounded-sm gap-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={detailMode === 'simple'}
              onClick={() => setDetailMode('simple')}
              className={`px-3 py-1 rounded-sm font-body text-label-sm font-medium transition-colors duration-state-change ease-state-change ${
                detailMode === 'simple'
                  ? 'bg-primary text-on-primary'
                  : 'text-on-surface-muted hover:text-on-surface'
              }`}
            >
              Simple view
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={detailMode === 'forensic'}
              onClick={() => setDetailMode('forensic')}
              className={`px-3 py-1 rounded-sm font-body text-label-sm font-medium transition-colors duration-state-change ease-state-change ${
                detailMode === 'forensic'
                  ? 'bg-primary text-on-primary'
                  : 'text-on-surface-muted hover:text-on-surface'
              }`}
            >
              Forensic details
            </button>
          </div>

          <ToggleSwitch
            id="toggle-side-by-side"
            label="Side-by-side compare"
            checked={sideBySide}
            onChange={setSideBySide}
          />
        </div>
      </section>

      {/* Wide crosshair-cornered upload drop zone */}
      <section aria-label="Image upload drop zone">
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragActive(true);
          }}
          onDragLeave={() => setDragActive(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragActive(false);
            runVerification(e.dataTransfer?.files?.[0]);
          }}
          className={`relative bg-surface-recessed border border-dashed rounded-sm px-5 py-4 flex flex-wrap items-center justify-between gap-4 transition-colors duration-state-change ease-state-change ${
            dragActive ? 'border-primary-text' : 'border-border-panel'
          }`}
        >
          <span className="pointer-events-none absolute -top-px -left-px w-3 h-3 border-t-2 border-l-2 border-primary-text" aria-hidden="true" />
          <span className="pointer-events-none absolute -top-px -right-px w-3 h-3 border-t-2 border-r-2 border-primary-text" aria-hidden="true" />
          <span className="pointer-events-none absolute -bottom-px -left-px w-3 h-3 border-b-2 border-l-2 border-primary-text" aria-hidden="true" />
          <span className="pointer-events-none absolute -bottom-px -right-px w-3 h-3 border-b-2 border-r-2 border-primary-text" aria-hidden="true" />

          <div className="flex items-center gap-4 min-w-0">
            <div className="w-24 h-14 rounded-sm overflow-hidden border border-border-panel bg-surface shrink-0">
              <img
                src={previewMeta.previewUrl}
                alt="Inspected suspect image"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="flex flex-col gap-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="font-mono text-mono-md text-on-surface tabular-nums truncate">
                  {previewMeta.fileName}
                </span>
                <span className="px-2 py-0.5 bg-surface-panel border border-border-panel rounded-sm font-mono text-mono-sm text-on-surface-muted tabular-nums">
                  {previewMeta.dimensions}
                </span>
              </div>
              <p className="text-body-sm text-on-surface-muted">
                {scanning
                  ? 'Running client-side RGB LSB extraction and ECDSA P-256 verification…'
                  : 'Drop a protected PNG exported from Protect Studio (or any suspect image) to verify authenticity.'}
              </p>
            </div>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="hidden"
            onChange={(e) => runVerification(e.target.files?.[0])}
          />
          <button
            type="button"
            disabled={scanning}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center justify-center gap-2 px-3.5 py-2 bg-surface-panel border border-border-panel hover:border-primary-text/60 text-on-surface rounded font-body text-label-md font-medium disabled:opacity-60 transition-colors duration-state-change ease-state-change shrink-0"
          >
            <span className="material-symbols-outlined text-[16px] text-primary-text" aria-hidden="true">
              upload_file
            </span>
            <span>{scanning ? 'Scanning…' : 'Select image to verify'}</span>
          </button>
        </div>
      </section>

      {errorMessage && (
        <p className="text-body-sm text-tampered-text bg-surface-recessed border border-tampered/50 rounded-sm px-3 py-2">
          {errorMessage}
        </p>
      )}

      {sideBySide && (
        <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="bg-surface-panel border border-border-panel rounded p-3 flex flex-col gap-2">
            <div className="flex items-center justify-between font-mono text-mono-sm">
              <span className="text-on-surface-muted">REFERENCE</span>
              <span className="text-verified-text">ORIGINAL SAMPLE</span>
            </div>
            <div className="aspect-video bg-surface-recessed border border-border-recessed rounded-sm overflow-hidden">
              <img
                src="/images/press_briefing_atrium_raw.png"
                alt="Reference original media"
                className="w-full h-full object-cover"
              />
            </div>
          </div>
          <div className="bg-surface-panel border border-border-panel rounded p-3 flex flex-col gap-2">
            <div className="flex items-center justify-between font-mono text-mono-sm">
              <span className="text-on-surface-muted">SCANNED IMAGE</span>
              <span className={style.stampClass}>
                {scanResult ? statusText : 'AWAITING SCAN'}
              </span>
            </div>
            <div className="aspect-video bg-surface-recessed border border-border-recessed rounded-sm overflow-hidden">
              <img
                src={previewMeta.previewUrl}
                alt="Scanned suspect media"
                className="w-full h-full object-cover"
              />
            </div>
          </div>
        </section>
      )}

      {/* Forensic Verdict Banner */}
      <section
        aria-label="Forensic verdict"
        className={`bg-surface-panel border border-border-panel border-l-4 ${
          scanResult ? style.borderClass : 'border-l-border-panel'
        } rounded p-5 flex flex-col gap-2`}
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center gap-2.5">
              <span
                className={`material-symbols-outlined text-[20px] ${
                  scanResult ? style.iconClass : 'text-on-surface-muted'
                }`}
                aria-hidden="true"
              >
                {scanResult ? style.icon : 'shield'}
              </span>
              <span
                className={`font-mono text-title-md font-semibold tracking-wide uppercase tabular-nums ${
                  scanResult ? style.stampClass : 'text-on-surface'
                }`}
              >
                {scanResult ? statusText : 'READY TO VERIFY'}
              </span>
            </div>
            <p className="text-body-md text-on-surface">
              {scanResult
                ? style.finding
                : 'No image scanned yet. Upload a PNG signed in Protect Studio to perform real VDNA\\x01 extraction and cryptographic verification.'}
            </p>
            {scanResult && (
              <p className="font-mono text-mono-sm text-on-surface-muted">
                KEY SOURCE: {scanResult.keySourceLabel}
              </p>
            )}
          </div>
        </div>
      </section>

      {/* 2x2 Forensic Readout Grid */}
      {detailMode === 'forensic' && (
        <section
          aria-label="Forensic telemetry readout"
          className="grid grid-cols-1 md:grid-cols-2 gap-4"
        >
          <div className="bg-surface-recessed border border-border-recessed rounded p-4 flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-mono-sm text-on-surface-muted uppercase tracking-wider">
                01 • VDNA\x01 Payload Header
              </span>
              <span
                className={`font-mono text-mono-sm ${
                  scanResult?.extracted ? 'text-verified-text' : 'text-on-surface-muted'
                }`}
              >
                {scanResult?.extracted ? 'EXTRACTED' : scanResult ? 'NOT FOUND' : 'WAITING'}
              </span>
            </div>
            <p className="font-mono text-mono-md text-on-surface tabular-nums">
              {scanResult?.extracted
                ? `Found (${scanResult.payloadLength}B JSON, ${scanResult.framedLength}B framed)`
                : scanResult
                  ? 'No valid VDNA\\x01 magic header in RGB LSB plane'
                  : '—'}
            </p>
          </div>

          <div className="bg-surface-recessed border border-border-recessed rounded p-4 flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-mono-sm text-on-surface-muted uppercase tracking-wider">
                02 • ECDSA P-256 Signature
              </span>
              <span
                className={`font-mono text-mono-sm ${
                  scanResult?.signatureValid
                    ? 'text-verified-text'
                    : scanResult?.extracted
                      ? 'text-tampered-text'
                      : 'text-on-surface-muted'
                }`}
              >
                {scanResult?.signatureValid
                  ? 'VALID'
                  : scanResult?.extracted
                    ? 'INVALID'
                    : 'WAITING'}
              </span>
            </div>
            <p className="font-mono text-mono-md text-on-surface tabular-nums">
              {scanResult?.extracted
                ? `fp: ${shortHex(scanResult.extracted.keyFingerprint, 6, 6)}`
                : '—'}
            </p>
          </div>

          <div className="bg-surface-recessed border border-border-recessed rounded p-4 flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-mono-sm text-on-surface-muted uppercase tracking-wider">
                03 • Masked RGB Pixel SHA-256
              </span>
              <span
                className={`font-mono text-mono-sm ${
                  scanResult?.extracted
                    ? scanResult.pixelHashMatch
                      ? 'text-verified-text'
                      : 'text-tampered-text'
                    : 'text-on-surface-muted'
                }`}
              >
                {scanResult?.extracted
                  ? scanResult.pixelHashMatch
                    ? 'MATCH'
                    : 'MISMATCH'
                  : scanResult
                    ? 'HASHED'
                    : 'WAITING'}
              </span>
            </div>
            <p
              className={`font-mono text-mono-md tabular-nums ${
                scanResult?.extracted
                  ? scanResult.pixelHashMatch
                    ? 'text-verified-text'
                    : 'text-tampered-text'
                  : 'text-on-surface'
              }`}
            >
              {scanResult?.extracted
                ? scanResult.pixelHashMatch
                  ? shortHex(scanResult.computedPixelHash, 8, 8)
                  : `Exp ${shortHex(scanResult.extracted.pixelHash, 4, 4)} / Got ${shortHex(scanResult.computedPixelHash, 4, 4)}`
                : scanResult
                  ? shortHex(scanResult.computedPixelHash, 8, 8)
                  : '—'}
            </p>
          </div>

          <div className="bg-surface-recessed border border-border-recessed rounded p-4 flex flex-col gap-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-mono-sm text-on-surface-muted uppercase tracking-wider">
                04 • dHash Hamming Distance
              </span>
              <span className="font-mono text-mono-md text-on-surface tabular-nums">
                {scanResult ? `${distance} / 64` : '— / 64'}
              </span>
            </div>

            <div className="relative pt-1 pb-2">
              <div className="relative h-2.5 w-full bg-surface-panel border border-border-panel rounded-sm overflow-visible">
                <div
                  className={`h-full rounded-sm transition-all duration-panel-toggle ${
                    distance <= 10 ? 'bg-primary-text' : 'bg-warning'
                  }`}
                  style={{ width: `${scanResult ? barPct : 0}%` }}
                />
                <div
                  className="absolute -top-1 -bottom-1 w-0.5 bg-warning"
                  style={{ left: '15.625%' }}
                  aria-hidden="true"
                />
              </div>
              <div className="flex items-center justify-between mt-1.5 font-mono text-mono-sm text-on-surface-muted tabular-nums">
                <span>0</span>
                <span className="text-warning" style={{ marginLeft: '8%' }}>
                  THRESHOLD: 10
                </span>
                <span>64</span>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Bottom action row */}
      <section
        aria-label="Evidence report actions"
        className="bg-surface-panel border border-border-panel rounded px-5 py-3.5 flex flex-wrap items-center justify-between gap-4"
      >
        <p className="text-body-sm text-warning">
          Note: JPEG conversion or messaging-app compression destroys embedded RGB LSB DNA bits.
        </p>

        <button
          type="button"
          onClick={() =>
            onOpenReport?.({
              assetId: scanResult?.extracted?.assetId || 'unregistered',
              verdict: scanResult?.verdictKey || 'unverified',
              expectedHash: scanResult?.extracted?.pixelHash || '—',
              computedHash: scanResult?.computedPixelHash || '—',
              dhash: `0x${scanResult?.dhash || '0000000000000000'}`,
              distance: scanResult ? distance : 64,
              issuedAt: scanResult?.extracted?.createdAt || '—',
              verifiedAt: new Date().toISOString(),
              payloadBytes: scanResult?.framedLength || 0,
            })
          }
          className="inline-flex items-center justify-center gap-2 px-4 py-2 bg-primary text-on-primary rounded font-body text-label-md font-medium hover:bg-primary/90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary transition-colors duration-state-change ease-state-change shrink-0"
        >
          <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
            description
          </span>
          <span>Open Evidence Report</span>
        </button>
      </section>
    </main>
  );
}
