import { ContentPost, MemberRole, PostStatus } from '../types/cms';

export function getRoleLabel(role: MemberRole): string {
  switch (role) {
    case 'admin':
      return 'Admin';
    case 'managing_editor':
      return 'Managing Editor';
    case 'content_uploader':
      return 'Content Uploader';
  }
}

export function canCreatePost(role: MemberRole): boolean {
  return role === 'admin' || role === 'managing_editor' || role === 'content_uploader';
}

export function canEditPost(
  role: MemberRole,
  post: ContentPost,
  currentUid: string
): boolean {
  if (role === 'admin') return true;
  if (role === 'managing_editor') {
    return post.status !== 'published';
  }
  return (
    post.createdBy === currentUid &&
    (post.status === 'draft' || post.status === 'changes_requested')
  );
}

export function canSubmitForReview(
  role: MemberRole,
  post: ContentPost,
  currentUid: string
): boolean {
  if (post.status !== 'draft' && post.status !== 'changes_requested') return false;
  if (role === 'admin' || role === 'managing_editor') return true;
  return post.createdBy === currentUid;
}

export function canReviewOrSchedule(role: MemberRole): boolean {
  return role === 'admin' || role === 'managing_editor';
}

export function canManageChannelsOrBranding(role: MemberRole): boolean {
  return role === 'admin';
}

export function canManageTeamRoles(role: MemberRole): boolean {
  return role === 'admin';
}

export function canDragPostToStatus(
  role: MemberRole,
  post: ContentPost,
  targetStatus: PostStatus,
  currentUid: string
): boolean {
  if (role === 'admin') return true;
  if (role === 'managing_editor') {
    if (post.status === 'published') return false;
    return ['draft', 'pending_review', 'changes_requested', 'approved', 'scheduled', 'published'].includes(
      targetStatus
    );
  }
  // Content uploader can only move own draft/changes_requested to draft or pending_review
  return (
    post.createdBy === currentUid &&
    (post.status === 'draft' || post.status === 'changes_requested') &&
    (targetStatus === 'draft' || targetStatus === 'pending_review')
  );
}

export function getStatusLabel(status: PostStatus): string {
  switch (status) {
    case 'draft':
      return 'Draft';
    case 'pending_review':
      return 'Needs Review';
    case 'changes_requested':
      return 'Changes Requested';
    case 'approved':
      return 'Approved';
    case 'scheduled':
      return 'Scheduled';
    case 'publishing':
      return 'Publishing';
    case 'published':
      return 'Published';
    case 'failed':
      return 'Failed';
  }
}

export function formatCompactNumber(num: number): string {
  if (num >= 1_000_000) return `${(num / 1_000_000).toFixed(1)}M`;
  if (num >= 1_000) return `${(num / 1_000).toFixed(1)}K`;
  return String(num);
}
