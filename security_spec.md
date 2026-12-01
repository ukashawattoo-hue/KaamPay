# KaamPay Security Specification (Phase 0: Payload-First TDD)

## 1. Data Invariants
1. **Identity Integrity**: Every user-created document (`users`, `jobs`, `quotations`, `cancellations`, `reports`, `notifications`, `chats/messages`) must bind its author/owner field (`uid`, `employerId`, `workerId`, `reporterId`, `senderId`, `cancelledByUid`) strictly to `request.auth.uid`.
2. **PII Isolation**: `email`, `phone`, and exact residential `address` are isolated in `/users/{userId}/private/contact`, readable and writable only by the owner (`request.auth.uid == userId`) or an Admin (`isAdmin()`).
3. **Role & Privilege Escalation Guard**: Only the bootstrapped admin (`thermorod.pk@gmail.com` with `email_verified == true`) or existing `/admins/{uid}` documents hold Admin privileges. Users cannot self-assign `restrictionStatus`, `warningCount`, `ratingAvg`, or `/admins` records.
4. **Job & Quotation Separation**: A quotation cannot exist without an existing parent job in `/jobs/{jobId}`, and its `employerId` must match the parent job's `employerId`.
5. **Direct Hiring & Assignment Independence**: Only the job's `employerId` can create an `/assignments/{assignmentId}` or `/chats/{chatId}`, and only referencing a real job and quotation.
6. **Employer-Only Rating After Confirmed Completion**: A `/ratings/{ratingId}` document can only be created by the assignment's `employerId`, and only when `/assignments/{assignmentId}.status == 'Completed'`.
7. **Terminal State Locking**: Once a job reaches `Completed`, `Cancelled`, or `Closed`, or an assignment reaches `Completed` or `Cancelled`, non-admin updates are blocked (except `rated: true` on `Completed` assignment by employer).
8. **Temporal Integrity & Path Variable Hardening**: Every document ID matches `^[a-zA-Z0-9_-]+$` (`<= 128` chars), and every string/array field enforces strict `.size()` boundaries. `createdAt` and `updatedAt` are validated against `request.time`.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Ghost Field Shadow Update on User Profile**: `{ "uid": "u1", "restrictionStatus": "Active", "isAdmin": true }` -> **REJECTED** (`keys().hasOnly(...)` / `affectedKeys().hasOnly(...)`).
2. **Employer Identity Spoofing on Job Create**: `{ "employerId": "victimUid", "title": "Fix pipe" }` by attacker -> **REJECTED** (`incoming().employerId == request.auth.uid`).
3. **Unverified Email Admin Spoof**: Token with `email: "thermorod.pk@gmail.com"` and `email_verified: false` -> **REJECTED** (`email_verified == true` mandated).
4. **PII Cross-User Read**: Signed-in User B reading `/users/userA/private/contact` -> **REJECTED** (`isOwner(userId) || isAdmin()`).
5. **Worker Self-Accepting Own Quotation**: Worker updating quotation `status` to `'Accepted'` -> **REJECTED** (only `employerId` can set `'Accepted'`).
6. **Worker Rating Self or Rating Uncompleted Work**: Worker creating `/ratings/r1` or employer rating while assignment is `'In Progress'` -> **REJECTED** (`get(assignment).data.status == 'Completed' && employerId == request.auth.uid`).
7. **Unauthorized Chat Injection**: Non-participant User C posting to `/chats/c1/messages/m1` -> **REJECTED** (Master Gate checks `employerId`/`workerId` on `/chats/c1`).
8. **Resource Poisoning via Oversized ID or Text**: Document ID with 500 chars or job description with 100KB string -> **REJECTED** (`isValidId()` and `size() <= 2000`).
9. **Blanket Query Scraping on Quotations/Notifications**: Listing `/notifications` without `where('recipientId', '==', uid)` -> **REJECTED** (`allow list` requires `resource.data.recipientId == request.auth.uid || isAdmin()`).
10. **Non-Admin Category or Announcement Mutation**: Regular user writing to `/categories/plumbing` or `/announcements/a1` -> **REJECTED** (`isAdmin()` required).
11. **Cancellation Without Reason**: Creating `/cancellations/c1` with empty `reason: ""` -> **REJECTED** (`reason.size() >= 3`).
12. **Terminal Assignment Tampering**: Worker reverting `'Completed'` assignment back to `'In Progress'` -> **REJECTED** (terminal state lock).
