# Rise Firestore Security Specification (Phase 0 TDD)

## Data Invariants
1. **Identity & Anti-Spoofing**: Users can only create or modify their own public profile (`/users/{userId}`), their own private info (`/users/{userId}/private/info`), their own saved items, their own posts/reels/stories (`authorId == request.auth.uid`), their own likes (`userId == request.auth.uid`), their own comments (`userId == request.auth.uid`), and their own sent messages (`senderId == request.auth.uid`).
2. **PII Isolation**: User email addresses are stored exclusively in `/users/{userId}/private/info`, never in public `/users/{userId}` docs. Only the account owner or bootstrapped admin can read `/users/{userId}/private/info`.
3. **Immutable Ownership & Temporal Integrity**: `createdAt` must equal `request.time` on creation and never change on update. `authorId`, `userId`, `senderId`, and `id` are immutable after creation.
4. **Atomic Counter Synchronization**: Post and Reel `likesCount` / `commentsCount` and User `followersCount` / `followingCount` / `postsCount` can only change by `+1` or `-1` in lockstep with the corresponding subcollection or entity write (`existsAfter` / `getAfter`).
5. **Private DM Isolation**: Only users listed in `conversation.participantIds` (strictly bounded `size() == 2`) can read, list, update, or send messages inside `/conversations/{conversationId}`.
6. **Privilege Escalation Prevention**: Users cannot self-assign `isVerified: true` or elevate `badge` to `'Admin'` unless they pass `isAdmin()`.

## Dirty Dozen Adversarial Payloads
1. **Identity Spoofing on Post**: Creating `/posts/p_evil` with `authorId: "victim_uid"` while authenticated as `"attacker_uid"` -> `PERMISSION_DENIED`.
2. **Shadow Field Injection on Profile**: Creating `/users/attacker` with extra field `isSuperAdmin: true` -> `PERMISSION_DENIED` (`keys().hasOnly(...)`).
3. **Self-Verification Escalation**: Creating or updating `/users/attacker` with `isVerified: true` or `badge: "Admin"` -> `PERMISSION_DENIED`.
4. **PII Blanket Scrape**: Reading `/users/victim_uid/private/info` as `"attacker_uid"` -> `PERMISSION_DENIED`.
5. **Unverified Email Write**: Attempting any write with `request.auth.token.email_verified == false` -> `PERMISSION_DENIED`.
6. **ID Poisoning**: Creating `/posts/` with a 200-char ID or invalid characters (`../admin`) -> `PERMISSION_DENIED` (`isValidId()`).
7. **Timestamp Forgery**: Creating a post with `createdAt` backdated to 2020 instead of `request.time` -> `PERMISSION_DENIED`.
8. **Orphaned Comment**: Creating `/posts/nonexistent_post/comments/c_1` -> `PERMISSION_DENIED` (`exists()`).
9. **Like Count Tampering**: Updating `/posts/p_1` `likesCount` by `+1000` without an atomic like document in `/posts/p_1/likes/{uid}` -> `PERMISSION_DENIED`.
10. **DM Eavesdropping**: Reading `/conversations/conv_1/messages/m_1` when `request.auth.uid` is not in `participantIds` -> `PERMISSION_DENIED`.
11. **Unbounded Array / Resource Exhaustion**: Creating a conversation with 50 participants or a 50KB caption -> `PERMISSION_DENIED`.
12. **Notification Spoofing / Blanket List**: Listing `/notifications` without scoping to `recipientId == request.auth.uid`, or marking another user's notification read -> `PERMISSION_DENIED`.
