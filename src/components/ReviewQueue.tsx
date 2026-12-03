import React, { useEffect, useMemo, useState } from 'react';
import { ContentPost, MemberRole, PostStatus, SocialPlatform } from '../types/cms';
import {
  canEditPost,
  canReviewOrSchedule,
  canSubmitForReview,
  getStatusLabel,
} from '../utils/rbac';
import styles from '../styles/ReviewQueue.module.css';

interface ReviewQueueProps {
  posts: ContentPost[];
  effectiveRole: MemberRole;
  currentUid: string;
  initialPostId?: string | null;
  onTransitionStatus: (
    post: ContentPost,
    nextStatus: PostStatus,
    options?: { editorNotes?: string; scheduledFor?: string }
  ) => Promise<void>;
  onEditPost: (post: ContentPost) => void;
}

const QUEUE_TABS: { status: PostStatus; label: string }[] = [
  { status: 'pending_review', label: 'Needs Review' },
  { status: 'changes_requested', label: 'Changes Requested' },
  { status: 'approved', label: 'Approved' },
  { status: 'scheduled', label: 'Scheduled' },
  { status: 'published', label: 'Published' },
  { status: 'draft', label: 'Drafts' },
];

export const ReviewQueue: React.FC<ReviewQueueProps> = ({
  posts,
  effectiveRole,
  currentUid,
  initialPostId,
  onTransitionStatus,
  onEditPost,
}) => {
  const [activeTab, setActiveTab] = useState<PostStatus>('pending_review');
  const [selectedId, setSelectedId] = useState<string | null>(initialPostId || null);
  const [captionTab, setCaptionTab] = useState<'global' | SocialPlatform>('global');
  const [notesInput, setNotesInput] = useState('');
  const [scheduleDate, setScheduleDate] = useState('');
  const [busy, setBusy] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    if (initialPostId) {
      const target = posts.find((p) => p.id === initialPostId);
      if (target) {
        setActiveTab(target.status);
        setSelectedId(target.id);
      }
    }
  }, [initialPostId, posts]);

  const tabPosts = useMemo(() => {
    return posts.filter((p) => p.status === activeTab);
  }, [posts, activeTab]);

  const selectedPost = useMemo(() => {
    return tabPosts.find((p) => p.id === selectedId) || tabPosts[0] || null;
  }, [tabPosts, selectedId]);

  useEffect(() => {
    if (selectedPost) {
      setNotesInput(selectedPost.editorNotes || '');
      setScheduleDate(
        selectedPost.scheduledFor
          ? selectedPost.scheduledFor.slice(0, 16)
          : new Date(Date.now() + 86400000).toISOString().slice(0, 16)
      );
      setCaptionTab('global');
      setValidationError(null);
      setImgFailed(false);
    }
  }, [selectedPost?.id]);

  const handleAction = async (nextStatus: PostStatus, requireNote = false) => {
    if (!selectedPost) return;
    if (requireNote && notesInput.trim().length < 5) {
      setValidationError('Please enter a brief editorial feedback note before requesting changes.');
      return;
    }
    setValidationError(null);
    setBusy(true);
    try {
      const scheduledIso =
        nextStatus === 'scheduled' && scheduleDate
          ? new Date(scheduleDate).toISOString()
          : selectedPost.scheduledFor || new Date(Date.now() + 86400000).toISOString();

      await onTransitionStatus(selectedPost, nextStatus, {
        editorNotes: notesInput,
        scheduledFor: scheduledIso,
      });
    } finally {
      setBusy(false);
    }
  };

  const activeCaptionText = useMemo(() => {
    if (!selectedPost) return '';
    if (captionTab === 'youtube') {
      return selectedPost.customYoutubeTitle || selectedPost.title;
    }
    if (captionTab === 'facebook') {
      return selectedPost.customFacebookCaption || selectedPost.description;
    }
    if (captionTab === 'instagram') {
      return selectedPost.customInstagramCaption || selectedPost.description;
    }
    if (captionTab === 'linkedin') {
      return selectedPost.customLinkedinCaption || selectedPost.description;
    }
    return selectedPost.description;
  }, [selectedPost, captionTab]);

  return (
    <div className={styles.queueWrap}>
      <div className={styles.tabBar}>
        <div className={styles.tabButtons}>
          {QUEUE_TABS.map((t) => {
            const count = posts.filter((p) => p.status === t.status).length;
            return (
              <button
                key={t.status}
                type="button"
                className={`${styles.tabBtn} ${
                  activeTab === t.status ? styles.tabBtnActive : ''
                }`}
                onClick={() => setActiveTab(t.status)}
              >
                {t.label} ({count})
              </button>
            );
          })}
        </div>
      </div>

      <div className={styles.masterDetail}>
        <div className={styles.listPanel}>
          {tabPosts.length === 0 ? (
            <div className={styles.emptyState}>
              No posts currently in <strong>{getStatusLabel(activeTab)}</strong>.
            </div>
          ) : (
            tabPosts.map((post) => (
              <button
                key={post.id}
                type="button"
                className={`${styles.listItem} ${
                  selectedPost?.id === post.id ? styles.listItemActive : ''
                }`}
                onClick={() => setSelectedId(post.id)}
              >
                <span className={styles.itemTitle}>{post.title}</span>
                <div className={styles.itemMeta}>
                  <span>{post.authorName}</span>
                  <span aria-hidden="true">·</span>
                  <span>{post.targetPlatforms.join(', ')}</span>
                </div>
              </button>
            ))
          )}
        </div>

        <div className={styles.inspectorPanel}>
          {!selectedPost ? (
            <div className={styles.emptyState}>
              Select an item from the editorial queue to review media staging and platform copy.
            </div>
          ) : (
            <>
              <div className={styles.mediaFrame}>
                {selectedPost.mediaUrl && !imgFailed ? (
                  <img
                    src={selectedPost.mediaUrl}
                    alt={selectedPost.title}
                    className={styles.mediaImg}
                    referrerPolicy="no-referrer"
                    onError={() => setImgFailed(true)}
                  />
                ) : (
                  <div
                    style={{
                      width: '100%',
                      height: '100%',
                      display: 'grid',
                      placeItems: 'center',
                      color: '#cbd5e1',
                      fontSize: 14,
                    }}
                  >
                    Staged {selectedPost.mediaType.toUpperCase()} Asset
                  </div>
                )}
                <div className={styles.mediaScrim}>
                  <span>
                    {selectedPost.mediaType.toUpperCase()} ·{' '}
                    {selectedPost.mediaResolution || '1920x1080'}
                  </span>
                  <span>
                    {selectedPost.mediaDurationSec
                      ? `${Math.floor(selectedPost.mediaDurationSec / 60)}m ${
                          selectedPost.mediaDurationSec % 60
                        }s`
                      : 'Static / Copy'}
                  </span>
                </div>
              </div>

              <div>
                <h2 className={styles.inspectorTitle}>{selectedPost.title}</h2>
                <div className={styles.itemMeta} style={{ marginTop: 6 }}>
                  <span>Author: {selectedPost.authorName}</span>
                  <span aria-hidden="true">·</span>
                  <span>Stage: {getStatusLabel(selectedPost.status)}</span>
                  <span aria-hidden="true">·</span>
                  <span>Targets: {selectedPost.targetPlatforms.join(', ')}</span>
                </div>
              </div>

              <div>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 8 }}>
                  <button
                    type="button"
                    className={`${styles.tabBtn} ${
                      captionTab === 'global' ? styles.tabBtnActive : ''
                    }`}
                    onClick={() => setCaptionTab('global')}
                  >
                    Global Copy
                  </button>
                  {selectedPost.targetPlatforms.map((plat) => (
                    <button
                      key={plat}
                      type="button"
                      className={`${styles.tabBtn} ${
                        captionTab === plat ? styles.tabBtnActive : ''
                      }`}
                      onClick={() => setCaptionTab(plat)}
                    >
                      {plat.charAt(0).toUpperCase() + plat.slice(1)} Override
                    </button>
                  ))}
                </div>
                <div className={styles.captionBox}>{activeCaptionText}</div>
              </div>

              {canReviewOrSchedule(effectiveRole) && selectedPost.status !== 'published' && (
                <>
                  <div>
                    <label className={styles.itemMeta} style={{ marginBottom: 6, fontWeight: 600 }}>
                      Editorial Review Notes
                    </label>
                    <textarea
                      className={styles.notesField}
                      value={notesInput}
                      onChange={(e) => setNotesInput(e.target.value)}
                      placeholder="Provide revision instructions or publishing notes..."
                    />
                  </div>

                  <div className={styles.scheduleRow}>
                    <label className={styles.itemMeta} style={{ fontWeight: 600 }}>
                      Target Schedule (UTC):
                    </label>
                    <input
                      type="datetime-local"
                      className={styles.dateInput}
                      value={scheduleDate}
                      onChange={(e) => setScheduleDate(e.target.value)}
                    />
                  </div>
                </>
              )}

              {selectedPost.editorNotes && !canReviewOrSchedule(effectiveRole) && (
                <div className={styles.captionBox}>
                  <strong>Editor Feedback:</strong> {selectedPost.editorNotes}
                </div>
              )}

              {validationError && (
                <div style={{ color: 'var(--status-danger)', fontSize: 13 }}>{validationError}</div>
              )}

              <div className={styles.actionRow}>
                {canEditPost(effectiveRole, selectedPost, currentUid) && (
                  <button
                    type="button"
                    className={styles.btnNeutral}
                    onClick={() => onEditPost(selectedPost)}
                  >
                    Edit Metadata &amp; Captions
                  </button>
                )}

                {canSubmitForReview(effectiveRole, selectedPost, currentUid) && (
                  <button
                    type="button"
                    className={styles.btnPrimary}
                    disabled={busy}
                    onClick={() => void handleAction('pending_review')}
                  >
                    Submit for Review
                  </button>
                )}

                {canReviewOrSchedule(effectiveRole) && selectedPost.status !== 'published' && (
                  <>
                    <button
                      type="button"
                      className={styles.btnDangerOutline}
                      disabled={busy}
                      onClick={() => void handleAction('changes_requested', true)}
                    >
                      Request Changes
                    </button>
                    <button
                      type="button"
                      className={styles.btnPrimary}
                      disabled={busy}
                      onClick={() => void handleAction('scheduled')}
                    >
                      Approve &amp; Schedule
                    </button>
                    <button
                      type="button"
                      className={styles.btnSuccess}
                      disabled={busy}
                      onClick={() => void handleAction('published')}
                    >
                      Approve &amp; Publish Now
                    </button>
                  </>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
