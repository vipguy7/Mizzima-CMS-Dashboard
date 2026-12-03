import React, { useState } from 'react';
import { AuditLog, MemberRole, Workspace } from '../types/cms';
import { canManageChannelsOrBranding } from '../utils/rbac';
import { updateWorkspaceBranding } from '../services/workspaceService';
import styles from '../styles/AdminSettings.module.css';

interface WhiteLabelAuditViewProps {
  workspace: Workspace;
  auditLogs: AuditLog[];
  effectiveRole: MemberRole;
  currentUid: string;
  currentDisplayName: string;
}

export const WhiteLabelAuditView: React.FC<WhiteLabelAuditViewProps> = ({
  workspace,
  auditLogs,
  effectiveRole,
  currentUid,
  currentDisplayName,
}) => {
  const isAdmin = canManageChannelsOrBranding(effectiveRole);

  const [name, setName] = useState(workspace.name);
  const [slug, setSlug] = useState(workspace.slug);
  const [customDomain, setCustomDomain] = useState(workspace.customDomain || '');
  const [primaryColor, setPrimaryColor] = useState(workspace.primaryColor || '#2563eb');
  const [weeklyReportDay, setWeeklyReportDay] = useState(workspace.weeklyReportDay);
  const [weeklyReportEmail, setWeeklyReportEmail] = useState(workspace.weeklyReportEmail || '');
  const [autoCleanupDays, setAutoCleanupDays] = useState(workspace.autoCleanupDays || 7);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) return;
    setSaving(true);
    setSavedMsg(null);
    try {
      await updateWorkspaceBranding(workspace, currentUid, currentDisplayName, {
        name,
        slug,
        customDomain,
        primaryColor,
        weeklyReportDay,
        weeklyReportEmail,
        autoCleanupDays,
      });
      setSavedMsg('White-label branding and reporting policy saved.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className={styles.gridStack}>
      <section className={styles.card}>
        <div className={styles.cardHeader}>
          <div>
            <h2 className={styles.cardTitle}>White-Label Branding &amp; Automation Policy</h2>
            <p className={styles.cardSub}>
              Customize tenant domain, primary brand accent, weekly digest schedule, and staged
              media lifecycle
            </p>
          </div>
        </div>

        <form onSubmit={(e) => void handleSave(e)}>
          <div className={styles.settingsGrid}>
            <div className={styles.field}>
              <label className={styles.label}>Organization Display Name</label>
              <input
                className={styles.input}
                value={name}
                onChange={(e) => setName(e.target.value)}
                disabled={!isAdmin}
                required
              />
            </div>

            <div className={styles.field}>
              <label className={styles.label}>Tenant Slug</label>
              <input
                className={styles.input}
                value={slug}
                onChange={(e) => setSlug(e.target.value)}
                disabled={!isAdmin}
                required
              />
            </div>

            <div className={styles.field}>
              <label className={styles.label}>Custom CNAME Domain</label>
              <input
                className={styles.input}
                value={customDomain}
                onChange={(e) => setCustomDomain(e.target.value)}
                placeholder="studio.yourdomain.com"
                disabled={!isAdmin}
              />
            </div>

            <div className={styles.field}>
              <label className={styles.label}>Primary Brand Accent</label>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <input
                  type="color"
                  className={styles.colorInput}
                  value={primaryColor}
                  onChange={(e) => setPrimaryColor(e.target.value)}
                  disabled={!isAdmin}
                />
                <span style={{ fontFamily: 'var(--font-mono)', fontSize: 13 }}>
                  {primaryColor}
                </span>
              </div>
            </div>

            <div className={styles.field}>
              <label className={styles.label}>Automated Weekly Report Day</label>
              <select
                className={styles.select}
                value={weeklyReportDay}
                onChange={(e) =>
                  setWeeklyReportDay(e.target.value as Workspace['weeklyReportDay'])
                }
                disabled={!isAdmin}
              >
                {['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'].map(
                  (d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  )
                )}
              </select>
            </div>

            <div className={styles.field}>
              <label className={styles.label}>Weekly Report Recipient Email</label>
              <input
                type="email"
                className={styles.input}
                value={weeklyReportEmail}
                onChange={(e) => setWeeklyReportEmail(e.target.value)}
                disabled={!isAdmin}
              />
            </div>

            <div className={styles.field}>
              <label className={styles.label}>Staged Media Auto-Purge (Days After Publish)</label>
              <input
                type="number"
                min={1}
                max={90}
                className={styles.input}
                value={autoCleanupDays}
                onChange={(e) => setAutoCleanupDays(Number(e.target.value))}
                disabled={!isAdmin}
              />
            </div>
          </div>

          {savedMsg && (
            <div
              style={{
                marginTop: 14,
                padding: '10px 14px',
                borderRadius: 8,
                backgroundColor: 'var(--status-success-bg)',
                color: 'var(--status-success)',
                fontSize: 13,
              }}
            >
              {savedMsg}
            </div>
          )}

          {isAdmin ? (
            <div style={{ marginTop: 18 }}>
              <button type="submit" className={styles.btnPrimary} disabled={saving}>
                {saving ? 'Saving Settings...' : 'Save White-Label Settings'}
              </button>
            </div>
          ) : (
            <div className={styles.restrictedNote} style={{ marginTop: 16 }}>
              White-label branding and automated storage lifecycle policies are Admin-only.
            </div>
          )}
        </form>
      </section>

      <section className={styles.card}>
        <div className={styles.cardHeader}>
          <div>
            <h2 className={styles.cardTitle}>Immutable Editorial &amp; Publishing Audit Log</h2>
            <p className={styles.cardSub}>
              Every status change, schedule lock, role adjustment, and channel connection
            </p>
          </div>
        </div>

        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
            <thead>
              <tr style={{ borderBottom: '1px solid var(--border-hairline)', color: 'var(--text-muted)' }}>
                <th style={{ textAlign: 'left', padding: '10px 12px' }}>Actor</th>
                <th style={{ textAlign: 'left', padding: '10px 12px' }}>Role</th>
                <th style={{ textAlign: 'left', padding: '10px 12px' }}>Action</th>
                <th style={{ textAlign: 'left', padding: '10px 12px' }}>Details</th>
              </tr>
            </thead>
            <tbody>
              {auditLogs.map((log) => (
                <tr key={log.id} style={{ borderBottom: '1px solid var(--border-hairline)' }}>
                  <td style={{ padding: '10px 12px', fontWeight: 600 }}>{log.actorName}</td>
                  <td style={{ padding: '10px 12px', color: 'var(--text-muted)' }}>
                    {log.actorRole}
                  </td>
                  <td
                    style={{
                      padding: '10px 12px',
                      fontFamily: 'var(--font-mono)',
                      fontSize: 12,
                    }}
                  >
                    {log.action}
                  </td>
                  <td style={{ padding: '10px 12px', color: 'var(--text-secondary)' }}>
                    {log.postTitle ? `${log.postTitle} — ` : ''}
                    {log.details}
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
