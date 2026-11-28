# Security Notes

## Intended trust boundary

File encryption, decryption, password-based key derivation, and metadata encryption are intended to run in the user's browser. Microsoft receives encrypted file objects and encrypted index data, plus unavoidable transport/account/storage metadata.

## Cryptography in this prototype

- File encryption: AES-256-GCM through Web Crypto API.
- KDF: Argon2id via hash-wasm (CDN import in this prototype).
- Key derivation: HKDF-SHA-256.
- Per-file DEK: random 256-bit key.
- GCM nonce: random 96-bit nonce for each encryption operation.
- GCM AAD: binds file payload to the Secure Cloud file ID.

Do not treat this prototype as independently audited cryptographic software. Review nonce lifecycle, format versioning, rollback behavior, large-file chunking, and recovery semantics before production.

## Known limitations

1. The initial file path reads the complete plaintext file into memory.
2. The encrypted index is a single object; concurrent edits from multiple devices can overwrite one another.
3. OneDrive object sizes and timestamps remain observable.
4. The static JavaScript delivery channel remains part of the trusted computing base.
5. Recovery-key UX and lifecycle need further review.
6. No PQC is implemented in this version.
7. There is no robust version history or authenticated rollback detection yet.

## Incident response

If the application origin or a release is suspected compromised, stop using it, revoke the Microsoft app's consent, review published assets, and assess whether vault keys were exposed.
