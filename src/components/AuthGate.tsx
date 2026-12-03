import React, { useState } from 'react';
import { signInWithPopup } from 'firebase/auth';
import { Calendar, CheckCircle2, Lock, ShieldCheck } from 'lucide-react';
import { auth, googleProvider } from '../firebase';
import styles from '../styles/AuthGate.module.css';

export const AuthGate: React.FC = () => {
  const [signingIn, setSigningIn] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [heroImgFailed, setHeroImgFailed] = useState(false);

  const handleGoogleSignIn = async () => {
    setSigningIn(true);
    setErrorMsg(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Unable to complete Google sign-in.';
      setErrorMsg(msg);
      setSigningIn(false);
    }
  };

  return (
    <main className={styles.page}>
      <section className={styles.leftPane}>
        <div className={styles.brandRow}>
          <div className={styles.brandMark}>C</div>
          <span className={styles.brandName}>Cadence Studio</span>
        </div>

        <div className={styles.heroBlock}>
          <p className={styles.kicker}>Multi-Channel Content Operations</p>
          <h1 className={styles.title}>
            Plan, approve, and publish across every social channel from one desk.
          </h1>
          <p className={styles.subtitle}>
            Coordinate YouTube channels, Facebook Pages, Instagram Reels, and LinkedIn with
            drag-and-drop calendar scheduling, role-based editorial governance, and live
            performance telemetry.
          </p>

          <button
            type="button"
            className={styles.signInButton}
            onClick={handleGoogleSignIn}
            disabled={signingIn}
          >
            <Lock size={16} />
            {signingIn ? 'Signing in with Google...' : 'Continue with Google Workspace'}
          </button>

          {errorMsg && <div className={styles.errorBox}>{errorMsg}</div>}

          <ul className={styles.capabilitiesList}>
            <li className={styles.capabilityItem}>
              <Calendar size={17} style={{ flexShrink: 0, marginTop: 2 }} />
              <div>
                <span className={styles.capabilityTitle}>Drag-and-Drop Calendar &amp; Queue</span>
                Reschedule multi-platform drops across dates and editorial workflow stages with
                instant WebSocket team sync.
              </div>
            </li>
            <li className={styles.capabilityItem}>
              <ShieldCheck size={17} style={{ flexShrink: 0, marginTop: 2 }} />
              <div>
                <span className={styles.capabilityTitle}>Enforced Role-Based Access Control</span>
                Separate Content Uploader drafts from Managing Editor approvals and Admin channel
                credentials.
              </div>
            </li>
            <li className={styles.capabilityItem}>
              <CheckCircle2 size={17} style={{ flexShrink: 0, marginTop: 2 }} />
              <div>
                <span className={styles.capabilityTitle}>Automated Weekly Accountability Reports</span>
                Track reach, engagement rate, approval turnaround SLA, and export verified CSV
                summaries.
              </div>
            </li>
          </ul>
        </div>

        <div className={styles.footerNote}>
          Protected by Firebase Authentication and scoped Firestore security rules.
        </div>
      </section>

      <aside className={styles.rightPane} aria-label="Editorial studio preview">
        {!heroImgFailed && (
          <img
            src="/src/assets/images/campaign_creator_studio_1796314991749.jpg"
            alt="Multi-camera creative studio production desk"
            className={styles.heroImage}
            referrerPolicy="no-referrer"
            onError={() => setHeroImgFailed(true)}
          />
        )}
        <div className={styles.scrim} />
        <div className={styles.rightOverlay}>
          <p className={styles.quoteTitle}>
            Centralized staging, editorial sign-off, and synchronized distribution with zero
            spreadsheet handoffs.
          </p>
          <div className={styles.quoteMeta}>
            <span>YouTube Data API</span>
            <span aria-hidden="true">·</span>
            <span>Meta Graph Pages &amp; Reels</span>
            <span aria-hidden="true">·</span>
            <span>Real-Time WebSocket Sync</span>
          </div>
        </div>
      </aside>
    </main>
  );
};
