import { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signOut, User } from 'firebase/auth';
import { collection, doc, onSnapshot, query, where } from 'firebase/firestore';
import { AnalyticsReportsView } from './components/AnalyticsReportsView';
import { AuthGate } from './components/AuthGate';
import { ContentPlanner } from './components/ContentPlanner';
import { DashboardLayout } from './components/DashboardLayout';
import { ErrorBoundary } from './components/ErrorBoundary';
import { OverviewView } from './components/OverviewView';
import { PostComposerModal } from './components/PostComposerModal';
import { ReviewQueue } from './components/ReviewQueue';
import { TeamChannelsView } from './components/TeamChannelsView';
import { WhiteLabelAuditView } from './components/WhiteLabelAuditView';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import { useRealtimeSync } from './hooks/useRealtimeSync';
import {
  createContentPost,
  ensureUserWorkspace,
  markNotificationRead,
  reschedulePostByDrop,
  runAutomatedSchedulerSweep,
  transitionPostStatus,
  updateAnalyticsOnPublish,
  updateContentPostDetails,
} from './services/workspaceService';
import {
  AnalyticsSnapshot,
  AuditLog,
  ContentPost,
  DashboardTab,
  MemberRole,
  PostStatus,
  SocialAccount,
  TeamNotification,
  WeeklyReport,
  Workspace,
  WorkspaceMember,
} from './types/cms';

function DashboardApp() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [workspaceId, setWorkspaceId] = useState<string | null>(null);
  const [workspace, setWorkspace] = useState<Workspace | null>(null);
  const [members, setMembers] = useState<WorkspaceMember[]>([]);
  const [accounts, setAccounts] = useState<SocialAccount[]>([]);
  const [posts, setPosts] = useState<ContentPost[]>([]);
  const [notifications, setNotifications] = useState<TeamNotification[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [snapshots, setSnapshots] = useState<AnalyticsSnapshot[]>([]);
  const [reports, setReports] = useState<WeeklyReport[]>([]);

  const [activeTab, setActiveTab] = useState<DashboardTab>('overview');
  const [rolePreview, setRolePreview] = useState<MemberRole | null>(null);
  const [composerOpen, setComposerOpen] = useState(false);
  const [editingPost, setEditingPost] = useState<ContentPost | null>(null);
  const [composerDefaultDate, setComposerDefaultDate] = useState<string | null>(null);
  const [reviewFocusPostId, setReviewFocusPostId] = useState<string | null>(null);
  const [browserPushEnabled, setBrowserPushEnabled] = useState(false);
  const [fatalError, setFatalError] = useState<Error | null>(null);

  if (fatalError) {
    throw fatalError;
  }

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (!nextUser) {
        setWorkspaceId(null);
        setWorkspace(null);
      }
    });
    return unsub;
  }, []);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    ensureUserWorkspace(user)
      .then((wsId) => {
        if (!cancelled) setWorkspaceId(wsId);
      })
      .catch((err) => {
        if (!cancelled) {
          setFatalError(err instanceof Error ? err : new Error(String(err)));
        }
      });
    return () => {
      cancelled = true;
    };
  }, [user]);

  useEffect(() => {
    if (!user || !workspaceId) return;

    const reportAsyncError = (err: unknown, op: OperationType, path: string) => {
      try {
        handleFirestoreError(err, op, path);
      } catch (wrapped) {
        setFatalError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    };

    const wsPath = `workspaces/${workspaceId}`;
    const unsubWs = onSnapshot(
      doc(db, 'workspaces', workspaceId),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as Workspace;
          setWorkspace(data);
          document.title = `${data.name} — Multi-Channel Content Planner`;
        }
      },
      (err) => reportAsyncError(err, OperationType.GET, wsPath)
    );

    const makeSubListener = <T,>(
      subName: string,
      setter: (items: T[]) => void,
      sorter?: (a: T, b: T) => number
    ) => {
      const colPath = `workspaces/${workspaceId}/${subName}`;
      const q = query(
        collection(db, 'workspaces', workspaceId, subName),
        where('teamMemberUids', 'array-contains', user.uid)
      );
      return onSnapshot(
        q,
        (snap) => {
          const list = snap.docs.map((d) => d.data() as T);
          if (sorter) list.sort(sorter);
          setter(list);
        },
        (err) => reportAsyncError(err, OperationType.LIST, colPath)
      );
    };

    const unsubMembers = makeSubListener<WorkspaceMember>('members', setMembers);
    const unsubAccounts = makeSubListener<SocialAccount>('socialAccounts', setAccounts);
    const unsubPosts = makeSubListener<ContentPost>('posts', setPosts, (a, b) =>
      (b.scheduledFor || '').localeCompare(a.scheduledFor || '')
    );
    const unsubNotifs = makeSubListener<TeamNotification>('notifications', setNotifications);
    const unsubAudit = makeSubListener<AuditLog>('auditLogs', setAuditLogs);
    const unsubSnaps = makeSubListener<AnalyticsSnapshot>(
      'analyticsSnapshots',
      setSnapshots,
      (a, b) => a.date.localeCompare(b.date)
    );
    const unsubReports = makeSubListener<WeeklyReport>('weeklyReports', setReports);

    return () => {
      unsubWs();
      unsubMembers();
      unsubAccounts();
      unsubPosts();
      unsubNotifs();
      unsubAudit();
      unsubSnaps();
      unsubReports();
    };
  }, [user, workspaceId]);

  const currentMember = useMemo(() => {
    if (!user) return null;
    return members.find((m) => m.uid === user.uid) || null;
  }, [members, user]);

  const actualRole: MemberRole = useMemo(() => {
    if (user?.email === 'vipguy.mm@gmail.com') return 'admin';
    return currentMember?.role || 'admin';
  }, [user, currentMember]);

  const effectiveRole: MemberRole =
    actualRole === 'admin' && rolePreview ? rolePreview : actualRole;

  const displayName = useMemo(() => {
    return (
      currentMember?.displayName ||
      user?.displayName ||
      user?.email?.split('@')[0] ||
      'Studio Member'
    );
  }, [currentMember, user]);

  const handleSchedulerSweep = useCallback(async () => {
    if (!workspace || !user || effectiveRole === 'content_uploader') return;
    const count = await runAutomatedSchedulerSweep(
      workspace,
      posts,
      user.uid,
      displayName,
      effectiveRole
    );
    if (count > 0) {
      await updateAnalyticsOnPublish(workspace, ['youtube', 'facebook']);
    }
  }, [workspace, user, posts, displayName, effectiveRole]);

  const { wsConnected, activeUsers, toasts, dismissToast } = useRealtimeSync({
    workspaceId,
    displayName,
    role: effectiveRole,
    browserPushEnabled,
    onSchedulerTick: () => {
      void handleSchedulerSweep();
    },
  });

  const handleToggleBrowserPush = async () => {
    if (typeof Notification === 'undefined') return;
    if (browserPushEnabled) {
      setBrowserPushEnabled(false);
      return;
    }
    const perm = await Notification.requestPermission();
    if (perm === 'granted') {
      setBrowserPushEnabled(true);
    }
  };

  const handleOpenPostInspector = (post: ContentPost) => {
    setReviewFocusPostId(post.id);
    setActiveTab('review');
  };

  const handleCreateAtDate = (dateIso: string) => {
    setEditingPost(null);
    setComposerDefaultDate(dateIso);
    setComposerOpen(true);
  };

  const handleSaveComposer = async (payload: Parameters<typeof createContentPost>[4]) => {
    if (!workspace || !user) return;
    if (editingPost) {
      await updateContentPostDetails(
        workspace,
        editingPost,
        user.uid,
        displayName,
        effectiveRole,
        payload
      );
    } else {
      await createContentPost(workspace, user.uid, displayName, effectiveRole, payload);
    }
  };

  const handleTransitionStatus = async (
    post: ContentPost,
    nextStatus: PostStatus,
    options?: { editorNotes?: string; scheduledFor?: string }
  ) => {
    if (!workspace || !user) return;
    await transitionPostStatus(
      workspace,
      post,
      user.uid,
      displayName,
      effectiveRole,
      nextStatus,
      options
    );
    if (nextStatus === 'published') {
      await updateAnalyticsOnPublish(workspace, post.targetPlatforms);
    }
  };

  if (!authReady) {
    return (
      <div
        style={{
          minHeight: '100vh',
          display: 'grid',
          placeItems: 'center',
          background: '#f8fafc',
          color: '#475569',
          fontSize: 14,
        }}
      >
        Connecting to Cadence Studio...
      </div>
    );
  }

  if (!user) {
    return <AuthGate />;
  }

  if (!workspace) {
    return (
      <div
        style={{
          minHeight: '100vh',
          display: 'grid',
          placeItems: 'center',
          background: '#f8fafc',
          color: '#475569',
          fontSize: 14,
        }}
      >
        Loading workspace permissions and real-time analytics...
      </div>
    );
  }

  const pendingReviewCount = posts.filter(
    (p) => p.status === 'pending_review' || p.status === 'changes_requested'
  ).length;

  return (
    <>
      <DashboardLayout
        workspace={workspace}
        activeTab={activeTab}
        onChangeTab={setActiveTab}
        userDisplayName={displayName}
        userPhotoUrl={
          user.photoURL || '/src/assets/images/avatar_managing_editor_1796314991295.jpg'
        }
        actualRole={actualRole}
        effectiveRole={effectiveRole}
        onChangeRolePreview={(r) => setRolePreview(r)}
        pendingReviewCount={pendingReviewCount}
        notifications={notifications}
        currentUid={user.uid}
        onMarkNotificationRead={(n) => markNotificationRead(workspace.id, n, user.uid)}
        wsConnected={wsConnected}
        activeUsers={activeUsers}
        toasts={toasts}
        onDismissToast={dismissToast}
        browserPushEnabled={browserPushEnabled}
        onToggleBrowserPush={handleToggleBrowserPush}
        onOpenNewPost={() => {
          setEditingPost(null);
          setComposerDefaultDate(null);
          setComposerOpen(true);
        }}
        onRunSchedulerSweep={handleSchedulerSweep}
        onSignOut={() => signOut(auth)}
      >
        {activeTab === 'overview' && (
          <OverviewView
            posts={posts}
            snapshots={snapshots}
            accounts={accounts}
            members={members}
            onOpenPost={handleOpenPostInspector}
            onNavigateTab={(t) => setActiveTab(t)}
          />
        )}

        {activeTab === 'planner' && (
          <ContentPlanner
            posts={posts}
            effectiveRole={effectiveRole}
            currentUid={user.uid}
            onRescheduleDate={(post, dateIso) =>
              reschedulePostByDrop(
                workspace,
                post,
                user.uid,
                displayName,
                effectiveRole,
                dateIso
              )
            }
            onMoveStatus={(post, status) => handleTransitionStatus(post, status)}
            onOpenPost={handleOpenPostInspector}
            onCreateAtDate={handleCreateAtDate}
          />
        )}

        {activeTab === 'review' && (
          <ReviewQueue
            posts={posts}
            effectiveRole={effectiveRole}
            currentUid={user.uid}
            initialPostId={reviewFocusPostId}
            onTransitionStatus={handleTransitionStatus}
            onEditPost={(post) => {
              setEditingPost(post);
              setComposerDefaultDate(null);
              setComposerOpen(true);
            }}
          />
        )}

        {activeTab === 'analytics' && (
          <AnalyticsReportsView
            workspace={workspace}
            posts={posts}
            snapshots={snapshots}
            reports={reports}
            members={members}
            effectiveRole={effectiveRole}
            currentUid={user.uid}
            currentDisplayName={displayName}
          />
        )}

        {activeTab === 'team' && (
          <TeamChannelsView
            workspace={workspace}
            accounts={accounts}
            members={members}
            effectiveRole={effectiveRole}
            currentUid={user.uid}
            currentDisplayName={displayName}
          />
        )}

        {activeTab === 'settings' && (
          <WhiteLabelAuditView
            workspace={workspace}
            auditLogs={auditLogs}
            effectiveRole={effectiveRole}
            currentUid={user.uid}
            currentDisplayName={displayName}
          />
        )}
      </DashboardLayout>

      {composerOpen && (
        <PostComposerModal
          accounts={accounts}
          effectiveRole={effectiveRole}
          editingPost={editingPost}
          defaultDateIso={composerDefaultDate}
          onClose={() => {
            setComposerOpen(false);
            setEditingPost(null);
          }}
          onSave={handleSaveComposer}
        />
      )}
    </>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <DashboardApp />
    </ErrorBoundary>
  );
}
