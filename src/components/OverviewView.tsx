import React, { useMemo, useState } from 'react';
import {
  AnalyticsSnapshot,
  ContentPost,
  SocialAccount,
  SocialPlatform,
  WorkspaceMember,
} from '../types/cms';
import { formatCompactNumber, getRoleLabel, getStatusLabel } from '../utils/rbac';
import styles from '../styles/OverviewAnalytics.module.css';

interface OverviewViewProps {
  posts: ContentPost[];
  snapshots: AnalyticsSnapshot[];
  accounts: SocialAccount[];
  members: WorkspaceMember[];
  onOpenPost: (post: ContentPost) => void;
  onNavigateTab: (tab: 'planner' | 'review' | 'analytics') => void;
}

const PLATFORM_SERIES: { key: SocialPlatform; label: string; color: string }[] = [
  { key: 'youtube', label: 'YouTube', color: '#dc2626' },
  { key: 'facebook', label: 'Facebook', color: '#2563eb' },
  { key: 'instagram', label: 'Instagram', color: '#d97706' },
  { key: 'linkedin', label: 'LinkedIn', color: '#0f766e' },
];

function getStatusColor(status: ContentPost['status']): string {
  switch (status) {
    case 'published':
    case 'approved':
      return '#16a34a';
    case 'scheduled':
    case 'publishing':
      return '#2563eb';
    case 'pending_review':
    case 'changes_requested':
      return '#d97706';
    case 'failed':
      return '#dc2626';
    default:
      return '#64748b';
  }
}

export const OverviewView: React.FC<OverviewViewProps> = ({
  posts,
  snapshots,
  accounts,
  members,
  onOpenPost,
  onNavigateTab,
}) => {
  const [rangeDays, setRangeDays] = useState<7 | 14>(14);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [visiblePlatforms, setVisiblePlatforms] = useState<Record<SocialPlatform, boolean>>({
    youtube: true,
    facebook: true,
    instagram: true,
    linkedin: true,
  });

  const visibleSnaps = useMemo(() => {
    const sorted = [...snapshots].sort((a, b) => a.date.localeCompare(b.date));
    return sorted.slice(-rangeDays);
  }, [snapshots, rangeDays]);

  const kpis = useMemo(() => {
    const snapViews = visibleSnaps.reduce(
      (sum, s) => sum + s.facebookViews + s.youtubeViews + s.instagramViews + s.linkedinViews,
      0
    );
    const livePostViews = posts.reduce((sum, p) => sum + (p.metricsViews || 0), 0);
    const totalReach = snapViews + livePostViews;

    const avgEngagement =
      visibleSnaps.length > 0
        ? (
            visibleSnaps.reduce((sum, s) => sum + s.engagementRate, 0) / visibleSnaps.length
          ).toFixed(1)
        : '0.0';

    const scheduledCount = posts.filter((p) => p.status === 'scheduled').length;
    const reviewCount = posts.filter(
      (p) => p.status === 'pending_review' || p.status === 'changes_requested'
    ).length;

    const avgOnTime =
      visibleSnaps.length > 0
        ? (visibleSnaps.reduce((sum, s) => sum + s.onTimeRate, 0) / visibleSnaps.length).toFixed(1)
        : '98.0';

    return { totalReach, avgEngagement, scheduledCount, reviewCount, avgOnTime };
  }, [visibleSnaps, posts]);

  const chartGeometry = useMemo(() => {
    const width = 760;
    const height = 250;
    const padLeft = 48;
    const padRight = 20;
    const padTop = 20;
    const padBottom = 34;
    const innerW = width - padLeft - padRight;
    const innerH = height - padTop - padBottom;

    let maxVal = 10000;
    for (const s of visibleSnaps) {
      if (visiblePlatforms.youtube) maxVal = Math.max(maxVal, s.youtubeViews);
      if (visiblePlatforms.facebook) maxVal = Math.max(maxVal, s.facebookViews);
      if (visiblePlatforms.instagram) maxVal = Math.max(maxVal, s.instagramViews);
      if (visiblePlatforms.linkedin) maxVal = Math.max(maxVal, s.linkedinViews);
    }
    maxVal = Math.ceil(maxVal / 5000) * 5000;

    const count = Math.max(1, visibleSnaps.length);
    const xAt = (i: number) =>
      count === 1 ? padLeft + innerW / 2 : padLeft + (i / (count - 1)) * innerW;
    const yAt = (val: number) => padTop + innerH - (val / maxVal) * innerH;

    const getVal = (s: AnalyticsSnapshot, p: SocialPlatform) => {
      if (p === 'youtube') return s.youtubeViews;
      if (p === 'facebook') return s.facebookViews;
      if (p === 'instagram') return s.instagramViews;
      return s.linkedinViews;
    };

    const paths = PLATFORM_SERIES.map((series) => {
      if (!visiblePlatforms[series.key] || visibleSnaps.length === 0) {
        return { ...series, d: '', points: [] as { x: number; y: number; val: number }[] };
      }
      const points = visibleSnaps.map((s, idx) => {
        const val = getVal(s, series.key);
        return { x: xAt(idx), y: yAt(val), val };
      });
      const d = points
        .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`)
        .join(' ');
      return { ...series, d, points };
    });

    const yTicks = [0, 0.25, 0.5, 0.75, 1].map((ratio) => ({
      val: Math.round(maxVal * ratio),
      y: yAt(maxVal * ratio),
    }));

    return { width, height, padLeft, padRight, padTop, padBottom, xAt, paths, yTicks };
  }, [visibleSnaps, visiblePlatforms]);

  const upcomingPosts = useMemo(() => {
    return [...posts]
      .filter((p) => p.status !== 'published')
      .sort((a, b) => (a.scheduledFor || '9999').localeCompare(b.scheduledFor || '9999'))
      .slice(0, 6);
  }, [posts]);

  const hoveredSnap =
    hoverIdx !== null && visibleSnaps[hoverIdx] ? visibleSnaps[hoverIdx] : null;

  return (
    <div className={styles.sectionStack}>
      <section className={styles.kpiGrid} aria-label="Workspace key metrics">
        <article className={styles.kpiCard}>
          <span className={styles.kpiLabel}>Multi-Platform Reach ({rangeDays}D)</span>
          <span className={styles.kpiValue}>{formatCompactNumber(kpis.totalReach)}</span>
          <div className={styles.kpiMeta}>
            <span className={styles.kpiPositive}>+14.8%</span>
            <span>vs previous {rangeDays} days</span>
          </div>
        </article>

        <article className={styles.kpiCard}>
          <span className={styles.kpiLabel}>Weighted Engagement Rate</span>
          <span className={styles.kpiValue}>{kpis.avgEngagement}%</span>
          <div className={styles.kpiMeta}>
            <span className={styles.kpiPositive}>+0.6 pts</span>
            <span>across {accounts.length} active destinations</span>
          </div>
        </article>

        <article className={styles.kpiCard}>
          <span className={styles.kpiLabel}>Scheduled &amp; Review Queue</span>
          <span className={styles.kpiValue}>
            {kpis.scheduledCount} / {kpis.reviewCount}
          </span>
          <div className={styles.kpiMeta}>
            <span>{kpis.scheduledCount} scheduled</span>
            <span aria-hidden="true">·</span>
            <span>{kpis.reviewCount} awaiting action</span>
          </div>
        </article>

        <article className={styles.kpiCard}>
          <span className={styles.kpiLabel}>On-Time Distribution SLA</span>
          <span className={styles.kpiValue}>{kpis.avgOnTime}%</span>
          <div className={styles.kpiMeta}>
            <span className={styles.kpiPositive}>Nominal</span>
            <span>UTC scheduler drift &lt; 15s</span>
          </div>
        </article>
      </section>

      <section className={styles.panelCard}>
        <div className={styles.panelHeader}>
          <div>
            <h2 className={styles.panelTitle}>Cross-Platform Reach Velocity</h2>
            <p className={styles.panelSub}>
              Daily synchronized impressions across connected YouTube, Facebook, Instagram, and
              LinkedIn channels
            </p>
          </div>
          <div className={styles.legendBar}>
            {PLATFORM_SERIES.map((series) => (
              <button
                key={series.key}
                type="button"
                className={`${styles.legendToggle} ${
                  !visiblePlatforms[series.key] ? styles.legendToggleMuted : ''
                }`}
                onClick={() =>
                  setVisiblePlatforms((prev) => ({
                    ...prev,
                    [series.key]: !prev[series.key],
                  }))
                }
              >
                <span
                  className={styles.legendSwatch}
                  style={{ backgroundColor: series.color }}
                />
                {series.label}
              </button>
            ))}

            <button
              type="button"
              className={styles.legendToggle}
              onClick={() => setRangeDays(rangeDays === 14 ? 7 : 14)}
            >
              Window: {rangeDays}D
            </button>
          </div>
        </div>

        <div className={styles.chartStage}>
          <svg
            viewBox={`0 0 ${chartGeometry.width} ${chartGeometry.height}`}
            className={styles.chartSvg}
            onMouseLeave={() => setHoverIdx(null)}
            role="img"
            aria-label="Cross-platform daily reach line chart"
          >
            {chartGeometry.yTicks.map((tick) => (
              <g key={tick.val}>
                <line
                  x1={chartGeometry.padLeft}
                  x2={chartGeometry.width - chartGeometry.padRight}
                  y1={tick.y}
                  y2={tick.y}
                  stroke="#e2e8f0"
                  strokeDasharray="3 3"
                />
                <text
                  x={chartGeometry.padLeft - 8}
                  y={tick.y + 4}
                  textAnchor="end"
                  fontSize="11"
                  fontFamily="var(--font-mono)"
                  fill="#64748b"
                >
                  {formatCompactNumber(tick.val)}
                </text>
              </g>
            ))}

            {visibleSnaps.map((snap, i) => {
              const x = chartGeometry.xAt(i);
              const showLabel = rangeDays === 7 || i % 2 === 0 || i === visibleSnaps.length - 1;
              return (
                <g key={snap.id}>
                  {showLabel && (
                    <text
                      x={x}
                      y={chartGeometry.height - 8}
                      textAnchor="middle"
                      fontSize="11"
                      fontFamily="var(--font-mono)"
                      fill="#64748b"
                    >
                      {snap.date.slice(5)}
                    </text>
                  )}
                  <rect
                    x={x - 18}
                    y={chartGeometry.padTop}
                    width={36}
                    height={chartGeometry.height - chartGeometry.padTop - chartGeometry.padBottom}
                    fill="transparent"
                    onMouseEnter={() => setHoverIdx(i)}
                  />
                </g>
              );
            })}

            {hoverIdx !== null && visibleSnaps[hoverIdx] && (
              <line
                x1={chartGeometry.xAt(hoverIdx)}
                x2={chartGeometry.xAt(hoverIdx)}
                y1={chartGeometry.padTop}
                y2={chartGeometry.height - chartGeometry.padBottom}
                stroke="#94a3b8"
                strokeWidth="1"
              />
            )}

            {chartGeometry.paths.map(
              (series) =>
                series.d && (
                  <g key={series.key}>
                    <path
                      d={series.d}
                      fill="none"
                      stroke={series.color}
                      strokeWidth="2.4"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                    {series.points.map((pt, idx) => (
                      <circle
                        key={`${series.key}_${idx}`}
                        cx={pt.x}
                        cy={pt.y}
                        r={hoverIdx === idx ? 4.5 : 2.5}
                        fill={series.color}
                      />
                    ))}
                  </g>
                )
            )}
          </svg>

          {hoveredSnap && (
            <div className={styles.tooltipCard}>
              <div style={{ fontWeight: 700, marginBottom: 4 }}>{hoveredSnap.date}</div>
              {visiblePlatforms.youtube && (
                <div className={styles.tooltipRow}>
                  <span>YouTube</span>
                  <span>{hoveredSnap.youtubeViews.toLocaleString()}</span>
                </div>
              )}
              {visiblePlatforms.facebook && (
                <div className={styles.tooltipRow}>
                  <span>Facebook</span>
                  <span>{hoveredSnap.facebookViews.toLocaleString()}</span>
                </div>
              )}
              {visiblePlatforms.instagram && (
                <div className={styles.tooltipRow}>
                  <span>Instagram</span>
                  <span>{hoveredSnap.instagramViews.toLocaleString()}</span>
                </div>
              )}
              {visiblePlatforms.linkedin && (
                <div className={styles.tooltipRow}>
                  <span>LinkedIn</span>
                  <span>{hoveredSnap.linkedinViews.toLocaleString()}</span>
                </div>
              )}
              <div
                className={styles.tooltipRow}
                style={{ borderTop: '1px solid rgba(255,255,255,0.16)', paddingTop: 4 }}
              >
                <span>Engagement</span>
                <span>{hoveredSnap.engagementRate}%</span>
              </div>
            </div>
          )}
        </div>
      </section>

      <div className={styles.splitGrid}>
        <section className={styles.panelCard}>
          <div className={styles.panelHeader}>
            <div>
              <h2 className={styles.panelTitle}>Active Pipeline &amp; Upcoming Drops</h2>
              <p className={styles.panelSub}>
                Click any item to inspect media staging, captions, or editorial state
              </p>
            </div>
            <button
              type="button"
              className={styles.legendToggle}
              onClick={() => onNavigateTab('planner')}
            >
              Open Calendar Planner
            </button>
          </div>

          <div className={styles.tableWrap}>
            <table className={styles.dataTable}>
              <thead>
                <tr>
                  <th>Content Title</th>
                  <th>Status</th>
                  <th>Author</th>
                  <th className={styles.numCol}>Target UTC</th>
                </tr>
              </thead>
              <tbody>
                {upcomingPosts.length === 0 ? (
                  <tr>
                    <td colSpan={4} style={{ textAlign: 'center', color: '#64748b', padding: 24 }}>
                      All active posts are published. Create a new post to schedule upcoming drops.
                    </td>
                  </tr>
                ) : (
                  upcomingPosts.map((post) => (
                    <tr
                      key={post.id}
                      className={styles.clickableRow}
                      onClick={() => onOpenPost(post)}
                    >
                      <td>
                        <div className={styles.postTitleCell}>{post.title}</div>
                        <div className={styles.subLine}>
                          {post.targetPlatforms.join(' · ')}
                        </div>
                      </td>
                      <td>
                        <span className={styles.statusText}>
                          <span
                            className={styles.statusDot}
                            style={{ backgroundColor: getStatusColor(post.status) }}
                          />
                          {getStatusLabel(post.status)}
                        </span>
                      </td>
                      <td>{post.authorName}</td>
                      <td className={styles.numCol}>
                        {post.scheduledFor ? post.scheduledFor.slice(0, 10) : 'Unscheduled'}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>

        <section className={styles.panelCard}>
          <div className={styles.panelHeader}>
            <div>
              <h2 className={styles.panelTitle}>Channel Health &amp; Team SLA</h2>
              <p className={styles.panelSub}>Connected token state &amp; editorial throughput</p>
            </div>
            <button
              type="button"
              className={styles.legendToggle}
              onClick={() => onNavigateTab('analytics')}
            >
              Weekly Reports
            </button>
          </div>

          <div className={styles.channelList}>
            {accounts.map((acc) => (
              <div key={acc.id} className={styles.channelRow}>
                <div>
                  <div className={styles.channelName}>{acc.accountName}</div>
                  <div className={styles.channelMeta}>
                    {acc.platform} · {acc.handle} · {formatCompactNumber(acc.followersCount)}{' '}
                    followers
                  </div>
                </div>
                <span className={styles.statusText}>
                  <span
                    className={styles.statusDot}
                    style={{
                      backgroundColor:
                        acc.status === 'active'
                          ? '#16a34a'
                          : acc.status === 'expiring'
                            ? '#d97706'
                            : '#dc2626',
                    }}
                  />
                  {acc.status === 'active'
                    ? 'Synced'
                    : acc.status === 'expiring'
                      ? 'Expiring'
                      : 'Expired'}
                </span>
              </div>
            ))}
          </div>

          <div
            style={{
              marginTop: 18,
              paddingTop: 16,
              borderTop: '1px solid var(--border-hairline)',
              display: 'flex',
              flexDirection: 'column',
              gap: 8,
            }}
          >
            {members.slice(0, 3).map((m) => (
              <div
                key={m.uid}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  fontSize: 13,
                }}
              >
                <span>
                  <strong>{m.displayName}</strong> · {getRoleLabel(m.role)}
                </span>
                <span className="tabular-nums" style={{ color: 'var(--text-muted)' }}>
                  {m.postsSubmitted} submitted · {m.avgTurnaroundHours}h SLA
                </span>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
};
