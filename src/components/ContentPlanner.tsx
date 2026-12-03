import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, GripVertical, Plus } from 'lucide-react';
import { ContentPost, MemberRole, PostStatus, SocialPlatform } from '../types/cms';
import { canDragPostToStatus, getStatusLabel } from '../utils/rbac';
import styles from '../styles/ContentPlanner.module.css';

interface ContentPlannerProps {
  posts: ContentPost[];
  effectiveRole: MemberRole;
  currentUid: string;
  onRescheduleDate: (post: ContentPost, targetDateIso: string) => Promise<void>;
  onMoveStatus: (post: ContentPost, nextStatus: PostStatus) => Promise<void>;
  onOpenPost: (post: ContentPost) => void;
  onCreateAtDate: (dateIso: string) => void;
}

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

const KANBAN_COLUMNS: { status: PostStatus; label: string }[] = [
  { status: 'draft', label: 'Drafts' },
  { status: 'pending_review', label: 'Needs Review' },
  { status: 'changes_requested', label: 'Changes Requested' },
  { status: 'approved', label: 'Approved' },
  { status: 'scheduled', label: 'Scheduled' },
];

function toIsoDate(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export const ContentPlanner: React.FC<ContentPlannerProps> = ({
  posts,
  effectiveRole,
  currentUid,
  onRescheduleDate,
  onMoveStatus,
  onOpenPost,
  onCreateAtDate,
}) => {
  const [plannerMode, setPlannerMode] = useState<'calendar' | 'board'>('calendar');
  const [calendarScale, setCalendarScale] = useState<'month' | 'week'>('month');
  const [cursorDate, setCursorDate] = useState<Date>(() => new Date());
  const [platformFilter, setPlatformFilter] = useState<'all' | SocialPlatform>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [draggedPostId, setDraggedPostId] = useState<string | null>(null);
  const [dragOverTarget, setDragOverTarget] = useState<string | null>(null);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);

  const todayIso = useMemo(() => toIsoDate(new Date()), []);

  const filteredPosts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return posts.filter((p) => {
      if (platformFilter !== 'all' && !p.targetPlatforms.includes(platformFilter)) {
        return false;
      }
      if (
        q &&
        !p.title.toLowerCase().includes(q) &&
        !p.authorName.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [posts, platformFilter, searchQuery]);

  const calendarDays = useMemo(() => {
    const year = cursorDate.getUTCFullYear();
    const month = cursorDate.getUTCMonth();

    if (calendarScale === 'week') {
      const ref = new Date(Date.UTC(year, month, cursorDate.getUTCDate()));
      const dayOfWeek = (ref.getUTCDay() + 6) % 7; // Monday = 0
      const monday = new Date(ref);
      monday.setUTCDate(ref.getUTCDate() - dayOfWeek);
      return Array.from({ length: 7 }, (_, i) => {
        const d = new Date(monday);
        d.setUTCDate(monday.getUTCDate() + i);
        return {
          iso: toIsoDate(d),
          dayNum: d.getUTCDate(),
          inCurrentMonth: d.getUTCMonth() === month,
        };
      });
    }

    const firstOfMonth = new Date(Date.UTC(year, month, 1));
    const startOffset = (firstOfMonth.getUTCDay() + 6) % 7;
    const gridStart = new Date(Date.UTC(year, month, 1 - startOffset));
    return Array.from({ length: 35 }, (_, i) => {
      const d = new Date(gridStart);
      d.setUTCDate(gridStart.getUTCDate() + i);
      return {
        iso: toIsoDate(d),
        dayNum: d.getUTCDate(),
        inCurrentMonth: d.getUTCMonth() === month,
      };
    });
  }, [cursorDate, calendarScale]);

  const postsByDate = useMemo(() => {
    const map = new Map<string, ContentPost[]>();
    for (const p of filteredPosts) {
      const dateStr = (p.scheduledFor || p.publishedAt || '').slice(0, 10);
      if (!dateStr) continue;
      const arr = map.get(dateStr) || [];
      arr.push(p);
      map.set(dateStr, arr);
    }
    return map;
  }, [filteredPosts]);

  const unscheduledQueue = useMemo(() => {
    return filteredPosts.filter(
      (p) => !p.scheduledFor && p.status !== 'published'
    );
  }, [filteredPosts]);

  const handleShiftCursor = (delta: number) => {
    const next = new Date(cursorDate);
    if (calendarScale === 'week') {
      next.setUTCDate(next.getUTCDate() + delta * 7);
    } else {
      next.setUTCMonth(next.getUTCMonth() + delta);
    }
    setCursorDate(next);
  };

  const handleDropOnDate = async (dateIso: string, e: React.DragEvent) => {
    e.preventDefault();
    setDragOverTarget(null);
    const id = e.dataTransfer.getData('text/plain') || draggedPostId;
    setDraggedPostId(null);
    const post = posts.find((p) => p.id === id);
    if (!post) return;

    if (effectiveRole === 'content_uploader') {
      setFeedbackMsg(
        'Content Uploaders cannot schedule calendar dates directly. Submit for Managing Editor approval.'
      );
      window.setTimeout(() => setFeedbackMsg(null), 4000);
      return;
    }
    if (post.status === 'published') {
      setFeedbackMsg('Already-published posts cannot be moved to another date.');
      window.setTimeout(() => setFeedbackMsg(null), 3500);
      return;
    }

    setFeedbackMsg(null);
    await onRescheduleDate(post, dateIso);
  };

  const handleDropOnKanban = async (targetStatus: PostStatus, e: React.DragEvent) => {
    e.preventDefault();
    setDragOverTarget(null);
    const id = e.dataTransfer.getData('text/plain') || draggedPostId;
    setDraggedPostId(null);
    const post = posts.find((p) => p.id === id);
    if (!post || post.status === targetStatus) return;

    if (!canDragPostToStatus(effectiveRole, post, targetStatus, currentUid)) {
      setFeedbackMsg(
        `Role "${effectiveRole.replace('_', ' ')}" cannot transition this post to ${getStatusLabel(
          targetStatus
        )}.`
      );
      window.setTimeout(() => setFeedbackMsg(null), 4000);
      return;
    }

    setFeedbackMsg(null);
    await onMoveStatus(post, targetStatus);
  };

  const monthLabel = cursorDate.toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });

  return (
    <div className={styles.plannerWrap}>
      <div className={styles.controlBar}>
        <div className={styles.controlGroup}>
          <div style={{ display: 'inline-flex', gap: 4, background: '#f1f5f9', padding: 3, borderRadius: 8 }}>
            <button
              type="button"
              className={styles.navBtn}
              style={{
                border: 'none',
                background: plannerMode === 'calendar' ? '#ffffff' : 'transparent',
              }}
              onClick={() => setPlannerMode('calendar')}
            >
              Calendar View
            </button>
            <button
              type="button"
              className={styles.navBtn}
              style={{
                border: 'none',
                background: plannerMode === 'board' ? '#ffffff' : 'transparent',
              }}
              onClick={() => setPlannerMode('board')}
            >
              Workflow Board
            </button>
          </div>

          {plannerMode === 'calendar' && (
            <>
              <button
                type="button"
                className={styles.navBtn}
                onClick={() =>
                  setCalendarScale(calendarScale === 'month' ? 'week' : 'month')
                }
              >
                {calendarScale === 'month' ? 'Month Grid' : 'Week Grid'}
              </button>
              <button
                type="button"
                className={styles.navBtn}
                onClick={() => handleShiftCursor(-1)}
                aria-label="Previous period"
              >
                <ChevronLeft size={15} />
              </button>
              <span className={styles.monthTitle}>{monthLabel}</span>
              <button
                type="button"
                className={styles.navBtn}
                onClick={() => handleShiftCursor(1)}
                aria-label="Next period"
              >
                <ChevronRight size={15} />
              </button>
              <button
                type="button"
                className={styles.navBtn}
                onClick={() => setCursorDate(new Date())}
              >
                Today
              </button>
            </>
          )}
        </div>

        <div className={styles.controlGroup}>
          <input
            type="search"
            className={styles.searchInput}
            placeholder="Filter posts or authors..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            aria-label="Filter calendar posts"
          />
          <select
            className={styles.navBtn}
            value={platformFilter}
            onChange={(e) => setPlatformFilter(e.target.value as 'all' | SocialPlatform)}
            aria-label="Filter by social platform"
          >
            <option value="all">All Platforms</option>
            <option value="youtube">YouTube</option>
            <option value="facebook">Facebook</option>
            <option value="instagram">Instagram</option>
            <option value="linkedin">LinkedIn</option>
          </select>
        </div>
      </div>

      {feedbackMsg && <div className={styles.feedbackBanner}>{feedbackMsg}</div>}

      {plannerMode === 'calendar' ? (
        <div className={styles.calendarSplit}>
          <div className={styles.calendarCard}>
            <div className={styles.weekdaysRow}>
              {WEEKDAYS.map((day) => (
                <div key={day} className={styles.weekdayCell}>
                  {day}
                </div>
              ))}
            </div>
            <div className={styles.daysGrid}>
              {calendarDays.map((cell) => {
                const dayPosts = postsByDate.get(cell.iso) || [];
                const isToday = cell.iso === todayIso;
                const isDragOver = dragOverTarget === cell.iso;

                return (
                  <div
                    key={cell.iso}
                    className={`${styles.dayCell} ${
                      !cell.inCurrentMonth ? styles.dayCellOutside : ''
                    } ${isToday ? styles.dayCellToday : ''} ${
                      isDragOver ? styles.dayCellDragOver : ''
                    }`}
                    onDragOver={(e) => {
                      e.preventDefault();
                      if (dragOverTarget !== cell.iso) setDragOverTarget(cell.iso);
                    }}
                    onDragLeave={() => {
                      if (dragOverTarget === cell.iso) setDragOverTarget(null);
                    }}
                    onDrop={(e) => void handleDropOnDate(cell.iso, e)}
                  >
                    <div className={styles.dayHeader}>
                      <span className={isToday ? styles.dayNumberToday : ''}>
                        {cell.dayNum}
                      </span>
                      <button
                        type="button"
                        className={styles.quickAddBtn}
                        title={`Schedule post on ${cell.iso}`}
                        onClick={() => onCreateAtDate(cell.iso)}
                      >
                        <Plus size={13} />
                      </button>
                    </div>

                    {dayPosts.map((post) => {
                      const canDrag =
                        effectiveRole !== 'content_uploader' && post.status !== 'published';
                      return (
                        <div
                          key={post.id}
                          draggable={canDrag}
                          onDragStart={(e) => {
                            e.dataTransfer.setData('text/plain', post.id);
                            setDraggedPostId(post.id);
                          }}
                          onDragEnd={() => {
                            setDraggedPostId(null);
                            setDragOverTarget(null);
                          }}
                          onClick={() => onOpenPost(post)}
                          className={`${styles.postChip} ${
                            canDrag ? styles.postChipDraggable : ''
                          }`}
                          title={`${post.title} (${getStatusLabel(post.status)})`}
                        >
                          <div className={styles.chipTitle}>{post.title}</div>
                          <div className={styles.chipMeta}>
                            <span>{getStatusLabel(post.status)}</span>
                            <span>{post.targetPlatforms.map((p) => p[0].toUpperCase()).join('/')}</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          </div>

          <aside className={styles.queueDrawer}>
            <h3 className={styles.queueTitle}>Unscheduled Queue</h3>
            <p className={styles.queueHint}>
              Drag approved items onto any calendar date to lock cross-platform UTC scheduling.
            </p>
            {unscheduledQueue.length === 0 ? (
              <div style={{ fontSize: 13, color: 'var(--text-muted)', padding: '14px 0' }}>
                No unscheduled posts waiting. Create or approve a post to stage it here.
              </div>
            ) : (
              unscheduledQueue.map((post) => {
                const canDrag = effectiveRole !== 'content_uploader';
                return (
                  <div
                    key={post.id}
                    draggable={canDrag}
                    onDragStart={(e) => {
                      e.dataTransfer.setData('text/plain', post.id);
                      setDraggedPostId(post.id);
                    }}
                    onDragEnd={() => {
                      setDraggedPostId(null);
                      setDragOverTarget(null);
                    }}
                    onClick={() => onOpenPost(post)}
                    className={styles.queueCard}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                      <span className={styles.chipTitle}>{post.title}</span>
                      {canDrag && <GripVertical size={14} style={{ color: '#94a3b8', flexShrink: 0 }} />}
                    </div>
                    <div className={styles.chipMeta}>
                      <span>{getStatusLabel(post.status)}</span>
                      <span>{post.targetPlatforms.join(' · ')}</span>
                    </div>
                  </div>
                );
              })
            )}
          </aside>
        </div>
      ) : (
        <div className={styles.kanbanGrid}>
          {KANBAN_COLUMNS.map((col) => {
            const colPosts = filteredPosts.filter((p) => p.status === col.status);
            const isOver = dragOverTarget === `col_${col.status}`;
            return (
              <div
                key={col.status}
                className={`${styles.kanbanCol} ${isOver ? styles.kanbanColOver : ''}`}
                onDragOver={(e) => {
                  e.preventDefault();
                  if (dragOverTarget !== `col_${col.status}`) {
                    setDragOverTarget(`col_${col.status}`);
                  }
                }}
                onDragLeave={() => {
                  if (dragOverTarget === `col_${col.status}`) setDragOverTarget(null);
                }}
                onDrop={(e) => void handleDropOnKanban(col.status, e)}
              >
                <div className={styles.kanbanColHeader}>
                  <span className={styles.kanbanColTitle}>{col.label}</span>
                  <span className={styles.kanbanColCount}>{colPosts.length}</span>
                </div>

                {colPosts.map((post) => (
                  <div
                    key={post.id}
                    draggable={post.status !== 'published'}
                    onDragStart={(e) => {
                      e.dataTransfer.setData('text/plain', post.id);
                      setDraggedPostId(post.id);
                    }}
                    onDragEnd={() => {
                      setDraggedPostId(null);
                      setDragOverTarget(null);
                    }}
                    onClick={() => onOpenPost(post)}
                    className={styles.kanbanCard}
                  >
                    {post.mediaUrl && (
                      <img
                        src={post.mediaUrl}
                        alt={post.title}
                        className={styles.kanbanCardThumb}
                        referrerPolicy="no-referrer"
                      />
                    )}
                    <div className={styles.chipTitle}>{post.title}</div>
                    <div className={styles.chipMeta}>
                      <span>{post.authorName}</span>
                      <span>{post.targetPlatforms.join(' · ')}</span>
                    </div>
                    {post.scheduledFor && (
                      <div className={styles.chipMeta}>
                        <span>UTC {post.scheduledFor.slice(0, 10)}</span>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
