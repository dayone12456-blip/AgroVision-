# AgroVision AI Security Specification

## Data Invariants
1. User profiles (`/users/{userId}`) contain PII (`email`) and are strictly readable and writable only by the owning authenticated user (`request.auth.uid == userId`) or a verified administrator.
2. Admin privileges (`/admins/{adminUid}`) cannot be self-assigned. Bootstrapped admin access requires both `request.auth.token.email == 'rabirasisay81@gmail.com'` AND `request.auth.token.email_verified == true`, or an existing `/admins/{request.auth.uid}` record.
3. Saved analyses (`/analyses/{analysisId}`) must belong to `request.auth.uid` on creation (`ownerId == request.auth.uid`), keep `ownerId` and `createdAt` immutable, and never accept arbitrary extra fields or oversized arrays/blobs.
4. Reference catalogs (`/crops`, `/diseases`, `/weeds`, `/articles`, `/sources`, `/translations`) are publicly readable so farmers on low-bandwidth mobile devices can browse immediately, and writable exclusively by verified administrators.
5. Contact messages (`/contactMessages/{messageId}`) are create-only for visitors with strict size/type checks and readable/deletable only by verified administrators.
6. All timestamps must equal `request.time` on creation/update; all document IDs must pass `isValidId()`.

## Dirty Dozen Adversarial Payloads
1. Unauthenticated write to `/users/alice` (rejected: not signed in).
2. Cross-user read of `/users/bob` as `alice` (rejected: PII isolation).
3. Spoofed `ownerId` on `/analyses/a1` (`ownerId: 'bob'` written by `alice`, rejected).
4. Shadow field injection (`isAdmin: true` or `verified: true`) on `/users/alice` create or update (rejected by `hasOnly`).
5. Unverified email spoofing as `rabirasisay81@gmail.com` with `email_verified: false` attempting `/crops/c1` write (rejected).
6. Non-admin updating `/crops/maize` (rejected).
7. Non-admin creating `/admins/alice` (rejected).
8. Oversized ID string (>128 chars or special characters) in `/analyses/{id}` (rejected by `isValidId`).
9. Client-forged `createdAt` timestamp not equal to `request.time` on `/analyses/a2` (rejected).
10. Unbounded array (`selectedCrops` length > 30 or `recommendations` length > 20) (rejected).
11. Unscoped `list` query on `/analyses` without `where('ownerId', '==', uid)` by non-admin (rejected by `resource.data.ownerId == request.auth.uid`).
12. Value poisoning: invalid type for `confidencePercent` (string instead of number) or `summary` (>2500 chars) on `/analyses/a3` (rejected by `isValidAnalysis`).
