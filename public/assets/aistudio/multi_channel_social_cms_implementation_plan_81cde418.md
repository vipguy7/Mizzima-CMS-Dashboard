# Full-Stack Multi-Channel Content Management & Publishing Dashboard
## Phase-by-Phase Implementation Plan (Scalable & White-Label)

---

## 1. System Architecture & Tech Stack

### Core Stack
* **Frontend:** Next.js (App Router), TypeScript, Tailwind CSS
* **Backend & Database:** Supabase (PostgreSQL with Row-Level Security, Supabase Auth)
* **Media Staging Storage:** Cloudflare R2 or AWS S3 (S3-compatible object storage with presigned multipart uploads)
* **Queue & Background Workers:** Node.js worker service running BullMQ + Redis (hosted on Railway, Render, or Fly.io)
* **External Platform APIs:**
  * **Meta Graph API** (`v26.0` / `v27.0`) for Facebook Pages & Reels
  * **YouTube Data API v3** for YouTube Channels

### Role-Based Access Control (RBAC) Matrix
| Capability | Content Uploader | Managing Editor | Admin |
| :--- | :---: | :---: | :---: |
| Create drafts & upload media | Yes | Yes | Yes |
| Edit own `draft` / `changes_requested` posts | Yes | Yes | Yes |
| Submit post for review | Yes | Yes | Yes |
| Review queue & request changes | No | Yes | Yes |
| Edit any post metadata/captions | No | Yes | Yes |
| Approve, schedule, or publish live | No | Yes | Yes |
| Connect/disconnect FB Pages & YT Channels | No | No | Yes |
| Manage team roles & white-label branding | No | No | Yes |

---

## 2. Phase-by-Phase Roadmap

### Phase 1: Foundation, Multi-Tenancy & White-Label Setup (Weeks 1–2)
**Goal:** Establish secure multi-tenant database isolation, role-based permissions, and dynamic white-label branding.

#### Deliverables & Tasks
1. **PostgreSQL Database Schema:**
   * `organizations`: `id`, `name`, `slug`, `custom_domain`, `logo_url`, `primary_color`, `secondary_color`, `created_at`
   * `organization_members`: `id`, `org_id`, `user_id`, `role` (`admin` | `managing_editor` | `content_uploader`), `created_at`
   * `social_accounts`: `id`, `org_id`, `platform` (`facebook` | `youtube`), `platform_account_id`, `account_name`, `avatar_url`, `encrypted_access_token`, `encrypted_refresh_token`, `token_expires_at`, `status` (`active` | `expired` | `revoked`)
   * `posts`: `id`, `org_id`, `created_by`, `reviewed_by`, `title`, `description`, `media_key`, `media_type` (`video` | `image` | `text`), `thumbnail_key`, `status` (`draft` | `pending_review` | `changes_requested` | `approved` | `scheduled` | `publishing` | `published` | `failed`), `editor_notes`, `scheduled_for`, `created_at`, `updated_at`
   * `post_targets`: `id`, `post_id`, `social_account_id`, `custom_title`, `custom_caption`, `platform_post_id`, `platform_post_url`, `publish_status`, `error_message`, `published_at`
2. **Row-Level Security (RLS) & API Authorization:**
   * Enable PostgreSQL RLS on all tables scoped by `org_id`.
   * Implement server-side role guards enforcing that `content_uploader` users cannot mutate `status` to `approved`, `scheduled`, or `published`.
3. **White-Label Routing & Theming Engine:**
   * Configure Next.js Middleware to resolve tenant branding via subdomain (`{slug}.yourplatform.com`) or custom CNAME (`Host` header lookup).
   * Inject tenant logo, favicon, application title, and CSS custom properties (`--brand-primary`, `--brand-secondary`) at layout render time.

---

### Phase 2: OAuth 2.0 Channel Connections & Token Vault (Weeks 3–4)
**Goal:** Allow Admins to connect multiple Facebook Pages and YouTube Channels securely without sharing native credentials.

#### Deliverables & Tasks
1. **Token Encryption Service:**
   * Implement AES-256-GCM encryption/decryption utilities using a server-side master key before reading or writing `social_accounts` tokens.
2. **Facebook Page OAuth Flow:**
   * Build `/api/oauth/facebook/connect` and `/callback` endpoints requesting `pages_manage_posts`, `pages_read_engagement`, `pages_show_list`, and `publish_video`.
   * Exchange the short-lived user access token for a 60-day user token, query `GET /me/accounts`, display a multi-select modal for the Admin, and store permanent Page Access Tokens for selected Pages.
3. **YouTube Channel OAuth Flow:**
   * Build `/api/oauth/youtube/connect` and `/callback` endpoints with `access_type=offline` and `prompt=consent` requesting `youtube.upload` and `youtube.readonly`.
   * Query `channels.list?part=snippet&mine=true` and store the encrypted `refresh_token` alongside channel metadata.
4. **Platform Compliance & App Review Submissions:**
   * **Meta App Review:** Record screencast demonstrating internal staging and editorial approval workflow; submit for `pages_manage_posts` and `publish_video`.
   * **Google OAuth & YouTube Audit:** Submit OAuth consent screen for verification and complete the YouTube API Services Compliance Audit so API uploads can publish publicly.

---

### Phase 3: Media Staging & Editorial Approval Workflow (Weeks 5–6)
**Goal:** Build the Content Uploader submission experience and the Managing Editor review workspace.

#### Deliverables & Tasks
1. **Direct-to-Cloud Multipart Uploader:**
   * Create presigned URL endpoints (`/api/storage/presign`) for Cloudflare R2 / AWS S3 so large HD/4K video files upload directly from the browser in chunks without exhausting web server RAM.
   * Build upload progress indicators, video duration/resolution validation, and custom thumbnail uploaders.
2. **Multi-Target Composer:**
   * Allow uploaders to select multiple target Facebook Pages and YouTube Channels in a single submission.
   * Support global defaults (Title, Description, Tags) with optional per-channel caption/title overrides.
3. **Managing Editor Review Queue:**
   * Build tabbed dashboard views: `Needs Review`, `Changes Requested`, `Scheduled`, `Published`, and `Failed`.
   * Embed an inline HTML5 video player, thumbnail preview, target account badges, and revision history.
   * Implement **Approve & Publish Now**, **Approve & Schedule**, and **Request Changes** (with required feedback note) actions.
4. **Team Notifications:**
   * Send in-app and email/webhook notifications when a post is submitted for review or returned for changes.

---

### Phase 4: Publishing Engine, Scheduler & Workers (Weeks 7–8)
**Goal:** Execute reliable, fault-tolerant background publishing across all selected Facebook Pages and YouTube Channels.

#### Deliverables & Tasks
1. **Unified Internal Cron Scheduler:**
   * Store all `scheduled_for` timestamps in UTC in PostgreSQL.
   * Run a lightweight scheduler every 60 seconds that queries `posts` where `status = 'scheduled' AND scheduled_for <= NOW()`, transitions them to `publishing`, and enqueues jobs into BullMQ.
2. **YouTube Publishing Worker:**
   * Refresh the OAuth access token using the stored `refresh_token`.
   * Stream video bytes from R2/S3 into YouTube's resumable upload session (`videos.insert`), set `privacyStatus` (`public` / `unlisted`), and attach custom thumbnails (`thumbnails.set`).
   * Handle YouTube API quota limits (`10,000` general units/day default; `100` uploads/day default per project) and surface clear error states if quota is exceeded.
3. **Facebook Page Publishing Worker:**
   * Route text/link/photo posts to `/{page-id}/feed` or `/{page-id}/photos`.
   * Stream native videos and Reels using Meta's Resumable Upload API (`rupload.facebook.com`) with the Page Access Token.
   * Handle Meta error codes gracefully (e.g., flag `social_accounts.status = 'expired'` on error `190` and notify Admin; apply exponential backoff on rate-limit errors `4`, `17`, `32`).
4. **Partial Failure Isolation:**
   * Process each `post_target` independently so if 1 of 4 channels fails, the remaining 3 still publish cleanly and the editor can retry only the failed target.

---

### Phase 5: Analytics, Storage Lifecycle & Production Hardening (Weeks 9–10)
**Goal:** Provide post-publish verification, optimize cloud storage costs, and harden security for production launch.

#### Deliverables & Tasks
1. **Post-Publish Verification & Basic Insights:**
   * Store live post URLs (`platform_post_url`) upon successful publish.
   * Run a periodic background sync fetching basic engagement metrics (`videos.list?part=statistics` for YouTube; `pages_read_engagement` fields for Facebook) to display views, likes, and comments in the dashboard.
2. **Automated Media Cleanup Policy:**
   * Configure an object storage lifecycle rule (or worker cleanup job) to purge staged video files from R2/S3 7 days after all associated `post_targets` reach `published` status.
3. **Audit Logs & Operational Alerts:**
   * Record immutable audit entries (`user_id`, `action`, `post_id`, `timestamp`) for every status transition.
   * Configure Slack/Discord/Email webhook alerts for Admins when a channel token expires or a scheduled job exhausts all retries.
4. **Production Deployment Checklist:**
   * Enable database automated daily backups and point-in-time recovery.
   * Configure rate limiting on public/auth endpoints and verify SSL provisioning for white-label custom domains.