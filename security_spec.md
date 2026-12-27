# IDEAS WORLD — Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Strict PII Isolation**: Emails and blocked user lists exist only in `/usersPrivate/{uid}` and are readable/writable strictly by `uid == request.auth.uid` or a verified Admin. Public `/profiles/{uid}` and `/usernames/{username}` never store emails, phones, or addresses.
2. **Unique Username Integrity**: A username reservation in `/usernames/{username}` must match lowercase `^[a-z0-9_]{3,30}$` and bind `uid == request.auth.uid` immutably.
3. **No Self-Assigned Roles**: Client-created `/profiles/{uid}` documents must strictly set `role == 'member'`; only `/admins/{uid}` or the bootstrapped verified email (`pm226903@gmail.com` with `email_verified == true`) grants admin access.
4. **Idea Ownership & Integrity**: An idea in `/ideas/{ideaId}` must have `authorId == request.auth.uid` on create, immutable `id`/`authorId`/`createdAt`, `visibility == 'public'`, bounded arrays (`tags.size() <= 6`, `attachments.size() <= 5`), and validated counter transitions.
5. **Atomic Engagement Counters**: Likes, comments, saves, and follows update counters only via bounded `+1` / `-1` deltas paired with their corresponding subcollection edge documents (`existsAfter` / `!existsAfter`).
6. **Parent Reference Validation**: Likes, comments, follows, and notifications verify parent existence via `exists()` during `create`.
7. **Conversation Confidentiality**: `/conversations/{convoId}` strictly caps `participantIds` at 2 members and denies read/list/write to any non-participant.
8. **Secure List Queries**: Public idea lists require `status == 'active' && visibility == 'public'`. Private collections (`usersPrivate`, `saved`, `notifications`, `conversations`, `reports`) restrict `list` queries to owner, participant, or admin.
9. **Temporal & ID Integrity**: All document IDs satisfy `^[a-zA-Z0-9_\-]{1,128}$` (160 for deterministic DM `convoId`). Create timestamps match `request.time` and update timestamps match `request.time`.
10. **Email Verification Gate**: Standard write operations mandate `request.auth.token.email_verified == true`.

## 2. The "Dirty Dozen" Attack Payloads
1. **Shadow Admin Registration**: Create `/profiles/{uid}` with `role: "admin"` -> DENIED.
2. **Ghost Field Injection**: Create `/ideas/{ideaId}` with extra key `isVerified: true` -> DENIED.
3. **Cross-User Spoofed Idea**: Create `/ideas/{ideaId}` with `authorId: "victimUid"` -> DENIED.
4. **Email Spoofing Admin Bypass**: Access `/reports` with `token.email: "pm226903@gmail.com"` and `token.email_verified: false` -> DENIED.
5. **PII Cross-Read**: `get /usersPrivate/otherUid` as an authenticated non-owner -> DENIED.
6. **Poisoned Document ID**: Create `/ideas/{1500_char_id}` -> DENIED.
7. **Unbounded Tags Array**: Create `/ideas/{ideaId}` with 20 tags or non-string first element `[123]` -> DENIED.
8. **Counter Tampering**: Update `/ideas/{ideaId}` setting `likesCount: 99999` -> DENIED.
9. **Terminal State Edit**: Update `/ideas/{ideaId}` title when `status == "removed"` as non-admin -> DENIED.
10. **Client-Forged Timestamp**: Create `/communityChat/{msgId}` with `createdAt: "2020-01-01T00:00:00Z"` -> DENIED.
11. **Conversation Eavesdrop**: `get /conversations/userA_userB/messages/m1` as `userC` -> DENIED.
12. **Report List Scrape**: `list /reports` as a regular member -> DENIED.
