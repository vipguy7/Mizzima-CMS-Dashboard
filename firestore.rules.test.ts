/**
 * Payload-First Security Rules Verification Suite (Dirty Dozen)
 * Intended for @firebase/rules-unit-testing verification against security_spec.md.
 */
export interface SecurityTestCase {
  id: number;
  name: string;
  collectionPath: string;
  operation: 'create' | 'update' | 'get' | 'list' | 'delete';
  actorRole: 'unverified' | 'content_uploader' | 'managing_editor' | 'outsider';
  payload: Record<string, unknown>;
  expectedResult: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_CASES: SecurityTestCase[] = [
  {
    id: 1,
    name: 'Shadow Update with Ghost Field',
    collectionPath: '/workspaces/meridian-studio/posts/post_1',
    operation: 'update',
    actorRole: 'content_uploader',
    payload: { title: 'Updated', isAdminOverride: true },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Member Role Self-Escalation',
    collectionPath: '/workspaces/meridian-studio/members/uid_uploader',
    operation: 'update',
    actorRole: 'content_uploader',
    payload: { role: 'admin' },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Uploader Status Shortcutting to Published',
    collectionPath: '/workspaces/meridian-studio/posts/post_1',
    operation: 'update',
    actorRole: 'content_uploader',
    payload: { status: 'published' },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Author Identity Spoofing on Create',
    collectionPath: '/workspaces/meridian-studio/posts/post_2',
    operation: 'create',
    actorRole: 'content_uploader',
    payload: { createdBy: 'victim_uid', title: 'Spoofed Post' },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Unverified Email Admin Spoof',
    collectionPath: '/workspaces/meridian-studio/socialAccounts/acc_1',
    operation: 'create',
    actorRole: 'unverified',
    payload: { platform: 'youtube', accountName: 'Spoof Channel' },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Cross-User PII Scraping',
    collectionPath: '/users/victim_uid/private/info',
    operation: 'get',
    actorRole: 'managing_editor',
    payload: {},
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Document ID Poisoning (>128 chars)',
    collectionPath: `/workspaces/meridian-studio/posts/${'a'.repeat(180)}`,
    operation: 'create',
    actorRole: 'content_uploader',
    payload: { title: 'Long ID Attack' },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Type and Size Poisoning on Title',
    collectionPath: '/workspaces/meridian-studio/posts/post_3',
    operation: 'create',
    actorRole: 'content_uploader',
    payload: { title: 'X'.repeat(500), targetPlatforms: [123] },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Server Timestamp Forgery',
    collectionPath: '/workspaces/meridian-studio/posts/post_4',
    operation: 'create',
    actorRole: 'content_uploader',
    payload: { createdAt: '2020-01-01T00:00:00Z' },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Immutable Ownership Tampering',
    collectionPath: '/workspaces/meridian-studio/posts/post_1',
    operation: 'update',
    actorRole: 'managing_editor',
    payload: { createdBy: 'different_uid' },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Unbounded Array Resource Exhaustion',
    collectionPath: '/workspaces/meridian-studio/posts/post_5',
    operation: 'create',
    actorRole: 'content_uploader',
    payload: { teamMemberUids: Array.from({ length: 50 }, (_, i) => `u_${i}`) },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Unauthorized Workspace List Scraping',
    collectionPath: '/workspaces/other-org/posts',
    operation: 'list',
    actorRole: 'outsider',
    payload: {},
    expectedResult: 'PERMISSION_DENIED',
  },
];
