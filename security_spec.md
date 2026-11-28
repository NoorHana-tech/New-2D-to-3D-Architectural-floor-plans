# Firestore Security Specification

## Data Invariants
1. `users/{userId}` documents contain user PII (`email`, `displayName`, `photoURL`) and may only be read or written by the authenticated verified owner (`request.auth.uid == userId && request.auth.token.email_verified == true`).
2. `users/{userId}/projects/{projectId}` documents belong strictly to `ownerId == userId == request.auth.uid`.
3. `createdAt` and `ownerId` are immutable after creation; `createdAt` on create and `updatedAt` on create/update must equal `request.time`.
4. All array collections (`rooms`, `customWalls`, `walls`, `openings`, `furniture`) and string fields have bounded lengths to prevent resource exhaustion and shadow fields are blocked via `keys().hasAll(...)` / `keys().hasOnly(...)` / `affectedKeys().hasOnly(...)`.

## Adversarial Payloads ("Dirty Dozen")
1. Unauthenticated read of `/users/u1/projects/p1` -> `PERMISSION_DENIED`
2. Unverified email write to `/users/u1` (`email_verified == false`) -> `PERMISSION_DENIED`
3. Cross-user read (`uid == u2` reading `/users/u1`) -> `PERMISSION_DENIED`
4. Cross-user list (`uid == u2` listing `/users/u1/projects`) -> `PERMISSION_DENIED`
5. Spoofed `ownerId` on project create (`uid == u1`, `ownerId: 'u2'`) -> `PERMISSION_DENIED`
6. Ghost field (`isAdmin: true`) on project create -> `PERMISSION_DENIED`
7. Client-forged timestamp (`updatedAt: clientDate` != `request.time`) -> `PERMISSION_DENIED`
8. Mutating `ownerId` or `createdAt` on project update -> `PERMISSION_DENIED`
9. Oversized document ID (`projectId` > 128 chars or invalid characters) -> `PERMISSION_DENIED`
10. Oversized project `name` (> 160 chars) or empty `name` -> `PERMISSION_DENIED`
11. Invalid `units` enum (`units: 'cm'`) -> `PERMISSION_DENIED`
12. Oversized array (`rooms.size() > 100`) -> `PERMISSION_DENIED`
