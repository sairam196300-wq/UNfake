# VeriDNA — Phase 1 MVP

VeriDNA is a client-side cryptographic media-signing and tamper-detection web app built with **React + Vite**, **Tailwind CSS**, **Web Crypto API**, **IndexedDB**, and **Supabase** metadata storage.

**Privacy guarantee:** Raw images and private signing keys stay strictly on the user's device — they are never uploaded to Supabase or serialized to `localStorage`.

## What Phase 1 MVP Does

- **Device Identity & ECDSA P-256 Signing (`src/lib/veridnaCrypto.js`)**:
  - Generates a **non-extractable** ECDSA `P-256` key pair via the browser Web Crypto API.
  - Persists the private `CryptoKey` inside **IndexedDB** (`veridna_keystore`).
  - Exports only the **public key JWK** and computes a canonical SHA-256 `keyFingerprint`.
  - Signs and verifies the deterministic canonical string `v1|${assetId}|${pixelHash}|${createdAt}|${keyFingerprint}` using ECDSA SHA-256 with **hex-encoded signatures** (`signature_hex`).
- **PNG LSB Steganography & Tamper Check (`src/lib/lsbStego.js`)**:
  - Computes a **canonical masked-pixel SHA-256 hash** over image width/height plus every R, G, and B byte masked with `& 0xFE` (zeroing bit 0 so embedding DNA never invalidates the hash).
  - Embeds UTF-8 JSON Digital DNA framed with a fixed 9-byte header (`VDNA` + version `0x01` + big-endian uint32 byte length) into **R, G, and B LSB bits only** (Alpha channel skipped).
  - Exports protected media losslessly as PNG (`canvas.toBlob(..., 'image/png')`).
  - Verifies extracted payloads and reports exact statuses: `AUTHENTIC`, `TAMPERED (pixel hash mismatch)`, `TAMPERED (invalid signature)`, or `NO VERIDNA PAYLOAD FOUND`.
- **Precision Security Console UI**:
  - **Protect Studio** — upload/sign media, inspect metadata/pipeline steps, toggle dark/light mode, download protected PNG.
  - **Verify Scanner** — guest-accessible scanner with forensic readout grid, side-by-side compare, and dHash distance bar.
  - **My Vault** — inspect non-extractable device key, export public JWK only, browse/filter registered proof records.
  - **Evidence Report** — printable / PDF-ready certificate and downloadable JSON proof.
  - **Sign In / Create Account** — Supabase Auth integration with Guest Verify access.

> **Important:** JPEG conversion or messaging-app re-compression (WhatsApp, Instagram, X, etc.) destroys embedded RGB LSB DNA bits. Always distribute protected originals as lossless **PNG** files.

## Supabase Tables

Frontend API helpers in `src/services/veriDnaApi.js` map directly to:

| Table | Columns |
| :--- | :--- |
| **`veridna_keys`** | `user_id`, `dna_handle`, `public_key_jwk`, `key_fingerprint` |
| **`veridna_records`** | `asset_id`, `user_id`, `key_fingerprint`, `pixel_sha256`, `dhash_hex`, `signature_hex`, `media_width`, `media_height`, `issued_at` |

> Note: Never put Supabase secret keys or `service_role` keys in frontend code or `.env.local`. Only the public `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` are used in the browser.

## Local Setup

1. **Install dependencies**
   ```bash
   npm install
   ```

2. **Configure environment variables**
   Copy `.env.example` to `.env.local` and fill in your Supabase project URL and publishable key:
   ```bash
   cp .env.example .env.local
   ```
   ```env
   VITE_SUPABASE_URL=https://YOUR_PROJECT_ID.supabase.co
   VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_YOUR_KEY
   ```

3. **Run the development server**
   ```bash
   npm run dev
   ```

4. **Run automated crypto & LSB steganography tests**
   ```bash
   node tests/veridna.test.mjs
   ```

5. **Build & lint for production**
   ```bash
   npm run build
   npm run lint
   ```
## Deployment
- Production deployment configured on Vercel.
