import React, { useState } from 'react';
import { X } from 'lucide-react';
import {
  ContentPost,
  MediaType,
  MemberRole,
  PostStatus,
  SocialAccount,
  SocialPlatform,
} from '../types/cms';
import { canReviewOrSchedule } from '../utils/rbac';
import styles from '../styles/PostComposerModal.module.css';

interface PostComposerModalProps {
  accounts: SocialAccount[];
  effectiveRole: MemberRole;
  editingPost?: ContentPost | null;
  defaultDateIso?: string | null;
  onClose: () => void;
  onSave: (payload: {
    title: string;
    description: string;
    mediaUrl: string;
    mediaType: MediaType;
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
  }) => Promise<void>;
}

const STUDIO_LIBRARY_ASSETS = [
  {
    label: 'Noir ANC Hardware',
    url: '/src/assets/images/campaign_product_launch_1796314990657.jpg',
    resolution: '3840x2160',
    type: 'video' as MediaType,
    durationSec: 195,
  },
  {
    label: 'Cinema Rig Desk',
    url: '/src/assets/images/campaign_creator_studio_1796314991749.jpg',
    resolution: '3840x2160',
    type: 'video' as MediaType,
    durationSec: 280,
  },
  {
    label: 'Ceramic Packaging',
    url: '/src/assets/images/campaign_sustainable_pack_1796314991183.jpg',
    resolution: '2560x1440',
    type: 'image' as MediaType,
    durationSec: 0,
  },
];

export const PostComposerModal: React.FC<PostComposerModalProps> = ({
  accounts,
  effectiveRole,
  editingPost,
  defaultDateIso,
  onClose,
  onSave,
}) => {
  const [title, setTitle] = useState(editingPost?.title || '');
  const [description, setDescription] = useState(editingPost?.description || '');
  const [mediaUrl, setMediaUrl] = useState(
    editingPost?.mediaUrl || STUDIO_LIBRARY_ASSETS[0].url
  );
  const [mediaType, setMediaType] = useState<MediaType>(editingPost?.mediaType || 'video');
  const [mediaDurationSec, setMediaDurationSec] = useState(
    editingPost?.mediaDurationSec ?? 195
  );
  const [mediaResolution, setMediaResolution] = useState(
    editingPost?.mediaResolution || '3840x2160'
  );
  const [selectedAccountIds, setSelectedAccountIds] = useState<string[]>(
    editingPost?.targetAccountIds.length
      ? editingPost.targetAccountIds
      : accounts.slice(0, 2).map((a) => a.id)
  );
  const [customYoutubeTitle, setCustomYoutubeTitle] = useState(
    editingPost?.customYoutubeTitle || ''
  );
  const [customFacebookCaption, setCustomFacebookCaption] = useState(
    editingPost?.customFacebookCaption || ''
  );
  const [customInstagramCaption, setCustomInstagramCaption] = useState(
    editingPost?.customInstagramCaption || ''
  );
  const [customLinkedinCaption, setCustomLinkedinCaption] = useState(
    editingPost?.customLinkedinCaption || ''
  );
  const [scheduledLocal, setScheduledLocal] = useState(() => {
    if (editingPost?.scheduledFor) return editingPost.scheduledFor.slice(0, 16);
    if (defaultDateIso) return `${defaultDateIso}T15:00`;
    return new Date(Date.now() + 86400000).toISOString().slice(0, 16);
  });
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const toggleAccount = (accId: string) => {
    setSelectedAccountIds((prev) =>
      prev.includes(accId) ? prev.filter((id) => id !== accId) : [...prev, accId]
    );
  };

  const handleSubmit = async (targetStatus: PostStatus) => {
    if (title.trim().length < 2) {
      setErrorMsg('Please enter a post title (at least 2 characters).');
      return;
    }
    if (selectedAccountIds.length === 0) {
      setErrorMsg('Select at least one target social destination.');
      return;
    }

    const chosenAccounts = accounts.filter((a) => selectedAccountIds.includes(a.id));
    const targetPlatforms = Array.from(
      new Set(chosenAccounts.map((a) => a.platform))
    ) as SocialPlatform[];

    setErrorMsg(null);
    setSubmitting(true);
    try {
      await onSave({
        title,
        description,
        mediaUrl,
        mediaType,
        mediaDurationSec,
        mediaResolution,
        status: targetStatus,
        targetPlatforms: targetPlatforms.length > 0 ? targetPlatforms : ['facebook'],
        targetAccountIds: selectedAccountIds,
        customYoutubeTitle,
        customFacebookCaption,
        customInstagramCaption,
        customLinkedinCaption,
        scheduledFor:
          targetStatus === 'scheduled' || canReviewOrSchedule(effectiveRole)
            ? new Date(scheduledLocal).toISOString()
            : '',
      });
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save post.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className={styles.backdrop} role="dialog" aria-modal="true" aria-label="Post composer">
      <div className={styles.modal}>
        <div className={styles.modalHeader}>
          <h2 className={styles.modalTitle}>
            {editingPost ? 'Edit Content Submission' : 'Compose Multi-Channel Post'}
          </h2>
          <button type="button" className={styles.closeBtn} onClick={onClose} aria-label="Close">
            <X size={16} />
          </button>
        </div>

        <div className={styles.modalBody}>
          <div className={styles.fieldGroup}>
            <label className={styles.fieldLabel}>Campaign Title</label>
            <input
              className={styles.input}
              placeholder="e.g. Studio Monitor Firmware 3.2 Walkthrough"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={140}
            />
          </div>

          <div className={styles.fieldGroup}>
            <label className={styles.fieldLabel}>Global Description &amp; Copy</label>
            <textarea
              className={styles.textarea}
              placeholder="Write primary post description used across destinations unless overridden below..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              maxLength={2000}
            />
          </div>

          <div className={styles.fieldGroup}>
            <label className={styles.fieldLabel}>Staged Media Library Asset</label>
            <div className={styles.assetGrid}>
              {STUDIO_LIBRARY_ASSETS.map((asset) => (
                <button
                  key={asset.url}
                  type="button"
                  className={`${styles.assetOption} ${
                    mediaUrl === asset.url ? styles.assetOptionSelected : ''
                  }`}
                  onClick={() => {
                    setMediaUrl(asset.url);
                    setMediaType(asset.type);
                    setMediaResolution(asset.resolution);
                    setMediaDurationSec(asset.durationSec);
                  }}
                >
                  <img
                    src={asset.url}
                    alt={asset.label}
                    className={styles.assetThumb}
                    referrerPolicy="no-referrer"
                  />
                  <div className={styles.assetCaption}>
                    {asset.label} · {asset.resolution}
                  </div>
                </button>
              ))}
            </div>
          </div>

          <div className={styles.twoCol}>
            <div className={styles.fieldGroup}>
              <label className={styles.fieldLabel}>Media Format</label>
              <select
                className={styles.select}
                value={mediaType}
                onChange={(e) => setMediaType(e.target.value as MediaType)}
              >
                <option value="video">Video / Reel</option>
                <option value="image">Image / Carousel</option>
                <option value="text">Text / Link Update</option>
              </select>
            </div>

            <div className={styles.fieldGroup}>
              <label className={styles.fieldLabel}>Target Schedule (UTC)</label>
              <input
                type="datetime-local"
                className={styles.input}
                value={scheduledLocal}
                onChange={(e) => setScheduledLocal(e.target.value)}
              />
            </div>
          </div>

          <div className={styles.fieldGroup}>
            <label className={styles.fieldLabel}>Target Social Destinations</label>
            <div className={styles.channelCheckGrid}>
              {accounts.map((acc) => (
                <label key={acc.id} className={styles.channelCheckItem}>
                  <span>
                    <strong>{acc.accountName}</strong> ({acc.platform})
                  </span>
                  <input
                    type="checkbox"
                    checked={selectedAccountIds.includes(acc.id)}
                    onChange={() => toggleAccount(acc.id)}
                  />
                </label>
              ))}
            </div>
          </div>

          <div className={styles.twoCol}>
            <div className={styles.fieldGroup}>
              <label className={styles.fieldLabel}>YouTube SEO Title Override (Optional)</label>
              <input
                className={styles.input}
                placeholder="Custom YouTube video title..."
                value={customYoutubeTitle}
                onChange={(e) => setCustomYoutubeTitle(e.target.value)}
                maxLength={100}
              />
            </div>
            <div className={styles.fieldGroup}>
              <label className={styles.fieldLabel}>Facebook Hook Override (Optional)</label>
              <input
                className={styles.input}
                placeholder="Custom Facebook Page copy..."
                value={customFacebookCaption}
                onChange={(e) => setCustomFacebookCaption(e.target.value)}
                maxLength={1000}
              />
            </div>
            <div className={styles.fieldGroup}>
              <label className={styles.fieldLabel}>Instagram Caption Override (Optional)</label>
              <input
                className={styles.input}
                placeholder="Custom Instagram Reel caption..."
                value={customInstagramCaption}
                onChange={(e) => setCustomInstagramCaption(e.target.value)}
                maxLength={1000}
              />
            </div>
            <div className={styles.fieldGroup}>
              <label className={styles.fieldLabel}>LinkedIn Commentary Override (Optional)</label>
              <input
                className={styles.input}
                placeholder="Custom LinkedIn post copy..."
                value={customLinkedinCaption}
                onChange={(e) => setCustomLinkedinCaption(e.target.value)}
                maxLength={1000}
              />
            </div>
          </div>

          {errorMsg && (
            <div style={{ color: 'var(--status-danger)', fontSize: 13 }}>{errorMsg}</div>
          )}
        </div>

        <div className={styles.modalFooter}>
          <button
            type="button"
            className={styles.closeBtn}
            style={{ width: 'auto', padding: '0 14px' }}
            onClick={onClose}
          >
            Cancel
          </button>
          <button
            type="button"
            className={styles.closeBtn}
            style={{ width: 'auto', padding: '0 16px', fontWeight: 600 }}
            disabled={submitting}
            onClick={() => void handleSubmit('draft')}
          >
            Save Draft
          </button>
          <button
            type="button"
            className={styles.closeBtn}
            style={{
              width: 'auto',
              padding: '0 16px',
              fontWeight: 600,
              backgroundColor: '#0f172a',
              color: '#ffffff',
              borderColor: '#0f172a',
            }}
            disabled={submitting}
            onClick={() => void handleSubmit('pending_review')}
          >
            Submit for Review
          </button>
          {canReviewOrSchedule(effectiveRole) && (
            <button
              type="button"
              className={styles.closeBtn}
              style={{
                width: 'auto',
                padding: '0 18px',
                fontWeight: 600,
                backgroundColor: 'var(--brand-primary)',
                color: '#ffffff',
                borderColor: 'var(--brand-primary)',
              }}
              disabled={submitting}
              onClick={() => void handleSubmit('scheduled')}
            >
              Approve &amp; Schedule
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
