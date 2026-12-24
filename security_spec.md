# Chronicle Cloud Sync — Security Specification (Phase 0)

## 1. Data Invariants & Master Source of Truth
1. **Strict Single-Owner Isolation:** Every cloud document lives under `/users/{userId}/...`. Only an authenticated user with `request.auth.uid == userId` and `request.auth.token.email_verified == true` may read or write any document in their own namespace. Zero cross-user reads or writes exist.
2. **Master Gate on Story Chunks:** A `CloudStoryChunk` at `/users/{userId}/stories/{storyId}/chunks/{chunkId}` can only be read, created, updated, or deleted if its parent `/users/{userId}/stories/{storyId}` exists and has `ownerId == request.auth.uid`.
3. **Immutable Identity & Creation Timestamps:** `ownerId`, `storyId`, `chunkId`, `bucket`, `chunkIndex`, and `createdAt` can never change after creation.
4. **Strict Server Timestamps:** `createdAt` must equal `request.time` on create; `updatedAt` must equal `request.time` on create and update.
5. **No Shadow Fields & Bounded Sizes:** Every document enforces `keys().hasAll(...) && keys().hasOnly(...)` on create, `affectedKeys().hasOnly(...)` on update, `isValidId(...)` on all single-doc path variables, and strict `.size()` limits on every string and list.
6. **Zero PII Stored in Firestore:** No user email, phone number, or address is stored in Firestore documents; authentication identity stays strictly in Firebase Auth.

## 2. The "Dirty Dozen" Adversarial Payloads (Must All Be Denied)
1. **Cross-User Read (`GET`):** User B requests `/users/{userA}/private/syncMeta` -> `PERMISSION_DENIED`.
2. **Cross-User List (`LIST`):** User B lists `/users/{userA}/stories` -> `PERMISSION_DENIED`.
3. **Owner Spoofing (`CREATE`):** User A writes `/users/{userA}/stories/s1` with `ownerId: "userB"` -> `PERMISSION_DENIED`.
4. **Unverified Email Write (`CREATE`):** User A with `email_verified: false` creates `/users/{userA}/private/syncMeta` -> `PERMISSION_DENIED`.
5. **Shadow / Ghost Field Injection (`CREATE`):** User A creates `/users/{userA}/private/workspace` with extra key `isAdmin: true` -> `PERMISSION_DENIED`.
6. **Shadow Field Update (`UPDATE`):** User A updates `/users/{userA}/stories/s1` adding ghost key `plan: "unlimited"` -> `PERMISSION_DENIED`.
7. **Immutable Field Mutation (`UPDATE`):** User A updates `/users/{userA}/stories/s1` modifying `createdAt` or `storyId` -> `PERMISSION_DENIED`.
8. **Client-Forged Timestamp (`CREATE`/`UPDATE`):** User A supplies a backdated client timestamp instead of `request.time` -> `PERMISSION_DENIED`.
9. **ID Poisoning (`CREATE`):** User A attempts to create `/users/{userA}/stories/bad$id..1500chars` -> `PERMISSION_DENIED`.
10. **Orphaned Chunk Write (`CREATE`):** User A writes `/users/{userA}/stories/nonexistent/chunks/entries_0` when parent story doc does not exist -> `PERMISSION_DENIED`.
11. **Oversized Array / String DoW (`CREATE`/`UPDATE`):** User A sends `title` > 200 chars or `items.size() > 500` -> `PERMISSION_DENIED`.
12. **Invalid Enum / Value Poisoning (`UPDATE`):** User A writes chunk with `bucket: "invalid"` or sets `syncRevision: "999"` (wrong type) -> `PERMISSION_DENIED`.
