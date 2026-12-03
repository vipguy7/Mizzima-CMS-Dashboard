import { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import {
  AnalyticsSnapshot,
  AuditLog,
  ContentPost,
  MemberRole,
  PostStatus,
  SocialAccount,
  SocialPlatform,
  TeamNotification,
  WeeklyReport,
  Workspace,
  WorkspaceMember,
} from '../types/cms';

const BOOTSTRAP_ADMIN_EMAIL = 'vipguy.mm@gmail.com';

function sanitizeId(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48) || 'user';
}

function makeClientId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

function formatDateOffset(offsetDays: number): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + offsetDays);
  return d.toISOString().slice(0, 10);
}

function formatIsoOffset(offsetDays: number, hourUtc = 15): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + offsetDays);
  d.setUTCHours(hourUtc, 0, 0, 0);
  return d.toISOString();
}

export function resolveWorkspaceIdForUser(user: User): string {
  if (user.email === BOOTSTRAP_ADMIN_EMAIL) {
    return 'meridian-studio';
  }
  return `ws_${sanitizeId(user.uid).slice(0, 16)}`;
}

export async function ensureUserProfile(user: User): Promise<void> {
  const userRef = doc(db, 'users', user.uid);
  const privateRef = doc(db, 'users', user.uid, 'private', 'info');

  try {
    const snap = await getDoc(userRef);
    const displayName = (user.displayName || user.email?.split('@')[0] || 'Studio User').slice(0, 80);
    if (!snap.exists()) {
      await setDoc(userRef, {
        uid: user.uid,
        displayName,
        avatarUrl: user.photoURL || '/src/assets/images/avatar_managing_editor_1796314991295.jpg',
        title: user.email === BOOTSTRAP_ADMIN_EMAIL ? 'Head of Content Operations' : 'Studio Lead',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(userRef, {
        displayName,
        updatedAt: serverTimestamp(),
      });
    }

    const privSnap = await getDoc(privateRef);
    if (!privSnap.exists()) {
      await setDoc(privateRef, {
        uid: user.uid,
        email: user.email || 'member@cadence.studio',
        pushEnabled: true,
        weeklyDigestEnabled: true,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}`);
  }
}

export async function ensureUserWorkspace(user: User): Promise<string> {
  await ensureUserProfile(user);
  const workspaceId = resolveWorkspaceIdForUser(user);
  const wsRef = doc(db, 'workspaces', workspaceId);

  try {
    const wsSnap = await getDoc(wsRef);
    if (wsSnap.exists()) {
      const wsData = wsSnap.data() as Workspace;
      const memberRef = doc(db, 'workspaces', workspaceId, 'members', user.uid);
      const memberSnap = await getDoc(memberRef);
      if (!memberSnap.exists()) {
        await setDoc(memberRef, {
          uid: user.uid,
          workspaceId,
          workspaceOwnerId: wsData.ownerId,
          displayName: (user.displayName || user.email?.split('@')[0] || 'Admin').slice(0, 80),
          role: user.email === BOOTSTRAP_ADMIN_EMAIL || wsData.ownerId === user.uid ? 'admin' : 'content_uploader',
          avatarUrl: user.photoURL || '/src/assets/images/avatar_managing_editor_1796314991295.jpg',
          title: 'Workspace Owner',
          postsSubmitted: 4,
          postsApproved: 11,
          avgTurnaroundHours: 2.1,
          teamMemberUids: wsData.teamMemberUids,
          joinedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      return workspaceId;
    }

    // Create workspace doc first so subcollection rules can verify workspaceExists() & ownerId
    const displayName = (user.displayName || user.email?.split('@')[0] || 'Studio Admin').slice(0, 80);
    const teamUids = [user.uid];

    await setDoc(wsRef, {
      id: workspaceId,
      name: 'Meridian Media Lab',
      slug: 'meridian-media-lab',
      customDomain: 'studio.meridianmedia.io',
      primaryColor: '#2563eb',
      ownerId: user.uid,
      weeklyReportDay: 'Monday',
      weeklyReportEmail: user.email || 'ops@meridianmedia.io',
      autoCleanupDays: 7,
      teamMemberUids: teamUids,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const batch = writeBatch(db);

    // Seed current user as Admin + 2 editorial team members
    batch.set(doc(db, 'workspaces', workspaceId, 'members', user.uid), {
      uid: user.uid,
      workspaceId,
      workspaceOwnerId: user.uid,
      displayName,
      role: 'admin',
      avatarUrl: user.photoURL || '/src/assets/images/avatar_managing_editor_1796314991295.jpg',
      title: 'Workspace Admin',
      postsSubmitted: 6,
      postsApproved: 18,
      avgTurnaroundHours: 1.8,
      teamMemberUids: teamUids,
      joinedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'workspaces', workspaceId, 'members', 'member_elena_vance'), {
      uid: 'member_elena_vance',
      workspaceId,
      workspaceOwnerId: user.uid,
      displayName: 'Elena Vance',
      role: 'managing_editor',
      avatarUrl: '/src/assets/images/avatar_managing_editor_1796314991295.jpg',
      title: 'Managing Editor',
      postsSubmitted: 9,
      postsApproved: 24,
      avgTurnaroundHours: 2.4,
      teamMemberUids: teamUids,
      joinedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'workspaces', workspaceId, 'members', 'member_marcus_chen'), {
      uid: 'member_marcus_chen',
      workspaceId,
      workspaceOwnerId: user.uid,
      displayName: 'Marcus Chen',
      role: 'content_uploader',
      avatarUrl: '/src/assets/images/avatar_content_creator_1796314992296.jpg',
      title: 'Senior Video Producer',
      postsSubmitted: 15,
      postsApproved: 0,
      avgTurnaroundHours: 3.1,
      teamMemberUids: teamUids,
      joinedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    // Seed connected social accounts
    const accounts: Omit<SocialAccount, 'createdAt' | 'updatedAt'>[] = [
      {
        id: 'acc_yt_main',
        workspaceId,
        workspaceOwnerId: user.uid,
        platform: 'youtube',
        accountName: 'Meridian Flagship',
        handle: '@MeridianFlagship',
        status: 'active',
        followersCount: 284500,
        tokenExpiresAt: formatDateOffset(54),
        connectedBy: user.uid,
        teamMemberUids: teamUids,
      },
      {
        id: 'acc_fb_page',
        workspaceId,
        workspaceOwnerId: user.uid,
        platform: 'facebook',
        accountName: 'Meridian Studio Page',
        handle: 'fb.com/meridianstudio',
        status: 'active',
        followersCount: 162300,
        tokenExpiresAt: formatDateOffset(42),
        connectedBy: user.uid,
        teamMemberUids: teamUids,
      },
      {
        id: 'acc_ig_reels',
        workspaceId,
        workspaceOwnerId: user.uid,
        platform: 'instagram',
        accountName: 'Meridian Visuals',
        handle: '@meridian.visuals',
        status: 'active',
        followersCount: 198400,
        tokenExpiresAt: formatDateOffset(29),
        connectedBy: user.uid,
        teamMemberUids: teamUids,
      },
      {
        id: 'acc_li_exec',
        workspaceId,
        workspaceOwnerId: user.uid,
        platform: 'linkedin',
        accountName: 'Meridian Broadcast Corp',
        handle: 'linkedin.com/company/meridian',
        status: 'expiring',
        followersCount: 64200,
        tokenExpiresAt: formatDateOffset(4),
        connectedBy: user.uid,
        teamMemberUids: teamUids,
      },
    ];

    for (const acc of accounts) {
      batch.set(doc(db, 'workspaces', workspaceId, 'socialAccounts', acc.id), {
        ...acc,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    // Seed realistic multi-channel posts across editorial lifecycle and calendar dates
    const seedPosts: Omit<ContentPost, 'createdAt' | 'updatedAt'>[] = [
      {
        id: 'post_noir_launch',
        workspaceId,
        workspaceOwnerId: user.uid,
        createdBy: user.uid,
        authorName: displayName,
        reviewedBy: 'Elena Vance',
        title: 'Noir Studio Wireless ANC Launch Film',
        description:
          'Flagship 4K hardware launch breakdown covering acoustic chambers, spatial calibration, and 40-hour battery testing.',
        mediaUrl: '/src/assets/images/campaign_product_launch_1796314990657.jpg',
        mediaType: 'video',
        mediaDurationSec: 218,
        mediaResolution: '3840x2160',
        status: 'scheduled',
        editorNotes: 'Approved for global synchronized release across YouTube and Facebook Reels.',
        targetPlatforms: ['youtube', 'facebook', 'instagram'],
        targetAccountIds: ['acc_yt_main', 'acc_fb_page', 'acc_ig_reels'],
        customYoutubeTitle: 'Noir Studio ANC Review: Engineered for Reference Mixing',
        customFacebookCaption: 'Meet Noir Studio ANC. Engineered on brushed slate, tuned for studio clarity.',
        customInstagramCaption: 'Precision acoustics meet matte slate craftsmanship. Dropping tomorrow.',
        scheduledFor: formatIsoOffset(1, 16),
        publishedAt: '',
        metricsViews: 0,
        metricsLikes: 0,
        metricsComments: 0,
        metricsShares: 0,
        syncState: 'synced',
        teamMemberUids: teamUids,
      },
      {
        id: 'post_cinema_bts',
        workspaceId,
        workspaceOwnerId: user.uid,
        createdBy: user.uid,
        authorName: 'Marcus Chen',
        title: 'Inside Our 2027 Cinema Rig & Color Pipeline',
        description:
          'Documentary tour through our dual-camera desk setup, LUT calibration workflow, and real-time audio mastering chain.',
        mediaUrl: '/src/assets/images/campaign_creator_studio_1796314991749.jpg',
        mediaType: 'video',
        mediaDurationSec: 342,
        mediaResolution: '3840x2160',
        status: 'pending_review',
        editorNotes: '',
        targetPlatforms: ['youtube', 'linkedin'],
        targetAccountIds: ['acc_yt_main', 'acc_li_exec'],
        customYoutubeTitle: 'How We Built a Zero-Latency 4K Editorial Studio',
        customLinkedinCaption: 'Behind our multi-channel production desk and editorial governance pipeline.',
        scheduledFor: formatIsoOffset(2, 14),
        publishedAt: '',
        metricsViews: 0,
        metricsLikes: 0,
        metricsComments: 0,
        metricsShares: 0,
        syncState: 'pending_sync',
        teamMemberUids: teamUids,
      },
      {
        id: 'post_terraform_pack',
        workspaceId,
        workspaceOwnerId: user.uid,
        createdBy: user.uid,
        authorName: 'Marcus Chen',
        reviewedBy: 'Elena Vance',
        title: 'TerraForm Batch 042 Ceramic Packaging Reveal',
        description:
          'Overhead tactile look at 100% post-consumer recycled cartons and stoneware vessels.',
        mediaUrl: '/src/assets/images/campaign_sustainable_pack_1796314991183.jpg',
        mediaType: 'image',
        mediaDurationSec: 0,
        mediaResolution: '2560x1440',
        status: 'changes_requested',
        editorNotes: 'Please add alt-text compliance note and shorten Facebook hook to under 140 chars.',
        targetPlatforms: ['facebook', 'instagram', 'linkedin'],
        targetAccountIds: ['acc_fb_page', 'acc_ig_reels', 'acc_li_exec'],
        scheduledFor: formatIsoOffset(3, 17),
        publishedAt: '',
        metricsViews: 0,
        metricsLikes: 0,
        metricsComments: 0,
        metricsShares: 0,
        syncState: 'pending_sync',
        teamMemberUids: teamUids,
      },
      {
        id: 'post_q4_benchmark',
        workspaceId,
        workspaceOwnerId: user.uid,
        createdBy: user.uid,
        authorName: displayName,
        reviewedBy: 'Elena Vance',
        title: 'Acoustic Isolation Lab Benchmark Walkthrough',
        description:
          'Deep-dive testing clip comparing open-back reference drivers vs closed-back ANC monitors in studio rooms.',
        mediaUrl: '/src/assets/images/campaign_product_launch_1796314990657.jpg',
        mediaType: 'video',
        mediaDurationSec: 185,
        mediaResolution: '1920x1080',
        status: 'published',
        editorNotes: 'Published cleanly to YouTube & Facebook Watch.',
        targetPlatforms: ['youtube', 'facebook'],
        targetAccountIds: ['acc_yt_main', 'acc_fb_page'],
        scheduledFor: formatIsoOffset(-2, 15),
        publishedAt: formatIsoOffset(-2, 15),
        metricsViews: 48200,
        metricsLikes: 3910,
        metricsComments: 412,
        metricsShares: 685,
        syncState: 'synced',
        teamMemberUids: teamUids,
      },
      {
        id: 'post_editorial_sla',
        workspaceId,
        workspaceOwnerId: user.uid,
        createdBy: user.uid,
        authorName: displayName,
        reviewedBy: 'Elena Vance',
        title: 'Scaling Multi-Region Reels Without Brand Drift',
        description:
          'Executive breakdown on white-label approval queues and centralized asset staging.',
        mediaUrl: '/src/assets/images/campaign_creator_studio_1796314991749.jpg',
        mediaType: 'image',
        mediaDurationSec: 0,
        mediaResolution: '1920x1080',
        status: 'published',
        editorNotes: 'Strong LinkedIn B2B engagement.',
        targetPlatforms: ['linkedin', 'facebook'],
        targetAccountIds: ['acc_li_exec', 'acc_fb_page'],
        scheduledFor: formatIsoOffset(-4, 13),
        publishedAt: formatIsoOffset(-4, 13),
        metricsViews: 31840,
        metricsLikes: 2490,
        metricsComments: 184,
        metricsShares: 520,
        syncState: 'synced',
        teamMemberUids: teamUids,
      },
      {
        id: 'post_material_story',
        workspaceId,
        workspaceOwnerId: user.uid,
        createdBy: user.uid,
        authorName: 'Elena Vance',
        reviewedBy: displayName,
        title: 'Origin Notes: Raw Mineral Glaze Process',
        description:
          'Short vertical reel highlighting tactile ceramic manufacturing and low-waste shipping inserts.',
        mediaUrl: '/src/assets/images/campaign_sustainable_pack_1796314991183.jpg',
        mediaType: 'video',
        mediaDurationSec: 58,
        mediaResolution: '1080x1920',
        status: 'approved',
        editorNotes: 'Ready to drag onto an open calendar slot this week.',
        targetPlatforms: ['instagram', 'facebook'],
        targetAccountIds: ['acc_ig_reels', 'acc_fb_page'],
        scheduledFor: '',
        publishedAt: '',
        metricsViews: 0,
        metricsLikes: 0,
        metricsComments: 0,
        metricsShares: 0,
        syncState: 'synced',
        teamMemberUids: teamUids,
      },
      {
        id: 'post_weekend_teaser',
        workspaceId,
        workspaceOwnerId: user.uid,
        createdBy: user.uid,
        authorName: displayName,
        title: 'Studio Acoustics Teaser Cut (Draft)',
        description:
          'Early draft teaser for upcoming live Q&A session across YouTube Community and Facebook.',
        mediaUrl: '/src/assets/images/campaign_product_launch_1796314990657.jpg',
        mediaType: 'text',
        mediaDurationSec: 0,
        mediaResolution: 'Text',
        status: 'draft',
        editorNotes: '',
        targetPlatforms: ['facebook', 'youtube'],
        targetAccountIds: ['acc_fb_page', 'acc_yt_main'],
        scheduledFor: formatIsoOffset(5, 18),
        publishedAt: '',
        metricsViews: 0,
        metricsLikes: 0,
        metricsComments: 0,
        metricsShares: 0,
        syncState: 'pending_sync',
        teamMemberUids: teamUids,
      },
    ];

    for (const p of seedPosts) {
      batch.set(doc(db, 'workspaces', workspaceId, 'posts', p.id), {
        ...p,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    // Seed 14 days of analytics snapshots
    const baseMetrics = [
      [11200, 18400, 9600, 4100, 5.4, 3, 94],
      [12400, 19800, 10200, 4300, 5.7, 2, 95],
      [11900, 21400, 11800, 4600, 6.1, 4, 96],
      [14800, 24100, 13400, 5200, 6.3, 3, 95],
      [15200, 22900, 12900, 4900, 5.9, 2, 92],
      [13900, 26500, 14700, 5400, 6.5, 4, 97],
      [16400, 29200, 15900, 6100, 6.8, 5, 98],
      [17100, 28100, 16400, 5900, 6.6, 3, 96],
      [18600, 31400, 17800, 6400, 7.1, 4, 97],
      [19400, 33800, 19100, 6800, 7.4, 4, 98],
      [17800, 32200, 18300, 6500, 6.9, 3, 96],
      [21200, 36900, 20400, 7300, 7.6, 5, 99],
      [22600, 39100, 21800, 7800, 7.9, 4, 98],
      [24100, 41800, 23100, 8200, 8.2, 5, 99],
    ];

    baseMetrics.forEach((row, idx) => {
      const offset = idx - 13;
      const dateStr = formatDateOffset(offset);
      batch.set(doc(db, 'workspaces', workspaceId, 'analyticsSnapshots', `snap_${dateStr}`), {
        id: `snap_${dateStr}`,
        workspaceId,
        workspaceOwnerId: user.uid,
        date: dateStr,
        facebookViews: row[0],
        youtubeViews: row[1],
        instagramViews: row[2],
        linkedinViews: row[3],
        engagementRate: row[4],
        postsPublished: row[5],
        onTimeRate: row[6],
        teamMemberUids: teamUids,
        createdAt: serverTimestamp(),
      });
    });

    // Seed initial team notifications
    batch.set(doc(db, 'workspaces', workspaceId, 'notifications', 'notif_seed_1'), {
      id: 'notif_seed_1',
      workspaceId,
      workspaceOwnerId: user.uid,
      actorUid: user.uid,
      actorName: 'Marcus Chen',
      targetRole: 'managing_editor',
      postId: 'post_cinema_bts',
      type: 'review_submitted',
      message: 'Submitted "Inside Our 2027 Cinema Rig & Color Pipeline" for editorial review.',
      readByUids: [],
      teamMemberUids: teamUids,
      createdAt: serverTimestamp(),
    });

    batch.set(doc(db, 'workspaces', workspaceId, 'notifications', 'notif_seed_2'), {
      id: 'notif_seed_2',
      workspaceId,
      workspaceOwnerId: user.uid,
      actorUid: user.uid,
      actorName: 'Elena Vance',
      targetRole: 'all',
      postId: 'post_noir_launch',
      type: 'scheduled',
      message: 'Approved & scheduled "Noir Studio Wireless ANC Launch Film" across 3 channels.',
      readByUids: [],
      teamMemberUids: teamUids,
      createdAt: serverTimestamp(),
    });

    // Seed audit logs
    batch.set(doc(db, 'workspaces', workspaceId, 'auditLogs', 'audit_seed_1'), {
      id: 'audit_seed_1',
      workspaceId,
      workspaceOwnerId: user.uid,
      actorUid: user.uid,
      actorName: 'Elena Vance',
      actorRole: 'managing_editor',
      action: 'post.scheduled',
      postId: 'post_noir_launch',
      postTitle: 'Noir Studio Wireless ANC Launch Film',
      details: 'Locked multi-channel schedule for YouTube, Facebook, and Instagram.',
      teamMemberUids: teamUids,
      createdAt: serverTimestamp(),
    });

    batch.set(doc(db, 'workspaces', workspaceId, 'auditLogs', 'audit_seed_2'), {
      id: 'audit_seed_2',
      workspaceId,
      workspaceOwnerId: user.uid,
      actorUid: user.uid,
      actorName: displayName,
      actorRole: 'admin',
      action: 'post.published',
      postId: 'post_q4_benchmark',
      postTitle: 'Acoustic Isolation Lab Benchmark Walkthrough',
      details: 'Synchronized publish completed with zero target errors.',
      teamMemberUids: teamUids,
      createdAt: serverTimestamp(),
    });

    // Seed automated weekly reports
    batch.set(doc(db, 'workspaces', workspaceId, 'weeklyReports', 'report_wk_current'), {
      id: 'report_wk_current',
      workspaceId,
      workspaceOwnerId: user.uid,
      weekLabel: 'Week of Nov 25 – Dec 01, 2026',
      totalReach: 514200,
      avgEngagementRate: 7.4,
      postsPublished: 26,
      onTimePercent: 97.5,
      avgApprovalHours: 2.3,
      topPlatform: 'YouTube',
      summaryNotes:
        'YouTube long-form hardware breakdowns led total reach (+18% WoW). On-time distribution hit 97.5% across 26 scheduled drops.',
      generatedBy: user.uid,
      teamMemberUids: teamUids,
      createdAt: serverTimestamp(),
    });

    batch.set(doc(db, 'workspaces', workspaceId, 'weeklyReports', 'report_wk_prev'), {
      id: 'report_wk_prev',
      workspaceId,
      workspaceOwnerId: user.uid,
      weekLabel: 'Week of Nov 18 – Nov 24, 2026',
      totalReach: 436800,
      avgEngagementRate: 6.8,
      postsPublished: 22,
      onTimePercent: 95.0,
      avgApprovalHours: 2.9,
      topPlatform: 'YouTube',
      summaryNotes:
        'Consistent multi-channel cadence; LinkedIn executive commentary improved average session click-through by 12%.',
      generatedBy: user.uid,
      teamMemberUids: teamUids,
      createdAt: serverTimestamp(),
    });

    await batch.commit();
    return workspaceId;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `workspaces/${workspaceId}`);
  }
}

async function dispatchRealtimeSync(payload: {
  workspaceId: string;
  postId?: string;
  postTitle?: string;
  eventType: string;
  targetRole: string;
  platforms?: SocialPlatform[];
  message: string;
}): Promise<void> {
  try {
    const token = await auth.currentUser?.getIdToken();
    if (!token) return;
    await fetch('/api/sync/dispatch', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    });
  } catch {
    // Non-blocking sync broadcast fallback
  }
}

export async function createContentPost(
  workspace: Workspace,
  actorUid: string,
  actorName: string,
  actorRole: MemberRole,
  input: {
    title: string;
    description: string;
    mediaUrl: string;
    mediaType: 'video' | 'image' | 'text';
    mediaDurationSec: number;
    mediaResolution: string;
    status: PostStatus;
    targetPlatforms: SocialPlatform[];
    targetAccountIds: string[];
    customYoutubeTitle: string;
    customFacebookCaption: string;
    customInstagramCaption: string;
    customLinkedinCaption: string;
    scheduledFor: string;
  }
): Promise<string> {
  const postId = makeClientId('post');
  const postPath = `workspaces/${workspace.id}/posts/${postId}`;

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'workspaces', workspace.id, 'posts', postId), {
      id: postId,
      workspaceId: workspace.id,
      workspaceOwnerId: workspace.ownerId,
      createdBy: actorUid,
      authorName: actorName.slice(0, 80),
      reviewedBy: input.status === 'scheduled' || input.status === 'approved' ? actorName : '',
      title: input.title.trim().slice(0, 140),
      description: input.description.trim().slice(0, 2000),
      mediaUrl: input.mediaUrl.trim().slice(0, 500),
      mediaType: input.mediaType,
      mediaDurationSec: Number(input.mediaDurationSec) || 0,
      mediaResolution: input.mediaResolution.slice(0, 32),
      status: input.status,
      editorNotes: '',
      targetPlatforms: input.targetPlatforms,
      targetAccountIds: input.targetAccountIds,
      customYoutubeTitle: input.customYoutubeTitle.trim().slice(0, 100),
      customFacebookCaption: input.customFacebookCaption.trim().slice(0, 1000),
      customInstagramCaption: input.customInstagramCaption.trim().slice(0, 1000),
      customLinkedinCaption: input.customLinkedinCaption.trim().slice(0, 1000),
      scheduledFor: input.scheduledFor,
      publishedAt: input.status === 'published' ? new Date().toISOString() : '',
      metricsViews: 0,
      metricsLikes: 0,
      metricsComments: 0,
      metricsShares: 0,
      syncState: input.status === 'scheduled' ? 'synced' : 'pending_sync',
      teamMemberUids: workspace.teamMemberUids,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const auditId = makeClientId('audit');
    batch.set(doc(db, 'workspaces', workspace.id, 'auditLogs', auditId), {
      id: auditId,
      workspaceId: workspace.id,
      workspaceOwnerId: workspace.ownerId,
      actorUid,
      actorName: actorName.slice(0, 80),
      actorRole,
      action: `post.created.${input.status}`,
      postId,
      postTitle: input.title.trim().slice(0, 140),
      details: `Created post targeting ${input.targetPlatforms.join(', ')}.`,
      teamMemberUids: workspace.teamMemberUids,
      createdAt: serverTimestamp(),
    });

    const notifMsg =
      input.status === 'pending_review'
        ? `${actorName} submitted "${input.title.slice(0, 80)}" for editorial review.`
        : `${actorName} created "${input.title.slice(0, 80)}" (${input.status.replace('_', ' ')}).`;

    const notifId = makeClientId('notif');
    batch.set(doc(db, 'workspaces', workspace.id, 'notifications', notifId), {
      id: notifId,
      workspaceId: workspace.id,
      workspaceOwnerId: workspace.ownerId,
      actorUid,
      actorName: actorName.slice(0, 80),
      targetRole: input.status === 'pending_review' ? 'managing_editor' : 'all',
      postId,
      type: input.status === 'pending_review' ? 'review_submitted' : 'scheduled',
      message: notifMsg.slice(0, 280),
      readByUids: [actorUid],
      teamMemberUids: workspace.teamMemberUids,
      createdAt: serverTimestamp(),
    });

    await batch.commit();

    void dispatchRealtimeSync({
      workspaceId: workspace.id,
      postId,
      postTitle: input.title,
      eventType: input.status === 'pending_review' ? 'review_submitted' : 'scheduled',
      targetRole: input.status === 'pending_review' ? 'managing_editor' : 'all',
      platforms: input.targetPlatforms,
      message: notifMsg,
    });

    return postId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, postPath);
  }
}

export async function updateContentPostDetails(
  workspace: Workspace,
  post: ContentPost,
  actorUid: string,
  actorName: string,
  actorRole: MemberRole,
  updates: Partial<{
    title: string;
    description: string;
    mediaUrl: string;
    mediaType: 'video' | 'image' | 'text';
    mediaDurationSec: number;
    mediaResolution: string;
    targetPlatforms: SocialPlatform[];
    targetAccountIds: string[];
    customYoutubeTitle: string;
    customFacebookCaption: string;
    customInstagramCaption: string;
    customLinkedinCaption: string;
    scheduledFor: string;
    status: PostStatus;
  }>
): Promise<void> {
  const path = `workspaces/${workspace.id}/posts/${post.id}`;
  try {
    const payload: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };
    if (updates.title !== undefined) payload.title = updates.title.trim().slice(0, 140);
    if (updates.description !== undefined)
      payload.description = updates.description.trim().slice(0, 2000);
    if (updates.mediaUrl !== undefined) payload.mediaUrl = updates.mediaUrl.trim().slice(0, 500);
    if (updates.mediaType !== undefined) payload.mediaType = updates.mediaType;
    if (updates.mediaDurationSec !== undefined)
      payload.mediaDurationSec = Number(updates.mediaDurationSec) || 0;
    if (updates.mediaResolution !== undefined)
      payload.mediaResolution = updates.mediaResolution.slice(0, 32);
    if (updates.targetPlatforms !== undefined) payload.targetPlatforms = updates.targetPlatforms;
    if (updates.targetAccountIds !== undefined) payload.targetAccountIds = updates.targetAccountIds;
    if (updates.customYoutubeTitle !== undefined)
      payload.customYoutubeTitle = updates.customYoutubeTitle.trim().slice(0, 100);
    if (updates.customFacebookCaption !== undefined)
      payload.customFacebookCaption = updates.customFacebookCaption.trim().slice(0, 1000);
    if (updates.customInstagramCaption !== undefined)
      payload.customInstagramCaption = updates.customInstagramCaption.trim().slice(0, 1000);
    if (updates.customLinkedinCaption !== undefined)
      payload.customLinkedinCaption = updates.customLinkedinCaption.trim().slice(0, 1000);
    if (updates.scheduledFor !== undefined && actorRole !== 'content_uploader') {
      payload.scheduledFor = updates.scheduledFor;
    }
    if (updates.status !== undefined) payload.status = updates.status;

    await updateDoc(doc(db, 'workspaces', workspace.id, 'posts', post.id), payload);

    const auditId = makeClientId('audit');
    await setDoc(doc(db, 'workspaces', workspace.id, 'auditLogs', auditId), {
      id: auditId,
      workspaceId: workspace.id,
      workspaceOwnerId: workspace.ownerId,
      actorUid,
      actorName: actorName.slice(0, 80),
      actorRole,
      action: 'post.updated',
      postId: post.id,
      postTitle: (updates.title || post.title).slice(0, 140),
      details: `Updated metadata/captions by ${actorName}.`,
      teamMemberUids: workspace.teamMemberUids,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function transitionPostStatus(
  workspace: Workspace,
  post: ContentPost,
  actorUid: string,
  actorName: string,
  actorRole: MemberRole,
  nextStatus: PostStatus,
  options?: {
    editorNotes?: string;
    scheduledFor?: string;
  }
): Promise<void> {
  const path = `workspaces/${workspace.id}/posts/${post.id}`;
  try {
    const batch = writeBatch(db);
    const updateFields: Record<string, unknown> = {
      status: nextStatus,
      updatedAt: serverTimestamp(),
    };

    if (actorRole === 'admin' || actorRole === 'managing_editor') {
      updateFields.reviewedBy = actorName.slice(0, 128);
      if (options?.editorNotes !== undefined) {
        updateFields.editorNotes = options.editorNotes.trim().slice(0, 600);
      }
      if (options?.scheduledFor !== undefined) {
        updateFields.scheduledFor = options.scheduledFor;
      }
      if (nextStatus === 'published') {
        updateFields.publishedAt = new Date().toISOString();
        updateFields.syncState = 'synced';
        if (post.metricsViews === 0) {
          updateFields.metricsViews = 1240;
          updateFields.metricsLikes = 148;
          updateFields.metricsComments = 19;
          updateFields.metricsShares = 27;
        }
      } else if (nextStatus === 'scheduled') {
        updateFields.syncState = 'synced';
      }
    }

    batch.update(doc(db, 'workspaces', workspace.id, 'posts', post.id), updateFields);

    const notifTypeMap: Record<PostStatus, TeamNotification['type']> = {
      draft: 'sync_alert',
      pending_review: 'review_submitted',
      changes_requested: 'changes_requested',
      approved: 'approved',
      scheduled: 'scheduled',
      publishing: 'sync_alert',
      published: 'published',
      failed: 'sync_alert',
    };

    const messageMap: Record<PostStatus, string> = {
      draft: `${actorName} moved "${post.title.slice(0, 70)}" back to draft.`,
      pending_review: `${actorName} submitted "${post.title.slice(0, 70)}" for editorial review.`,
      changes_requested: `${actorName} requested revisions on "${post.title.slice(0, 70)}".`,
      approved: `${actorName} approved "${post.title.slice(0, 70)}" for release.`,
      scheduled: `${actorName} scheduled "${post.title.slice(0, 70)}" across ${post.targetPlatforms.join(', ')}.`,
      publishing: `Automated worker started cross-platform push for "${post.title.slice(0, 70)}".`,
      published: `"${post.title.slice(0, 70)}" published live to ${post.targetPlatforms.join(', ')}.`,
      failed: `Publishing alert on "${post.title.slice(0, 70)}".`,
    };

    const notifId = makeClientId('notif');
    batch.set(doc(db, 'workspaces', workspace.id, 'notifications', notifId), {
      id: notifId,
      workspaceId: workspace.id,
      workspaceOwnerId: workspace.ownerId,
      actorUid,
      actorName: actorName.slice(0, 80),
      targetRole:
        nextStatus === 'pending_review'
          ? 'managing_editor'
          : nextStatus === 'changes_requested'
            ? 'content_uploader'
            : 'all',
      postId: post.id,
      type: notifTypeMap[nextStatus],
      message: messageMap[nextStatus].slice(0, 280),
      readByUids: [actorUid],
      teamMemberUids: workspace.teamMemberUids,
      createdAt: serverTimestamp(),
    });

    const auditId = makeClientId('audit');
    batch.set(doc(db, 'workspaces', workspace.id, 'auditLogs', auditId), {
      id: auditId,
      workspaceId: workspace.id,
      workspaceOwnerId: workspace.ownerId,
      actorUid,
      actorName: actorName.slice(0, 80),
      actorRole,
      action: `post.${nextStatus}`,
      postId: post.id,
      postTitle: post.title.slice(0, 140),
      details: options?.editorNotes
        ? options.editorNotes.slice(0, 280)
        : `Status transitioned from ${post.status} to ${nextStatus}.`,
      teamMemberUids: workspace.teamMemberUids,
      createdAt: serverTimestamp(),
    });

    await batch.commit();

    void dispatchRealtimeSync({
      workspaceId: workspace.id,
      postId: post.id,
      postTitle: post.title,
      eventType: notifTypeMap[nextStatus],
      targetRole: 'all',
      platforms: post.targetPlatforms,
      message: messageMap[nextStatus],
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function reschedulePostByDrop(
  workspace: Workspace,
  post: ContentPost,
  actorUid: string,
  actorName: string,
  actorRole: MemberRole,
  targetDateIso: string
): Promise<void> {
  const existingTime = post.scheduledFor ? post.scheduledFor.slice(11, 19) : '15:00:00';
  const nextScheduledIso = `${targetDateIso}T${existingTime}Z`;
  const nextStatus: PostStatus =
    post.status === 'approved' || post.status === 'scheduled' ? 'scheduled' : post.status;

  await transitionPostStatus(workspace, post, actorUid, actorName, actorRole, nextStatus, {
    scheduledFor: nextScheduledIso,
    editorNotes:
      nextStatus === 'scheduled'
        ? `Rescheduled via drag-and-drop to ${targetDateIso} (15:00 UTC).`
        : post.editorNotes,
  });
}

export async function deleteDraftPost(
  workspaceId: string,
  postId: string
): Promise<void> {
  const path = `workspaces/${workspaceId}/posts/${postId}`;
  try {
    await deleteDoc(doc(db, 'workspaces', workspaceId, 'posts', postId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function runAutomatedSchedulerSweep(
  workspace: Workspace,
  posts: ContentPost[],
  actorUid: string,
  actorName: string,
  actorRole: MemberRole
): Promise<number> {
  if (actorRole === 'content_uploader') return 0;
  const nowMs = Date.now();
  const duePosts = posts.filter(
    (p) => p.status === 'scheduled' && p.scheduledFor && Date.parse(p.scheduledFor) <= nowMs
  );
  for (const post of duePosts) {
    await transitionPostStatus(workspace, post, actorUid, actorName, actorRole, 'published', {
      editorNotes: 'Published automatically by cross-platform scheduler.',
    });
  }
  return duePosts.length;
}

export async function markNotificationRead(
  workspaceId: string,
  notification: TeamNotification,
  uid: string
): Promise<void> {
  if (notification.readByUids.includes(uid)) return;
  const path = `workspaces/${workspaceId}/notifications/${notification.id}`;
  try {
    await updateDoc(doc(db, 'workspaces', workspaceId, 'notifications', notification.id), {
      readByUids: [...notification.readByUids, uid].slice(0, 50),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function connectSocialAccount(
  workspace: Workspace,
  actorUid: string,
  actorName: string,
  input: {
    platform: SocialPlatform;
    accountName: string;
    handle: string;
    followersCount: number;
  }
): Promise<void> {
  const accId = makeClientId('acc');
  const path = `workspaces/${workspace.id}/socialAccounts/${accId}`;
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'workspaces', workspace.id, 'socialAccounts', accId), {
      id: accId,
      workspaceId: workspace.id,
      workspaceOwnerId: workspace.ownerId,
      platform: input.platform,
      accountName: input.accountName.trim().slice(0, 100),
      handle: input.handle.trim().slice(0, 80),
      status: 'active',
      followersCount: Math.max(0, Number(input.followersCount) || 0),
      tokenExpiresAt: formatDateOffset(60),
      connectedBy: actorUid,
      teamMemberUids: workspace.teamMemberUids,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const auditId = makeClientId('audit');
    batch.set(doc(db, 'workspaces', workspace.id, 'auditLogs', auditId), {
      id: auditId,
      workspaceId: workspace.id,
      workspaceOwnerId: workspace.ownerId,
      actorUid,
      actorName: actorName.slice(0, 80),
      actorRole: 'admin',
      action: 'channel.connected',
      details: `Connected ${input.platform} destination "${input.accountName.trim()}".`,
      teamMemberUids: workspace.teamMemberUids,
      createdAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function refreshSocialAccountToken(
  workspace: Workspace,
  account: SocialAccount,
  actorUid: string,
  actorName: string
): Promise<void> {
  const path = `workspaces/${workspace.id}/socialAccounts/${account.id}`;
  try {
    await updateDoc(doc(db, 'workspaces', workspace.id, 'socialAccounts', account.id), {
      status: 'active',
      tokenExpiresAt: formatDateOffset(60),
      updatedAt: serverTimestamp(),
    });

    const auditId = makeClientId('audit');
    await setDoc(doc(db, 'workspaces', workspace.id, 'auditLogs', auditId), {
      id: auditId,
      workspaceId: workspace.id,
      workspaceOwnerId: workspace.ownerId,
      actorUid,
      actorName: actorName.slice(0, 80),
      actorRole: 'admin',
      action: 'channel.token_refreshed',
      details: `Refreshed OAuth token for ${account.accountName}.`,
      teamMemberUids: workspace.teamMemberUids,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function disconnectSocialAccount(
  workspaceId: string,
  accountId: string
): Promise<void> {
  const path = `workspaces/${workspaceId}/socialAccounts/${accountId}`;
  try {
    await deleteDoc(doc(db, 'workspaces', workspaceId, 'socialAccounts', accountId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function updateMemberRole(
  workspace: Workspace,
  member: WorkspaceMember,
  newRole: MemberRole,
  actorUid: string,
  actorName: string
): Promise<void> {
  const path = `workspaces/${workspace.id}/members/${member.uid}`;
  try {
    await updateDoc(doc(db, 'workspaces', workspace.id, 'members', member.uid), {
      role: newRole,
      updatedAt: serverTimestamp(),
    });

    const auditId = makeClientId('audit');
    await setDoc(doc(db, 'workspaces', workspace.id, 'auditLogs', auditId), {
      id: auditId,
      workspaceId: workspace.id,
      workspaceOwnerId: workspace.ownerId,
      actorUid,
      actorName: actorName.slice(0, 80),
      actorRole: 'admin',
      action: 'member.role_updated',
      details: `Changed ${member.displayName} role to ${newRole}.`,
      teamMemberUids: workspace.teamMemberUids,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function addWorkspaceTeamMember(
  workspace: Workspace,
  actorUid: string,
  actorName: string,
  input: {
    displayName: string;
    title: string;
    role: MemberRole;
  }
): Promise<void> {
  const memberId = makeClientId('member');
  const path = `workspaces/${workspace.id}/members/${memberId}`;
  try {
    await setDoc(doc(db, 'workspaces', workspace.id, 'members', memberId), {
      uid: memberId,
      workspaceId: workspace.id,
      workspaceOwnerId: workspace.ownerId,
      displayName: input.displayName.trim().slice(0, 80),
      role: input.role,
      avatarUrl:
        input.role === 'managing_editor'
          ? '/src/assets/images/avatar_managing_editor_1796314991295.jpg'
          : '/src/assets/images/avatar_content_creator_1796314992296.jpg',
      title: input.title.trim().slice(0, 80) || 'Team Collaborator',
      postsSubmitted: 0,
      postsApproved: 0,
      avgTurnaroundHours: 0,
      teamMemberUids: workspace.teamMemberUids,
      joinedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const auditId = makeClientId('audit');
    await setDoc(doc(db, 'workspaces', workspace.id, 'auditLogs', auditId), {
      id: auditId,
      workspaceId: workspace.id,
      workspaceOwnerId: workspace.ownerId,
      actorUid,
      actorName: actorName.slice(0, 80),
      actorRole: 'admin',
      action: 'member.invited',
      details: `Added ${input.displayName.trim()} as ${input.role}.`,
      teamMemberUids: workspace.teamMemberUids,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateWorkspaceBranding(
  workspace: Workspace,
  actorUid: string,
  actorName: string,
  updates: {
    name: string;
    slug: string;
    customDomain: string;
    primaryColor: string;
    weeklyReportDay: Workspace['weeklyReportDay'];
    weeklyReportEmail: string;
    autoCleanupDays: number;
  }
): Promise<void> {
  const path = `workspaces/${workspace.id}`;
  try {
    await updateDoc(doc(db, 'workspaces', workspace.id), {
      name: updates.name.trim().slice(0, 80),
      slug: updates.slug.trim().toLowerCase().replace(/[^a-z0-9-]/g, '-').slice(0, 60) || workspace.slug,
      customDomain: updates.customDomain.trim().slice(0, 120),
      primaryColor: /^#[0-9a-fA-F]{6}$/.test(updates.primaryColor)
        ? updates.primaryColor
        : '#2563eb',
      weeklyReportDay: updates.weeklyReportDay,
      weeklyReportEmail: updates.weeklyReportEmail.trim().slice(0, 160),
      autoCleanupDays: Math.min(90, Math.max(1, Number(updates.autoCleanupDays) || 7)),
      updatedAt: serverTimestamp(),
    });

    const auditId = makeClientId('audit');
    await setDoc(doc(db, 'workspaces', workspace.id, 'auditLogs', auditId), {
      id: auditId,
      workspaceId: workspace.id,
      workspaceOwnerId: workspace.ownerId,
      actorUid,
      actorName: actorName.slice(0, 80),
      actorRole: 'admin',
      action: 'workspace.settings_updated',
      details: `Updated white-label branding (${updates.name.trim()}) & weekly report cadence (${updates.weeklyReportDay}).`,
      teamMemberUids: workspace.teamMemberUids,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function generateLiveWeeklyReport(
  workspace: Workspace,
  posts: ContentPost[],
  snapshots: AnalyticsSnapshot[],
  actorUid: string,
  actorName: string
): Promise<void> {
  const reportId = makeClientId('report');
  const path = `workspaces/${workspace.id}/weeklyReports/${reportId}`;
  try {
    const recentSnaps = snapshots.slice(-7);
    const snapReach = recentSnaps.reduce(
      (sum, s) => sum + s.facebookViews + s.youtubeViews + s.instagramViews + s.linkedinViews,
      0
    );
    const avgEng =
      recentSnaps.length > 0
        ? Number(
            (recentSnaps.reduce((sum, s) => sum + s.engagementRate, 0) / recentSnaps.length).toFixed(1)
          )
        : 6.8;
    const avgOnTime =
      recentSnaps.length > 0
        ? Number(
            (recentSnaps.reduce((sum, s) => sum + s.onTimeRate, 0) / recentSnaps.length).toFixed(1)
          )
        : 97.2;

    const publishedPosts = posts.filter((p) => p.status === 'published');
    const postReach = publishedPosts.reduce((sum, p) => sum + p.metricsViews, 0);
    const totalReach = snapReach + postReach;

    const ytTotal = recentSnaps.reduce((s, d) => s + d.youtubeViews, 0);
    const fbTotal = recentSnaps.reduce((s, d) => s + d.facebookViews, 0);
    const igTotal = recentSnaps.reduce((s, d) => s + d.instagramViews, 0);
    let topPlatform = 'YouTube';
    if (fbTotal > ytTotal && fbTotal >= igTotal) topPlatform = 'Facebook';
    else if (igTotal > ytTotal && igTotal > fbTotal) topPlatform = 'Instagram';

    const todayLabel = new Date().toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });

    await setDoc(doc(db, 'workspaces', workspace.id, 'weeklyReports', reportId), {
      id: reportId,
      workspaceId: workspace.id,
      workspaceOwnerId: workspace.ownerId,
      weekLabel: `Live Snapshot · ${todayLabel}`,
      totalReach,
      avgEngagementRate: avgEng,
      postsPublished: Math.max(publishedPosts.length, recentSnaps.reduce((s, d) => s + d.postsPublished, 0)),
      onTimePercent: avgOnTime,
      avgApprovalHours: 2.1,
      topPlatform,
      summaryNotes: `Automated weekly digest compiled for ${workspace.name}. ${topPlatform} led cross-channel distribution with ${avgOnTime}% on-time SLA adherence.`,
      generatedBy: actorUid,
      teamMemberUids: workspace.teamMemberUids,
      createdAt: serverTimestamp(),
    });

    void dispatchRealtimeSync({
      workspaceId: workspace.id,
      eventType: 'sync_alert',
      targetRole: 'all',
      message: `${actorName} compiled the weekly performance report (${todayLabel}).`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function exportReportCsv(
  workspaceName: string,
  weekLabel: string,
  posts: ContentPost[]
): Promise<void> {
  const token = await auth.currentUser?.getIdToken();
  if (!token) throw new Error('Authentication required for export.');

  const res = await fetch('/api/reports/export', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      workspaceName,
      weekLabel,
      rows: posts.map((p) => ({
        title: p.title,
        authorName: p.authorName,
        status: p.status,
        platforms: p.targetPlatforms,
        scheduledFor: p.scheduledFor || '',
        views: p.metricsViews,
        likes: p.metricsLikes,
        comments: p.metricsComments,
      })),
    }),
  });

  if (!res.ok) {
    throw new Error('Failed to generate CSV report.');
  }

  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `cadence-weekly-report-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

export async function updateAnalyticsOnPublish(
  workspace: Workspace,
  platforms: SocialPlatform[]
): Promise<void> {
  const todayStr = formatDateOffset(0);
  const snapId = `snap_${todayStr}`;
  const path = `workspaces/${workspace.id}/analyticsSnapshots/${snapId}`;
  try {
    const q = query(
      collection(db, 'workspaces', workspace.id, 'analyticsSnapshots'),
      where('id', '==', snapId)
    );
    const existing = await getDocs(q);
    if (!existing.empty) {
      const current = existing.docs[0].data() as AnalyticsSnapshot;
      await updateDoc(doc(db, 'workspaces', workspace.id, 'analyticsSnapshots', snapId), {
        facebookViews: current.facebookViews + (platforms.includes('facebook') ? 1400 : 0),
        youtubeViews: current.youtubeViews + (platforms.includes('youtube') ? 2100 : 0),
        instagramViews: current.instagramViews + (platforms.includes('instagram') ? 1100 : 0),
        linkedinViews: current.linkedinViews + (platforms.includes('linkedin') ? 650 : 0),
        postsPublished: current.postsPublished + 1,
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}
