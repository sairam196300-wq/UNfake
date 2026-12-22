import { useEffect, useState } from 'react';
import { fetchProtectedAssets } from './services/veriDnaApi';

export default function App() {
  const [status, setStatus] = useState('Checking Supabase connection...');
  const [assets, setAssets] = useState([]);

  useEffect(() => {
    async function checkConnection() {
      try {
        const data = await fetchProtectedAssets();
        setAssets(data ?? []);
        setStatus('Connected to Supabase successfully.');
      } catch (err) {
        setStatus(`Connection error: ${err.message}`);
      }
    }
    checkConnection();
  }, []);

  return (
    <main style={{ padding: '2rem', fontFamily: 'system-ui, sans-serif' }}>
      <h1>VeriDNA</h1>
      <p>{status}</p>
      <p>Rows returned from protected_assets: {assets.length}</p>
    </main>
  );
}
