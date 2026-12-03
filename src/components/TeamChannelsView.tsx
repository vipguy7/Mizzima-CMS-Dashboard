import React, { useState } from 'react';
import {
  MemberRole,
  SocialAccount,
  SocialPlatform,
  Workspace,
  WorkspaceMember,
} from '../types/cms';
import {
  canManageChannelsOrBranding,
  canManageTeamRoles,
  formatCompactNumber,
  getRoleLabel,
} from '../utils/rbac';
import {
  addWorkspaceTeamMember,
  connectSocialAccount,
  disconnectSocialAccount,
  refreshSocialAccountToken,
  updateMemberRole,
} from '../services/workspaceService';
import styles from '../styles/AdminSettings.module.css';

interface TeamChannelsViewProps {
  workspace: Workspace;
  accounts: SocialAccount[];
  members: WorkspaceMember[];
  effectiveRole: MemberRole;
  currentUid: string;
  currentDisplayName: string;
}

const RBAC_MATRIX = [
  { capability: 'Create drafts & upload staged media', uploader: 'Yes', editor: 'Yes', admin: 'Yes' },
  { capability: 'Edit own draft / changes_requested posts', uploader: 'Yes', editor: 'Yes', admin: 'Yes' },
  { capability: 'Submit post for editorial review', uploader: 'Yes', editor: 'Yes', admin: 'Yes' },
  { capability: 'Review queue & request changes', uploader: 'No', editor: 'Yes', admin: 'Yes' },
  { capability: 'Approve, drag-schedule, or publish live', uploader: 'No', editor: 'Yes', admin: 'Yes' },
  { capability: 'Connect/disconnect social destinations', uploader: 'No', editor: 'No', admin: 'Yes' },
  { capability: 'Manage team roles & white-label branding', uploader: 'No', editor: 'No', admin: 'Yes' },
];

export const TeamChannelsView: React.FC<TeamChannelsViewProps> = ({
  workspace,
  accounts,
  members,
  effectiveRole,
  currentUid,
  currentDisplayName,
}) => {
  const isAdmin = canManageChannelsOrBranding(effectiveRole);
  const canEditRoles = canManageTeamRoles(effectiveRole);

  const [newPlatform, setNewPlatform] = useState<SocialPlatform>('youtube');
  const [newAccName, setNewAccName] = useState('');
  const [newHandle, setNewHandle] = useState('');
  const [newFollowers, setNewFollowers] = useState('25000');

  const [inviteName, setInviteName] = useState('');
  const [inviteTitle, setInviteTitle] = useState('');
  const [inviteRole, setInviteRole] = useState<MemberRole>('content_uploader');
  const [busy, setBusy] = useState(false);

  const handleConnect = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAccName.trim() || !newHandle.trim() || !isAdmin) return;
    setBusy(true);
    try {
      await connectSocialAccount(workspace, currentUid, currentDisplayName, {
        platform: newPlatform,
        accountName: newAccName,
        handle: newHandle,
        followersCount: Number(newFollowers) || 0,
      });
      setNewAccName('');
      setNewHandle('');
    } finally {
      setBusy(false);
    }
  };

  const handleAddMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteName.trim() || !canEditRoles) return;
    setBusy(true);
    try {
      await addWorkspaceTeamMember(workspace, currentUid, currentDisplayName, {
        displayName: inviteName,
        title: inviteTitle,
        role: inviteRole,
      });
      setInviteName('');
      setInviteTitle('');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={styles.gridStack}>
      <section className={styles.card}>
        <div className={styles.cardHeader}>
          <div>
            <h2 className={styles.cardTitle}>Connected Social Destinations</h2>
            <p className={styles.cardSub}>
              Centralized Facebook Pages, YouTube Channels, Instagram, and LinkedIn destinations
            </p>
          </div>
        </div>

        <div className={styles.accountsGrid}>
          {accounts.map((acc) => (
            <div key={acc.id} className={styles.accountCard}>
              <div className={styles.accountTop}>
                <div>
                  <div className={styles.accountName}>{acc.accountName}</div>
                  <div className={styles.accountHandle}>
                    {acc.platform.toUpperCase()} · {acc.handle}
                  </div>
                </div>
                <span
                  style={{
                    fontSize: 12,
                    fontWeight: 600,
                    color:
                      acc.status === 'active'
                        ? 'var(--status-success)'
                        : acc.status === 'expiring'
                          ? 'var(--status-warning)'
                          : 'var(--status-danger)',
                  }}
                >
                  {acc.status === 'active'
                    ? 'Active Token'
                    : acc.status === 'expiring'
                      ? 'Token Expiring'
                      : 'Expired'}
                </span>
              </div>

              <div className={styles.accountStats}>
                <span>{formatCompactNumber(acc.followersCount)} followers</span>
                <span>Expires {acc.tokenExpiresAt}</span>
              </div>

              {isAdmin && (
                <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
                  <button
                    type="button"
                    className={styles.btnSecondary}
                    onClick={() =>
                      void refreshSocialAccountToken(
                        workspace,
                        acc,
                        currentUid,
                        currentDisplayName
                      )
                    }
                  >
                    Refresh Token
                  </button>
                  <button
                    type="button"
                    className={styles.btnSecondary}
                    style={{ color: 'var(--status-danger)' }}
                    onClick={() => void disconnectSocialAccount(workspace.id, acc.id)}
                  >
                    Disconnect
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>

        {isAdmin ? (
          <form className={styles.formRow} onSubmit={(e) => void handleConnect(e)}>
            <div className={styles.field}>
              <label className={styles.label}>Platform</label>
              <select
                className={styles.select}
                value={newPlatform}
                onChange={(e) => setNewPlatform(e.target.value as SocialPlatform)}
              >
                <option value="youtube">YouTube Channel</option>
                <option value="facebook">Facebook Page</option>
                <option value="instagram">Instagram Business</option>
                <option value="linkedin">LinkedIn Page</option>
              </select>
            </div>
            <div className={styles.field}>
              <label className={styles.label}>Destination Name</label>
              <input
                className={styles.input}
                placeholder="e.g. Meridian Shorts"
                value={newAccName}
                onChange={(e) => setNewAccName(e.target.value)}
                required
              />
            </div>
            <div className={styles.field}>
              <label className={styles.label}>Handle / URL</label>
              <input
                className={styles.input}
                placeholder="@meridianshorts"
                value={newHandle}
                onChange={(e) => setNewHandle(e.target.value)}
                required
              />
            </div>
            <div className={styles.field}>
              <label className={styles.label}>Audience Size</label>
              <div style={{ display: 'flex', gap: 8 }}>
                <input
                  type="number"
                  className={styles.input}
                  value={newFollowers}
                  onChange={(e) => setNewFollowers(e.target.value)}
                  style={{ width: '100%' }}
                />
                <button type="submit" className={styles.btnPrimary} disabled={busy}>
                  Connect
                </button>
              </div>
            </div>
          </form>
        ) : (
          <div className={styles.restrictedNote} style={{ marginTop: 14 }}>
            Only Workspace Admins can connect, refresh, or disconnect social destination tokens.
          </div>
        )}
      </section>

      <section className={styles.card}>
        <div className={styles.cardHeader}>
          <div>
            <h2 className={styles.cardTitle}>Team Members &amp; Role Assignment</h2>
            <p className={styles.cardSub}>
              Enforced across both UI controls and Firestore security rules
            </p>
          </div>
        </div>

        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
            <thead>
              <tr style={{ borderBottom: '1px solid var(--border-hairline)', color: 'var(--text-muted)' }}>
                <th style={{ textAlign: 'left', padding: '10px 12px' }}>Collaborator</th>
                <th style={{ textAlign: 'left', padding: '10px 12px' }}>Title</th>
                <th style={{ textAlign: 'left', padding: '10px 12px' }}>Role</th>
                <th style={{ textAlign: 'right', padding: '10px 12px' }}>Submitted / Approved</th>
              </tr>
            </thead>
            <tbody>
              {members.map((m) => (
                <tr key={m.uid} style={{ borderBottom: '1px solid var(--border-hairline)' }}>
                  <td style={{ padding: '12px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      {m.avatarUrl && (
                        <img
                          src={m.avatarUrl}
                          alt={m.displayName}
                          referrerPolicy="no-referrer"
                          style={{
                            width: 30,
                            height: 30,
                            borderRadius: 6,
                            objectFit: 'cover',
                          }}
                        />
                      )}
                      <strong>{m.displayName}</strong>
                    </div>
                  </td>
                  <td style={{ padding: '12px', color: 'var(--text-secondary)' }}>
                    {m.title || 'Team Member'}
                  </td>
                  <td style={{ padding: '12px' }}>
                    {canEditRoles && m.uid !== currentUid ? (
                      <select
                        className={styles.select}
                        value={m.role}
                        onChange={(e) =>
                          void updateMemberRole(
                            workspace,
                            m,
                            e.target.value as MemberRole,
                            currentUid,
                            currentDisplayName
                          )
                        }
                      >
                        <option value="admin">Admin</option>
                        <option value="managing_editor">Managing Editor</option>
                        <option value="content_uploader">Content Uploader</option>
                      </select>
                    ) : (
                      <span>{getRoleLabel(m.role)}</span>
                    )}
                  </td>
                  <td
                    className="tabular-nums"
                    style={{
                      padding: '12px',
                      textAlign: 'right',
                      fontFamily: 'var(--font-mono)',
                    }}
                  >
                    {m.postsSubmitted} / {m.postsApproved}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {canEditRoles && (
          <form className={styles.formRow} onSubmit={(e) => void handleAddMember(e)}>
            <div className={styles.field}>
              <label className={styles.label}>Collaborator Name</label>
              <input
                className={styles.input}
                placeholder="e.g. Priya Nair"
                value={inviteName}
                onChange={(e) => setInviteName(e.target.value)}
                required
              />
            </div>
            <div className={styles.field}>
              <label className={styles.label}>Job Title</label>
              <input
                className={styles.input}
                placeholder="Social Producer"
                value={inviteTitle}
                onChange={(e) => setInviteTitle(e.target.value)}
              />
            </div>
            <div className={styles.field}>
              <label className={styles.label}>RBAC Role</label>
              <select
                className={styles.select}
                value={inviteRole}
                onChange={(e) => setInviteRole(e.target.value as MemberRole)}
              >
                <option value="content_uploader">Content Uploader</option>
                <option value="managing_editor">Managing Editor</option>
                <option value="admin">Admin</option>
              </select>
            </div>
            <div className={styles.field}>
              <button type="submit" className={styles.btnPrimary} disabled={busy}>
                Add Collaborator
              </button>
            </div>
          </form>
        )}
      </section>

      <section className={styles.card}>
        <div className={styles.cardHeader}>
          <div>
            <h2 className={styles.cardTitle}>Role-Based Access Control Matrix</h2>
            <p className={styles.cardSub}>
              Standard permissions enforced across editorial staging, scheduling, and credentials
            </p>
          </div>
        </div>
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
            <thead>
              <tr style={{ borderBottom: '1px solid var(--border-hairline)', color: 'var(--text-muted)' }}>
                <th style={{ textAlign: 'left', padding: '10px 12px' }}>Capability</th>
                <th style={{ textAlign: 'center', padding: '10px 12px' }}>Content Uploader</th>
                <th style={{ textAlign: 'center', padding: '10px 12px' }}>Managing Editor</th>
                <th style={{ textAlign: 'center', padding: '10px 12px' }}>Admin</th>
              </tr>
            </thead>
            <tbody>
              {RBAC_MATRIX.map((row) => (
                <tr key={row.capability} style={{ borderBottom: '1px solid var(--border-hairline)' }}>
                  <td style={{ padding: '10px 12px' }}>{row.capability}</td>
                  <td style={{ textAlign: 'center', padding: '10px 12px' }}>{row.uploader}</td>
                  <td style={{ textAlign: 'center', padding: '10px 12px' }}>{row.editor}</td>
                  <td style={{ textAlign: 'center', padding: '10px 12px', fontWeight: 600 }}>
                    {row.admin}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
