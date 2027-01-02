# Security Specification — Arabic Media Gallery

## Data Invariants
1. **Single Owner Write Access**: Only the verified owner account (`request.auth.token.email == 'eldoodmahmoud0@gmail.com' && request.auth.token.email_verified == true`) may create, update, or delete `/media/{mediaId}` documents or call mutating `/api/media/*` server endpoints.
2. **Public Read / View-Only Visitors**: Unauthenticated visitors and non-owner signed-in users may only read public media records (`isPublic == true`) and stream media files via `GET /api/media/:filename`.
3. **No PII in Public Documents**: `/media/{mediaId}` stores only `ownerId` (UID), never email addresses, phone numbers, or private account data.
4. **Strict Immutability & Server Timestamps**: `ownerId`, `createdAt`, `originalName`, `kind`, `mimeType`, `size`, `storageFile`, and `mediaUrl` are immutable after creation. `createdAt` and `updatedAt` must equal `request.time`.
5. **Strict Key & Type Validation**: Every string has a `.size()` bound, IDs match `^[a-zA-Z0-9_-]+$`, `mediaUrl` must strictly match either `^/api/media/[a-zA-Z0-9_-]+\.(ext)$` or `^https://res.cloudinary.com/<cloud>/(image|video)/upload/[a-zA-Z0-9._/-]+\.(ext)$` (with matching `storageFile`), and shadow/ghost fields are rejected via `hasOnly`.

## Dirty Dozen Attack Payloads (All Must Return PERMISSION_DENIED)
1. **Unauthenticated Create**: Anonymous visitor posts a new document to `/media/abc123`.
2. **Non-Owner Signed-In Create**: Different Google user (`attacker@gmail.com`, `email_verified: true`) tries to create `/media/abc123`.
3. **Email Spoofing Attack**: User with `email: 'eldoodmahmoud0@gmail.com'` but `email_verified: false` tries to create/delete media.
4. **Identity Spoofing**: Owner tries to create a doc with `ownerId: 'some-other-uid'` instead of `request.auth.uid`.
5. **Shadow / Ghost Field Injection**: Owner creates a doc with an extra unexpected key `{ isAdmin: true }`.
6. **Path Variable ID Poisoning**: Request uses a 200-char or symbol-filled document ID (`../etc/passwd`).
7. **XSS / External URL Injection**: Owner submits `mediaUrl: "javascript:alert(1)"` or `"https://evil.com/x.jpg"`.
8. **Oversized String Poisoning**: Owner submits `name` with 500 characters (exceeds 160 maxLength).
9. **Client Timestamp Tampering**: Owner sets `createdAt` to a backdated timestamp instead of `request.time`.
10. **Immutable Field Mutation**: Owner attempts to update `storageFile`, `mediaUrl`, `size`, or `ownerId` on an existing doc.
11. **Value Poisoning on Update**: Owner sends `{ favorite: "yes", updatedAt: request.time }` (wrong type for boolean `favorite`).
12. **Visitor Delete / Unscoped List**: Visitor attempts to delete `/media/abc123` or list non-public documents (`isPublic == false`).

## Custom Ads (`/ads/{adId}`) Invariants
- Only the verified owner (`eldoodmahmoud0@gmail.com`, `email_verified == true`) may create, update, delete, or read inactive (`active == false`) ads.
- Visitors may only `get`/`list` ads where `active == true`.
- `imageUrl` must strictly match `'/api/media/' + imageStorageFile` OR a verified `https://res.cloudinary.com/<cloud>/image/upload/...` image URL (safe image extensions only; no arbitrary URLs or base64 blobs).
- Optional `linkUrl` (when provided) must match `^https?://.+` and be <= 300 chars (blocks `javascript:` XSS URIs).
- `ownerId`, `createdAt`, `imageStorageFile`, and `imageUrl` are immutable after creation; `updatedAt` must equal `request.time`.

## Site Settings (`/settings/site`) Invariants
- Only document ID `site` is readable (`get`) publicly; `list` is disabled.
- Only the verified owner (`eldoodmahmoud0@gmail.com`, `email_verified == true`) may create, update, or delete `/settings/site`.
- `logoUrl` must strictly match `'/api/media/' + logoStorageFile` OR a verified `https://res.cloudinary.com/<cloud>/image/upload/...` image URL (safe image extensions only; no arbitrary URLs or base64 blobs).
- `ownerId` must equal `request.auth.uid` and `updatedAt` must equal `request.time`.


