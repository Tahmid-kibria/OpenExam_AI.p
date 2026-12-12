# OpenExam AI Firestore Security Specification

## 1. Data Invariants
1. `/users/{userId}` can only be read, created, or updated by the verified owner (`request.auth.uid == userId && request.auth.token.email_verified == true`), and `uid` must match `request.auth.uid`.
2. `/users/{userId}/workspace/{docId}` belongs strictly to `userId` (`ownerId == request.auth.uid`), requires parent `/users/{userId}` existence on creation, and uses server timestamps (`updatedAt == request.time`).
3. `/users/{userId}/studyLogs/{logId}` belongs strictly to `userId`, is immutable once logged (create/read/delete by owner only), and bounds string lengths and numeric `minutes`.
4. All other document paths default to deny (`allow read, write: if false`).

## 2. Dirty Dozen Adversarial Payloads (Must Return PERMISSION_DENIED)
1. Unauthenticated read of `/users/userA`.
2. Unverified email (`email_verified: false`) attempting write to `/users/userA`.
3. Cross-user read (`userB` reading `/users/userA`) leaking PII `email`.
4. Cross-user `list` query on `/users` collection without owner isolation.
5. Identity spoofing: `userA` writing `uid: "userB"` inside `/users/userA`.
6. Ghost/shadow field injection: `userA` writing `isAdmin: true` in `/users/userA`.
7. Role escalation: `userA` setting `role: "admin"` instead of `"student" | "teacher"`.
8. Oversized document ID poisoning (`1500` chars) on `/users/{longId}`.
9. Oversized `displayName` string (`> 80` chars) to `/users/userA`.
10. Client-forged `createdAt` or `updatedAt` timestamp not equal to `request.time`.
11. Modifying immutable `createdAt` or `uid` on `/users/userA` update.
12. Orphaned write to `/users/userA/workspace/state` without existing parent `/users/userA` or mismatched `ownerId`.
