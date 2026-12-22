import { useEffect, useState } from 'react';
import Navbar from './components/Navbar';
import { getOrCreateDeviceKey, shortHex } from './lib/veridnaCrypto';
import { supabase } from './lib/supabaseClient';
import EvidenceReportPage from './pages/EvidenceReportPage';
import MyVaultPage from './pages/MyVaultPage';
import ProtectStudioPage from './pages/ProtectStudioPage';
import SignInPage from './pages/SignInPage';
import VerifyScannerPage from './pages/VerifyScannerPage';
import {
  SCHEMA_MODE_NOTICE,
  deleteProtectedAsset,
  fetchProtectedAssets,
  listProofRecords,
  registerPublicKey,
} from './services/veriDnaApi';

export default function App() {
  const [route, setRoute] = useState('protect');
  const [isDark, setIsDark] = useState(true);
  const [user, setUser] = useState(null);
  const [deviceKey, setDeviceKey] = useState(null);
  const [assets, setAssets] = useState([]);
  const [activeReport, setActiveReport] = useState(null);
  const [connectionState, setConnectionState] = useState({
    status: 'checking',
    detail: 'Checking Supabase connection…',
  });

  // Sync Tailwind dark class with root <html> element
  useEffect(() => {
    const root = document.documentElement;
    if (isDark) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [isDark]);

  // Load or generate non-extractable ECDSA P-256 key pair persisted in IndexedDB
  useEffect(() => {
    let active = true;
    getOrCreateDeviceKey()
      .then(async (key) => {
        if (!active) return;
        setDeviceKey(key);
        await registerPublicKey({
          userId: null,
          dnaHandle: null,
          keyFingerprint: key.keyFingerprint,
          publicJwk: key.publicJwk,
        });
        console.info(
          `[VeriDNA] Non-extractable ECDSA P-256 key ready in IndexedDB — fp: ${shortHex(key.keyFingerprint, 6, 6)}`
        );
      })
      .catch((err) => {
        console.error('[VeriDNA] Could not initialize IndexedDB signing key:', err);
      });
    return () => {
      active = false;
    };
  }, []);

  // Track Supabase Auth session
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setUser(data.session?.user ?? null);
    });
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
    });
    return () => subscription.unsubscribe();
  }, []);

  // Subtle live connection check via fetchProtectedAssets() + merge local proof records
  useEffect(() => {
    let active = true;
    async function checkSupabase() {
      try {
        const [remoteData, localRecords] = await Promise.all([
          fetchProtectedAssets(),
          listProofRecords(),
        ]);
        if (!active) return;
        const remoteRows = remoteData ?? [];
        const merged = [
          ...localRecords.filter(
            (loc) =>
              !remoteRows.some(
                (r) =>
                  r.dna_fingerprint &&
                  r.dna_fingerprint === (loc.dna_fingerprint || loc.asset_id)
              )
          ),
          ...remoteRows,
        ];
        setAssets(merged);
        setConnectionState({
          status: 'connected',
          detail: `Connected to Supabase (${remoteRows.length} rows in protected_assets). ${SCHEMA_MODE_NOTICE}`,
        });
        console.info(
          `[VeriDNA] Supabase connected — protected_assets rows: ${remoteRows.length}. ${SCHEMA_MODE_NOTICE}`
        );
      } catch (err) {
        if (!active) return;
        const localRecords = await listProofRecords();
        setAssets(localRecords);
        setConnectionState({
          status: 'error',
          detail: `Connection error: ${err.message}`,
        });
        console.error('[VeriDNA] Supabase connection check failed:', err.message);
      }
    }
    checkSupabase();
    return () => {
      active = false;
    };
  }, [user]);

  async function handleSignOut() {
    await supabase.auth.signOut();
    setUser(null);
    setRoute('auth');
  }

  function handleOpenReport(reportPayload) {
    setActiveReport(reportPayload);
    setRoute('report');
  }

  function handleAssetCreated(record) {
    setAssets((prev) => [
      record,
      ...prev.filter((item) => item.id !== record.id),
    ]);
  }

  async function handleDeleteAsset(row) {
    if (row.localOnly) {
      setAssets((prev) => prev.filter((item) => item.id !== row.id));
      return;
    }
    try {
      await deleteProtectedAsset(row.id);
      setAssets((prev) => prev.filter((item) => item.id !== row.id));
    } catch (err) {
      console.error('[VeriDNA] Failed to delete asset:', err.message);
    }
  }

  const keyFingerprintShort = shortHex(
    deviceKey?.keyFingerprint || '8f3a91c2',
    4,
    4
  );

  if (route === 'auth') {
    return (
      <SignInPage
        isDark={isDark}
        onToggleTheme={() => setIsDark((prev) => !prev)}
        onGuestVerify={() => setRoute('verify')}
        onAuthenticated={(signedInUser) => {
          setUser(signedInUser);
          setRoute('protect');
        }}
      />
    );
  }

  if (route === 'report') {
    return (
      <EvidenceReportPage
        report={activeReport}
        isDark={isDark}
        onToggleTheme={() => setIsDark((prev) => !prev)}
        onBack={() => setRoute('verify')}
        user={user}
        deviceKey={deviceKey}
      />
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-surface text-on-surface">
      <Navbar
        activeRoute={route}
        onNavigate={setRoute}
        isDark={isDark}
        onToggleTheme={() => setIsDark((prev) => !prev)}
        connectionState={connectionState}
        user={user}
        keyFingerprintShort={keyFingerprintShort}
        onSignOut={handleSignOut}
      />

      {route === 'protect' && (
        <ProtectStudioPage
          user={user}
          deviceKey={deviceKey}
          onAssetCreated={handleAssetCreated}
          onOpenReport={handleOpenReport}
        />
      )}

      {route === 'verify' && (
        <VerifyScannerPage
          deviceKey={deviceKey}
          knownAssets={assets}
          onOpenReport={handleOpenReport}
        />
      )}

      {route === 'vault' && (
        <MyVaultPage
          user={user}
          deviceKey={deviceKey}
          assets={assets}
          onDeleteAsset={handleDeleteAsset}
          onOpenReport={handleOpenReport}
        />
      )}
    </div>
  );
}
