# Security Specification — Multi-Channel Social CMS

## 1. Data Invariants
1. **Verified Identity**: All reads and writes require `request.auth != null` and `request.auth.token.email_verified == true`.
2. **PII Isolation**: User email addresses and notification preferences live strictly under `/users/{userId}/private/{docId}` and are readable/writable only by `request.auth.uid == userId` or the verified bootstrap Admin.
3. **RBAC Role Authority**:
   - `content_uploader`: Can create `draft` or `pending_review` posts (`createdBy == request.auth.uid`), edit their own `draft` or `changes_requested` posts, and submit them for review (`pending_review`). Cannot approve, schedule, publish, edit other authors' posts, manage social accounts, or alter workspace settings/roles.
   - `managing_editor`: Can edit any post metadata/captions, approve (`approved`), schedule (`scheduled`), publish (`publishing`/`published`), or request changes (`changes_requested`). Cannot connect/disconnect social accounts or manage team roles/white-label branding.
   - `admin`: Full workspace control, including role management, social account connections, branding, weekly reports, and terminal-state corrections.
4. **No Self-Privilege Escalation**: Users joining a workspace cannot assign themselves `managing_editor` or `admin` (only `content_uploader` unless they are the workspace `ownerId` or bootstrap Admin).
5. **Immutable Audit & Ownership**: `createdAt`, `createdBy`, `workspaceId`, and `workspaceOwnerId` are immutable after creation; `auditLogs` cannot be modified or deleted by non-admins.
6. **Temporal Integrity**: `createdAt` and `updatedAt` are validated against `request.time`.
7. **Terminal State Protection**: Once a post reaches `published`, non-admins cannot mutate its editorial content or revert its status; only `admin` or `managing_editor` (or `admin` override) can update metrics/syncState.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Ghost Field Shadow Update**: Post update payload includes `isAdminOverride: true` -> Rejected by `hasOnly()` + `isValidContentPost()`.
2. **Role Self-Escalation**: Content Uploader updates `/workspaces/meridian-studio/members/{uid}` with `role: 'admin'` -> Rejected by Tiered Identity rule.
3. **Status Shortcutting**: Content Uploader updates own `draft` post directly to `status: 'published'` or `'approved'` -> Rejected by Role State Gate.
4. **Identity Spoofing on Create**: User A submits a post with `createdBy: 'user_b_uid'` -> Rejected by `incoming().createdBy == request.auth.uid`.
5. **Unverified Email Admin Spoof**: Token has `email: 'vipguy.mm@gmail.com'` with `email_verified: false` -> Rejected by `request.auth.token.email_verified == true`.
6. **PII Scraping**: Signed-in User B reads `/users/user_a/private/info` -> Rejected by `isOwner(userId) || isBootstrapAdmin()`.
7. **ID Poisoning**: Document created at `/workspaces/meridian-studio/posts/abc...2000chars` -> Rejected by `isValidId(postId)`.
8. **Type / Size Poisoning**: Post title is a 5,000-character string or `targetPlatforms` is `[123]` -> Rejected by `isValidContentPost()`.
9. **Timestamp Forgery**: Post created with backdated `createdAt` not equal to `request.time` -> Rejected by `incoming().createdAt == request.time`.
10. **Immutable Field Tampering**: Post updated with modified `createdBy` or `workspaceId` -> Rejected by immutability check.
11. **Unbounded Array Exhaustion**: `teamMemberUids` array contains 500 entries -> Rejected by `.size() <= 20`.
12. **Blanket List Scraping**: Non-member queries `/workspaces/other-org/posts` -> Rejected by `allow list` checking `request.auth.uid in resource.data.teamMemberUids`.
