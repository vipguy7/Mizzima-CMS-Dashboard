import React, { useMemo, useState } from 'react';
import { Download, FileBarChart } from 'lucide-react';
import {
  AnalyticsSnapshot,
  ContentPost,
  MemberRole,
  WeeklyReport,
  Workspace,
  WorkspaceMember,
} from '../types/cms';
import { canReviewOrSchedule, formatCompactNumber, getRoleLabel } from '../utils/rbac';
import { exportReportCsv, generateLiveWeeklyReport } from '../services/workspaceService';
import styles from '../styles/OverviewAnalytics.module.css';

interface AnalyticsReportsViewProps {
  workspace: Workspace;
  posts: ContentPost[];
  snapshots: AnalyticsSnapshot[];
  reports: WeeklyReport[];
  members: WorkspaceMember[];
  effectiveRole: MemberRole;
  currentUid: string;
  currentDisplayName: string;
}

export const AnalyticsReportsView: React.FC<AnalyticsReportsViewProps> = ({
  workspace,
  posts,
  snapshots,
  reports,
  members,
  effectiveRole,
  currentUid,
  currentDisplayName,
}) => {
  const [generating, setGenerating] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const recentSnapshots = useMemo(() => {
    return [...snapshots].sort((a, b) => a.date.localeCompare(b.date)).slice(-10);
  }, [snapshots]);

  const channelTotals = useMemo(() => {
    const totals = { youtube: 0, facebook: 0, instagram: 0, linkedin: 0 };
    for (const s of snapshots) {
      totals.youtube += s.youtubeViews;
      totals.facebook += s.facebookViews;
      totals.instagram += s.instagramViews;
      totals.linkedin += s.linkedinViews;
    }
    const grand = Math.max(
      1,
      totals.youtube + totals.facebook + totals.instagram + totals.linkedin
    );
    return [
      { label: 'YouTube', value: totals.youtube, pct: Math.round((totals.youtube / grand) * 100), color: '#dc2626' },
      { label: 'Facebook', value: totals.facebook, pct: Math.round((totals.facebook / grand) * 100), color: '#2563eb' },
      { label: 'Instagram', value: totals.instagram, pct: Math.round((totals.instagram / grand) * 100), color: '#d97706' },
      { label: 'LinkedIn', value: totals.linkedin, pct: Math.round((totals.linkedin / grand) * 100), color: '#0f766e' },
    ];
  }, [snapshots]);

  const barMax = useMemo(() => {
    return Math.max(
      1,
      ...recentSnapshots.map((s) => s.facebookViews + s.youtubeViews + s.instagramViews + s.linkedinViews)
    );
  }, [recentSnapshots]);

  const handleCompileWeeklyReport = async () => {
    setGenerating(true);
    setStatusMessage(null);
    try {
      await generateLiveWeeklyReport(
        workspace,
        posts,
        snapshots,
        currentUid,
        currentDisplayName
      );
      setStatusMessage('Weekly executive summary compiled and saved to Firestore.');
    } finally {
      setGenerating(false);
    }
  };

  const handleExportCsv = async (weekLabel: string) => {
    setExporting(true);
    setStatusMessage(null);
    try {
      await exportReportCsv(workspace.name, weekLabel, posts);
      setStatusMessage('CSV distribution report downloaded.');
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : 'Export failed.');
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className={styles.sectionStack}>
      <div className={styles.splitGrid}>
        <section className={styles.panelCard}>
          <div className={styles.panelHeader}>
            <div>
              <h2 className={styles.panelTitle}>Daily Multi-Channel Volume</h2>
              <p className={styles.panelSub}>
                Combined daily views and publishing cadence across the last 10 days
              </p>
            </div>
          </div>

          <div className={styles.chartStage}>
            <svg viewBox="0 0 640 220" className={styles.chartSvg} role="img" aria-label="Daily multi-channel volume bar chart">
              {recentSnapshots.map((s, idx) => {
                const total = s.youtubeViews + s.facebookViews + s.instagramViews + s.linkedinViews;
                const barW = 34;
                const gap = 22;
                const x = 44 + idx * (barW + gap);
                const maxH = 155;
                const h = (total / barMax) * maxH;
                const y = 180 - h;
                return (
                  <g key={s.id}>
                    <rect
                      x={x}
                      y={y}
                      width={barW}
                      height={h}
                      rx={4}
                      fill="var(--brand-primary)"
                      opacity="0.88"
                    />
                    <text
                      x={x + barW / 2}
                      y={y - 6}
                      textAnchor="middle"
                      fontSize="10"
                      fontFamily="var(--font-mono)"
                      fill="#475569"
                    >
                      {formatCompactNumber(total)}
                    </text>
                    <text
                      x={x + barW / 2}
                      y={198}
                      textAnchor="middle"
                      fontSize="10"
                      fontFamily="var(--font-mono)"
                      fill="#64748b"
                    >
                      {s.date.slice(5)}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        </section>

        <section className={styles.panelCard}>
          <div className={styles.panelHeader}>
            <div>
              <h2 className={styles.panelTitle}>Platform Share Breakdown</h2>
              <p className={styles.panelSub}>Cumulative reach share by destination</p>
            </div>
          </div>

          <div className={styles.channelList}>
            {channelTotals.map((ch) => (
              <div key={ch.label} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
                  <span style={{ fontWeight: 600 }}>{ch.label}</span>
                  <span className="tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                    {formatCompactNumber(ch.value)} ({ch.pct}%)
                  </span>
                </div>
                <div
                  style={{
                    height: 8,
                    borderRadius: 4,
                    backgroundColor: '#f1f5f9',
                    overflow: 'hidden',
                  }}
                >
                  <div
                    style={{
                      width: `${ch.pct}%`,
                      height: '100%',
                      backgroundColor: ch.color,
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      <section className={styles.panelCard}>
        <div className={styles.panelHeader}>
          <div>
            <h2 className={styles.panelTitle}>Team Accountability &amp; Turnaround SLA</h2>
            <p className={styles.panelSub}>
              Track submission velocity, editorial approvals, and average review response times
            </p>
          </div>
        </div>

        <div className={styles.tableWrap}>
          <table className={styles.dataTable}>
            <thead>
              <tr>
                <th>Team Member</th>
                <th>Role</th>
                <th className={styles.numCol}>Posts Submitted</th>
                <th className={styles.numCol}>Posts Approved</th>
                <th className={styles.numCol}>Avg SLA Turnaround</th>
              </tr>
            </thead>
            <tbody>
              {members.map((member) => (
                <tr key={member.uid}>
                  <td>
                    <div style={{ fontWeight: 600 }}>{member.displayName}</div>
                    <div className={styles.subLine}>{member.title || 'Contributor'}</div>
                  </td>
                  <td>{getRoleLabel(member.role)}</td>
                  <td className={styles.numCol}>{member.postsSubmitted}</td>
                  <td className={styles.numCol}>{member.postsApproved}</td>
                  <td className={styles.numCol}>{member.avgTurnaroundHours}h</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className={styles.panelCard}>
        <div className={styles.panelHeader}>
          <div>
            <h2 className={styles.panelTitle}>Automated Weekly Distribution Reports</h2>
            <p className={styles.panelSub}>
              Scheduled every {workspace.weeklyReportDay} to{' '}
              {workspace.weeklyReportEmail || 'workspace admins'}
            </p>
          </div>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button
              type="button"
              className={styles.legendToggle}
              disabled={exporting}
              onClick={() =>
                void handleExportCsv(reports[0]?.weekLabel || 'Current Period')
              }
            >
              <Download size={14} />
              {exporting ? 'Exporting CSV...' : 'Download CSV'}
            </button>

            {canReviewOrSchedule(effectiveRole) && (
              <button
                type="button"
                className={styles.legendToggle}
                style={{
                  backgroundColor: 'var(--brand-primary)',
                  color: '#ffffff',
                  borderColor: 'var(--brand-primary)',
                }}
                disabled={generating}
                onClick={() => void handleCompileWeeklyReport()}
              >
                <FileBarChart size={14} />
                {generating ? 'Compiling...' : 'Compile Weekly Report'}
              </button>
            )}
          </div>
        </div>

        {statusMessage && (
          <div
            style={{
              marginBottom: 16,
              padding: '10px 14px',
              borderRadius: 8,
              backgroundColor: 'var(--status-success-bg)',
              color: 'var(--status-success)',
              fontSize: 13,
            }}
          >
            {statusMessage}
          </div>
        )}

        <div className={styles.reportGrid}>
          {reports.map((rep) => (
            <article key={rep.id} className={styles.reportCard}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10 }}>
                <strong style={{ fontSize: 15 }}>{rep.weekLabel}</strong>
                <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                  Top: {rep.topPlatform}
                </span>
              </div>
              <p style={{ margin: 0, fontSize: 13, lineHeight: 1.55, color: 'var(--text-secondary)' }}>
                {rep.summaryNotes}
              </p>
              <div className={styles.reportMetrics}>
                <div>
                  <div className={styles.miniLabel}>Total Reach</div>
                  <div className={styles.miniVal}>{formatCompactNumber(rep.totalReach)}</div>
                </div>
                <div>
                  <div className={styles.miniLabel}>Engagement</div>
                  <div className={styles.miniVal}>{rep.avgEngagementRate}%</div>
                </div>
                <div>
                  <div className={styles.miniLabel}>On-Time SLA</div>
                  <div className={styles.miniVal}>{rep.onTimePercent}%</div>
                </div>
              </div>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
};
