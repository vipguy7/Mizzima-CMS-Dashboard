export type MemberRole = 'admin' | 'managing_editor' | 'content_uploader';

export type SocialPlatform = 'facebook' | 'youtube' | 'instagram' | 'linkedin';

export type PostStatus =
  | 'draft'
  | 'pending_review'
  | 'changes_requested'
  | 'approved'
  | 'scheduled'
  | 'publishing'
  | 'published'
  | 'failed';

export type MediaType = 'video' | 'image' | 'text';

export type SyncState = 'synced' | 'pending_sync' | 'partial_error';

export interface Workspace {
  id: string;
  name: string;
  slug: string;
  customDomain?: string;
  primaryColor: string;
  ownerId: string;
  weeklyReportDay:
    | 'Monday'
    | 'Tuesday'
    | 'Wednesday'
    | 'Thursday'
    | 'Friday'
    | 'Saturday'
    | 'Sunday';
  weeklyReportEmail?: string;
  autoCleanupDays: number;
  teamMemberUids: string[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface WorkspaceMember {
  uid: string;
  workspaceId: string;
  workspaceOwnerId: string;
  displayName: string;
  role: MemberRole;
  avatarUrl?: string;
  title?: string;
  postsSubmitted: number;
  postsApproved: number;
  avgTurnaroundHours: number;
  teamMemberUids: string[];
  joinedAt?: unknown;
  updatedAt?: unknown;
}

export interface SocialAccount {
  id: string;
  workspaceId: string;
  workspaceOwnerId: string;
  platform: SocialPlatform;
  accountName: string;
  handle: string;
  avatarUrl?: string;
  status: 'active' | 'expiring' | 'expired';
  followersCount: number;
  tokenExpiresAt: string;
  connectedBy: string;
  teamMemberUids: string[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ContentPost {
  id: string;
  workspaceId: string;
  workspaceOwnerId: string;
  createdBy: string;
  authorName: string;
  reviewedBy?: string;
  title: string;
  description: string;
  mediaUrl?: string;
  mediaType: MediaType;
  mediaDurationSec?: number;
  mediaResolution?: string;
  status: PostStatus;
  editorNotes?: string;
  targetPlatforms: SocialPlatform[];
  targetAccountIds: string[];
  customYoutubeTitle?: string;
  customFacebookCaption?: string;
  customInstagramCaption?: string;
  customLinkedinCaption?: string;
  scheduledFor?: string;
  publishedAt?: string;
  metricsViews: number;
  metricsLikes: number;
  metricsComments: number;
  metricsShares: number;
  syncState: SyncState;
  teamMemberUids: string[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface TeamNotification {
  id: string;
  workspaceId: string;
  workspaceOwnerId: string;
  actorUid: string;
  actorName: string;
  targetRole: 'all' | MemberRole;
  postId?: string;
  type:
    | 'review_submitted'
    | 'changes_requested'
    | 'approved'
    | 'scheduled'
    | 'published'
    | 'sync_alert';
  message: string;
  readByUids: string[];
  teamMemberUids: string[];
  createdAt?: unknown;
}

export interface AuditLog {
  id: string;
  workspaceId: string;
  workspaceOwnerId: string;
  actorUid: string;
  actorName: string;
  actorRole: string;
  action: string;
  postId?: string;
  postTitle?: string;
  details?: string;
  teamMemberUids: string[];
  createdAt?: unknown;
}

export interface AnalyticsSnapshot {
  id: string;
  workspaceId: string;
  workspaceOwnerId: string;
  date: string;
  facebookViews: number;
  youtubeViews: number;
  instagramViews: number;
  linkedinViews: number;
  engagementRate: number;
  postsPublished: number;
  onTimeRate: number;
  teamMemberUids: string[];
  createdAt?: unknown;
}

export interface WeeklyReport {
  id: string;
  workspaceId: string;
  workspaceOwnerId: string;
  weekLabel: string;
  totalReach: number;
  avgEngagementRate: number;
  postsPublished: number;
  onTimePercent: number;
  avgApprovalHours: number;
  topPlatform: string;
  summaryNotes?: string;
  generatedBy: string;
  teamMemberUids: string[];
  createdAt?: unknown;
}

export interface ActivePresenceUser {
  uid: string;
  displayName: string;
  role: MemberRole;
  connectedAt: string;
}

export interface LivePushToast {
  id: string;
  title: string;
  message: string;
  type: string;
  timestamp: string;
}

export type DashboardTab =
  | 'overview'
  | 'planner'
  | 'review'
  | 'analytics'
  | 'team'
  | 'settings';
