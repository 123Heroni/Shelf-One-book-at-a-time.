# Shelf Optional End-to-End Encrypted Sync Design

Shelf works 100% offline with zero forced accounts. When a reader optionally wants cross-device sync in a future release, the data layer is already structured so sync can be layered on with zero schema rewrites.

## 1. Local Data Readiness (Already Implemented)
- **Immutable UUID primary keys**: Every syncable record (`profile`, `sessions`, `highlights`, `notebooks`, `words`, `wishlist`, `categories`, `badges`, `finished`) carries a UUID v4 `id`.
- **Conflict resolution metadata**: Every record carries `createdAt` (epoch ms), `updatedAt` (epoch ms), and `deletedAt` (nullable epoch ms tombstone so deletions propagate safely without resurrecting deleted highlights or words).
- **Change log table (`db.changeLog`)**: Tracks local mutations (`id`, `entityType`, `entityId`, `op: 'upsert' | 'delete'`, `updatedAt`, `syncedAt`) so background sync uploads only un-synced deltas rather than rewriting the entire library.

## 2. Key Derivation and Identity (Zero-Knowledge)
Users choose one of two passwordless roots:
1. **Passkey with WebAuthn `prf` extension**: Derive a 256-bit master secret deterministically from the authenticator's PRF output (`HKDF-SHA256` with salt `shelf-sync-v1`).
2. **12-word recovery phrase (BIP39)**: Generated client-side with `crypto.getRandomValues`, converted to a 256-bit seed via PBKDF2-SHA256, and never transmitted to any server.

From the master root key (`K_master`), derive two non-extractable `CryptoKey`s via `HKDF`:
- `K_auth`: Public identifier hash (`SHA-256(HKDF(K_master, "auth"))`) used as the anonymous vault ID.
- `K_enc`: AES-GCM 256-bit key used strictly inside the browser.

## 3. Client-Side Encryption Envelope
Before any payload leaves the browser:
1. Serialize dirty records from `db.changeLog` (plus optional encrypted book blobs chunked by SHA-256 content hash so identical EPUBs deduplicate).
2. Generate a fresh 96-bit random IV (`crypto.getRandomValues(new Uint8Array(12))`).
3. Encrypt with `crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData }, K_enc, plaintext)`.
4. Upload `{ vaultId, recordId, updatedAt, iv, ciphertext }` over HTTPS. The server sees only opaque ciphertexts and numeric timestamps.

## 4. Pull, Merge, and Recovery
- Pull fetches encrypted deltas where `serverSeq > lastSyncedSeq`.
- Decrypt client-side and apply Last-Writer-Wins (`incoming.updatedAt >= local.updatedAt`), preserving `deletedAt` tombstones for 90 days before compaction.
- Lost device recovery requires only scanning the passkey or entering the 12-word phrase on a new device.
