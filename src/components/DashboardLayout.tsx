import React, { useState } from 'react';
import {
  BarChart3,
  Bell,
  CalendarDays,
  CheckSquare,
  LayoutDashboard,
  LogOut,
  Menu,
  Plus,
  RefreshCw,
  Settings,
  Users,
  X,
} from 'lucide-react';
import {
  ActivePresenceUser,
  DashboardTab,
  LivePushToast,
  MemberRole,
  TeamNotification,
  Workspace,
} from '../types/cms';
import { getRoleLabel } from '../utils/rbac';
import styles from '../styles/DashboardLayout.module.css';

interface DashboardLayoutProps {
  workspace: Workspace;
  activeTab: DashboardTab;
  onChangeTab: (tab: DashboardTab) => void;
  userDisplayName: string;
  userPhotoUrl: string;
  actualRole: MemberRole;
  effectiveRole: MemberRole;
  onChangeRolePreview: (role: MemberRole) => void;
  pendingReviewCount: number;
  notifications: TeamNotification[];
  currentUid: string;
  onMarkNotificationRead: (notif: TeamNotification) => Promise<void>;
  wsConnected: boolean;
  activeUsers: ActivePresenceUser[];
  toasts: LivePushToast[];
  onDismissToast: (id: string) => void;
  browserPushEnabled: boolean;
  onToggleBrowserPush: () => Promise<void>;
  onOpenNewPost: () => void;
  onRunSchedulerSweep: () => Promise<void>;
  onSignOut: () => Promise<void>;
  children: React.ReactNode;
}

const TAB_TITLES: Record<DashboardTab, string> = {
  overview: 'Overview',
  planner: 'Content Planner',
  review: 'Review Queue',
  analytics: 'Analytics & Weekly Reports',
  team: 'Channels & Team RBAC',
  settings: 'White-Label & Audit Log',
};

export const DashboardLayout: React.FC<DashboardLayoutProps> = ({
  workspace,
  activeTab,
  onChangeTab,
  userDisplayName,
  userPhotoUrl,
  actualRole,
  effectiveRole,
  onChangeRolePreview,
  pendingReviewCount,
  notifications,
  currentUid,
  onMarkNotificationRead,
  wsConnected,
  activeUsers,
  toasts,
  onDismissToast,
  browserPushEnabled,
  onToggleBrowserPush,
  onOpenNewPost,
  onRunSchedulerSweep,
  onSignOut,
  children,
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [sweeping, setSweeping] = useState(false);

  const unreadCount = notifications.filter(
    (n) => !n.readByUids.includes(currentUid)
  ).length;

  const navItems: {
    id: DashboardTab;
    label: string;
    icon: React.ReactNode;
    badge?: number;
  }[] = [
    { id: 'overview', label: 'Overview', icon: <LayoutDashboard size={17} /> },
    { id: 'planner', label: 'Content Planner', icon: <CalendarDays size={17} /> },
    {
      id: 'review',
      label: 'Review Queue',
      icon: <CheckSquare size={17} />,
      badge: pendingReviewCount > 0 ? pendingReviewCount : undefined,
    },
    { id: 'analytics', label: 'Analytics & Reports', icon: <BarChart3 size={17} /> },
    { id: 'team', label: 'Channels & Team', icon: <Users size={17} /> },
    { id: 'settings', label: 'White-Label & Audit', icon: <Settings size={17} /> },
  ];

  const handleSweep = async () => {
    setSweeping(true);
    try {
      await onRunSchedulerSweep();
    } finally {
      setSweeping(false);
    }
  };

  return (
    <div
      className={styles.shell}
      style={{ ['--brand-primary' as string]: workspace.primaryColor || '#2563eb' }}
    >
      {mobileMenuOpen && (
        <div
          className={styles.mobileBackdrop}
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      <aside className={`${styles.sidebar} ${mobileMenuOpen ? styles.sidebarOpen : ''}`}>
        <div>
          <div className={styles.sidebarHeader}>
            <div className={styles.workspaceBrand}>
              <div className={styles.workspaceMark}>
                {workspace.name.charAt(0).toUpperCase()}
              </div>
              <span className={styles.workspaceTitle}>{workspace.name}</span>
            </div>
            <div className={styles.workspaceDomain}>
              {workspace.customDomain || `${workspace.slug}.cadence.studio`}
            </div>
          </div>

          <nav className={styles.navList} aria-label="Main navigation">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`${styles.navItem} ${
                  activeTab === item.id ? styles.navItemActive : ''
                }`}
                onClick={() => {
                  onChangeTab(item.id);
                  setMobileMenuOpen(false);
                }}
              >
                <span className={styles.navItemLabel}>
                  {item.icon}
                  {item.label}
                </span>
                {item.badge !== undefined && (
                  <span className={styles.navCount}>{item.badge}</span>
                )}
              </button>
            ))}
          </nav>
        </div>

        <div className={styles.sidebarFooter}>
          <div className={styles.userCard}>
            <img
              src={userPhotoUrl}
              alt={userDisplayName}
              className={styles.userAvatar}
              referrerPolicy="no-referrer"
            />
            <div className={styles.userMeta}>
              <div className={styles.userName}>{userDisplayName}</div>
              <div className={styles.userRole}>{getRoleLabel(effectiveRole)}</div>
            </div>
          </div>
          <button type="button" className={styles.signOutBtn} onClick={() => void onSignOut()}>
            <LogOut size={14} />
            Sign Out
          </button>
        </div>
      </aside>

      <div className={styles.mainColumn}>
        <header className={styles.topBar}>
          <div className={styles.topLeft}>
            <button
              type="button"
              className={styles.mobileMenuBtn}
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Toggle navigation menu"
            >
              <Menu size={18} />
            </button>
            <div className={styles.breadcrumb}>
              <span>{workspace.name}</span>
              <span aria-hidden="true">/</span>
              <span className={styles.breadcrumbCurrent}>{TAB_TITLES[activeTab]}</span>
            </div>
          </div>

          <div className={styles.topRight}>
            <div className={styles.presenceGroup}>
              <span
                className={`${styles.presenceDot} ${
                  !wsConnected ? styles.presenceOffline : ''
                }`}
              />
              <span>
                {wsConnected
                  ? `${Math.max(1, activeUsers.length)} online`
                  : 'Reconnecting'}
              </span>
            </div>

            <div className={styles.notifWrapper}>
              <button
                type="button"
                className={styles.iconButton}
                onClick={() => setNotifOpen((v) => !v)}
                aria-label="Team push notifications"
              >
                <Bell size={17} />
                {unreadCount > 0 && (
                  <span className={styles.unreadBadge}>{unreadCount}</span>
                )}
              </button>

              {notifOpen && (
                <div className={styles.notifPopover}>
                  <div className={styles.notifHeader}>
                    <span className={styles.notifTitle}>Team Push Feed</span>
                    <button
                      type="button"
                      className={styles.secondaryBtn}
                      onClick={() => void onToggleBrowserPush()}
                    >
                      {browserPushEnabled ? 'Desktop Push: On' : 'Enable Desktop Push'}
                    </button>
                  </div>
                  <div className={styles.notifList}>
                    {notifications.length === 0 ? (
                      <div style={{ padding: 20, fontSize: 13, color: 'var(--text-muted)' }}>
                        No team notifications yet.
                      </div>
                    ) : (
                      notifications.map((notif) => {
                        const unread = !notif.readByUids.includes(currentUid);
                        return (
                          <div
                            key={notif.id}
                            className={`${styles.notifItem} ${
                              unread ? styles.notifItemUnread : ''
                            }`}
                            onClick={() => void onMarkNotificationRead(notif)}
                          >
                            <div className={styles.notifMessage}>{notif.message}</div>
                            <div className={styles.notifMeta}>
                              {notif.actorName} · Target: {notif.targetRole.replace('_', ' ')}
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              )}
            </div>

            <button type="button" className={styles.primaryActionBtn} onClick={onOpenNewPost}>
              <Plus size={16} />
              New Post
            </button>
          </div>
        </header>

        <div className={styles.workspaceToolbar}>
          <div className={styles.toolbarInfo}>
            <span>
              Signed in as <strong>{getRoleLabel(actualRole)}</strong>
            </span>
            {actualRole === 'admin' && effectiveRole !== actualRole && (
              <>
                <span aria-hidden="true">·</span>
                <span>Previewing UI as {getRoleLabel(effectiveRole)}</span>
              </>
            )}
          </div>

          <div className={styles.toolbarControls}>
            {actualRole === 'admin' && (
              <div className={styles.segmentedGroup} role="group" aria-label="Role view preview">
                {(['admin', 'managing_editor', 'content_uploader'] as MemberRole[]).map(
                  (r) => (
                    <button
                      key={r}
                      type="button"
                      className={`${styles.segmentBtn} ${
                        effectiveRole === r ? styles.segmentBtnActive : ''
                      }`}
                      onClick={() => onChangeRolePreview(r)}
                    >
                      {getRoleLabel(r)}
                    </button>
                  )
                )}
              </div>
            )}

            {effectiveRole !== 'content_uploader' && (
              <button
                type="button"
                className={styles.secondaryBtn}
                disabled={sweeping}
                onClick={() => void handleSweep()}
              >
                <RefreshCw size={13} />
                {sweeping ? 'Syncing...' : 'Run Scheduler Sync'}
              </button>
            )}
          </div>
        </div>

        <main className={styles.contentViewport}>{children}</main>
      </div>

      {toasts.length > 0 && (
        <div className={styles.toastStack} aria-live="polite">
          {toasts.map((toast) => (
            <div key={toast.id} className={styles.toastCard}>
              <div>
                <div className={styles.toastTitle}>{toast.title}</div>
                <div className={styles.toastBody}>{toast.message}</div>
              </div>
              <button
                type="button"
                className={styles.toastClose}
                onClick={() => onDismissToast(toast.id)}
                aria-label="Dismiss notification"
              >
                <X size={15} />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
