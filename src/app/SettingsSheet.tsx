import {Check, Download, FolderSync, Sparkles, Trash2, Upload} from 'lucide-react';
import {useEffect, useRef, useState} from 'react';
import {SHELF_LABELS} from '../features/insights/profileEngine';
import {useReaderProfile} from '../features/insights/TodayInsights';
import {BackupManifest, inspectShelfBackup} from '../lib/backup';
import {triggerFileDownload} from '../lib/files';
import {AVATAR_EMOJIS, ONBOARDING_INTERESTS} from '../lib/interests';
import {useShelfStore} from '../store/useShelfStore';
import {Button, Sheet} from '../ui';
import styles from './SettingsSheet.module.css';

interface SettingsSheetProps {
  open: boolean;
  onClose: () => void;
}

export function SettingsSheet({open, onClose}: SettingsSheetProps) {
  const profile = useShelfStore((s) => s.profile);
  const saveProfile = useShelfStore((s) => s.saveProfile);
  const setLearnFromReading = useShelfStore((s) => s.setLearnFromReading);
  const setEchoSuggestions = useShelfStore((s) => s.setEchoSuggestions);
  const forgetLearnedProfile = useShelfStore((s) => s.forgetLearnedProfile);
  const lastBackupAt = useShelfStore((s) => s.lastBackupAt);
  const exportBackup = useShelfStore((s) => s.exportBackup);
  const restoreBackup = useShelfStore((s) => s.restoreBackup);
  const autoBackup = useShelfStore((s) => s.autoBackup);
  const chooseAutoBackupFolder = useShelfStore((s) => s.chooseAutoBackupFolder);
  const disconnectAutoBackup = useShelfStore((s) => s.disconnectAutoBackup);
  const triggerFolderBackupNow = useShelfStore((s) => s.triggerFolderBackupNow);

  const readerProfile = useReaderProfile();

  const [name, setName] = useState(profile?.name || '');
  const [avatarEmoji, setAvatarEmoji] = useState(profile?.avatarEmoji || '');
  const [interests, setInterests] = useState<string[]>(profile?.interests || []);
  const [includeBookFiles, setIncludeBookFiles] = useState(true);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const [showProfileDetails, setShowProfileDetails] = useState(false);
  const [confirmForget, setConfirmForget] = useState(false);
  const [pendingRestore, setPendingRestore] = useState<{file: File; manifest: BackupManifest} | null>(
    null,
  );
  const restoreInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setName(profile?.name || '');
      setAvatarEmoji(profile?.avatarEmoji || '');
      setInterests(profile?.interests || []);
    }
  }, [open, profile]);

  useEffect(() => {
    if (open) {
      setStatus('');
      setPendingRestore(null);
      setConfirmForget(false);
    }
  }, [open]);

  const toggleInterest = (topic: string) => {
    setInterests((prev) =>
      prev.includes(topic) ? prev.filter((item) => item !== topic) : [...prev, topic],
    );
  };

  const handleSaveProfile = async () => {
    await saveProfile({
      name: name.trim(),
      avatarEmoji,
      interests,
      onboardingCompleted: true,
    });
    setStatus('Profile saved.');
  };

  const handleExport = async () => {
    setBusy(true);
    setStatus('');
    try {
      const result = await exportBackup(includeBookFiles);
      const file = new File([result.blob], result.filename, {type: 'application/zip'});
      triggerFileDownload(file);
      setStatus(
        `Backup saved (${result.manifest.counts.books} books, ${result.manifest.counts.highlights} highlights, ${result.manifest.counts.notebooks} notebooks).`,
      );
    } catch {
      setStatus('Shelf could not create the backup archive.');
    } finally {
      setBusy(false);
    }
  };

  const handleSelectRestoreFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setStatus('');
    try {
      const manifest = await inspectShelfBackup(file);
      setPendingRestore({file, manifest});
    } catch (err) {
      setStatus(err instanceof Error ? err.message : 'Unable to read backup file.');
    }
  };

  const handleConfirmRestore = async (mode: 'merge' | 'replace') => {
    if (!pendingRestore) return;
    setBusy(true);
    setStatus('');
    try {
      const summary = await restoreBackup(pendingRestore.file, mode);
      setPendingRestore(null);
      setStatus(
        `Restored (${summary.mode}): ${summary.restored.files} files, ${summary.restored.highlights} highlights, ${summary.restored.notebooks} notebooks, ${summary.restored.words} words.`,
      );
    } catch (err) {
      setStatus(err instanceof Error ? err.message : 'Restore failed.');
    } finally {
      setBusy(false);
    }
  };

  const handlePickAutoFolder = async () => {
    setBusy(true);
    setStatus('');
    try {
      const res = await chooseAutoBackupFolder();
      setStatus(`Weekly folder backup connected (${res.folderName}) and first archive written.`);
    } catch (err) {
      setStatus(err instanceof Error ? err.message : 'Could not access the selected folder.');
    } finally {
      setBusy(false);
    }
  };

  const handleRunFolderBackup = async () => {
    setBusy(true);
    setStatus('');
    try {
      await triggerFolderBackupNow();
      setStatus('Saved fresh .shelf archive to your connected backup folder.');
    } catch (err) {
      setStatus(err instanceof Error ? err.message : 'Folder backup failed.');
    } finally {
      setBusy(false);
    }
  };

  const learnEnabled = profile?.learnFromReading ?? true;
  const echoEnabled = profile?.echoSuggestions ?? true;

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Your Shelf & Backup"
      titleId="settings-sheet-title"
      id="settings-sheet"
      desktopMode="drawer"
    >
      <div className={styles.stack}>
        <section className={styles.section} aria-label="Profile settings">
          <h3 className="type-h3" style={{margin: 0}}>
            Personal profile
          </h3>

          <div>
            <label className={styles.label} htmlFor="settings-name">
              Display name
            </label>
            <input
              id="settings-name"
              className="input"
              type="text"
              maxLength={32}
              placeholder="e.g. Joy"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>

          <div>
            <span className={styles.label}>Avatar emoji</span>
            <div className={styles.emojiRow}>
              {AVATAR_EMOJIS.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  aria-pressed={avatarEmoji === emoji}
                  className={[styles.emojiBtn, avatarEmoji === emoji ? styles.emojiBtnActive : '']
                    .filter(Boolean)
                    .join(' ')}
                  onClick={() => setAvatarEmoji((prev) => (prev === emoji ? '' : emoji))}
                >
                  {emoji}
                </button>
              ))}
            </div>
          </div>

          <div>
            <span className={styles.label}>Discover interests</span>
            <div className={styles.interestRow}>
              {ONBOARDING_INTERESTS.map((topic) => {
                const selected = interests.includes(topic);
                return (
                  <button
                    key={topic}
                    type="button"
                    aria-pressed={selected}
                    className={[styles.interestBtn, selected ? styles.interestBtnActive : '']
                      .filter(Boolean)
                      .join(' ')}
                    onClick={() => toggleInterest(topic)}
                  >
                    {topic}
                  </button>
                );
              })}
            </div>
          </div>

          <div className={styles.actionRow}>
            <Button
              variant="secondary"
              leftIcon={<Check size={16} strokeWidth={1.75} />}
              onClick={() => void handleSaveProfile()}
            >
              Save profile
            </Button>
          </div>
        </section>

        <section className={styles.section} aria-label="Personalization settings">
          <h3 className="type-h3" style={{margin: 0}}>
            Personalization
          </h3>
          <p className={styles.metaText}>
            Everything runs 100% on your device. No reading activity ever leaves your browser.
          </p>

          <label className={styles.checkboxRow}>
            <input
              id="learn-from-reading-toggle"
              type="checkbox"
              checked={learnEnabled}
              onChange={(e) => {
                void setLearnFromReading(e.target.checked);
                setStatus(
                  e.target.checked
                    ? 'Shelf will personalize picks from your reading locally.'
                    : 'Reading learning paused. Only your chosen interests are used.',
                );
              }}
            />
            <span>Shelf learns from my reading</span>
          </label>

          <label className={styles.checkboxRow}>
            <input
              id="echo-suggestions-toggle"
              type="checkbox"
              checked={echoEnabled}
              onChange={(e) => {
                void setEchoSuggestions(e.target.checked);
                setStatus(
                  e.target.checked
                    ? 'Echo suggestions enabled while reading.'
                    : 'Echo suggestions turned off.',
                );
              }}
            />
            <span>Suggest gentle echoes from earlier chapters while reading</span>
          </label>

          <div className={styles.actionRow}>
            <Button
              variant="secondary"
              size="sm"
              id="view-reading-profile-btn"
              leftIcon={<Sparkles size={15} strokeWidth={1.75} />}
              onClick={() => setShowProfileDetails((v) => !v)}
            >
              {showProfileDetails ? 'Hide my reading profile' : 'View my reading profile'}
            </Button>

            {!confirmForget ? (
              <Button
                variant="ghost"
                size="sm"
                id="forget-learned-btn"
                leftIcon={<Trash2 size={15} strokeWidth={1.75} />}
                onClick={() => setConfirmForget(true)}
              >
                Forget what Shelf has learned
              </Button>
            ) : (
              <>
                <Button
                  variant="secondary"
                  size="sm"
                  id="confirm-forget-learned-btn"
                  onClick={() => {
                    void forgetLearnedProfile();
                    setConfirmForget(false);
                    setStatus('Learned reading profile cleared. All your books and notes are safe.');
                  }}
                >
                  Confirm reset
                </Button>
                <Button variant="ghost" size="sm" onClick={() => setConfirmForget(false)}>
                  Cancel
                </Button>
              </>
            )}
          </div>

          {showProfileDetails && (
            <div className={styles.profilePanel} id="reading-profile-panel">
              <p className="type-small" style={{margin: 0, fontWeight: 600}}>
                {readerProfile.persona.emoji} {readerProfile.persona.label}
              </p>
              <p className={styles.metaText}>{readerProfile.persona.tagline}</p>

              <div className={styles.profileGrid}>
                <div className={styles.profileStat}>
                  <span className={styles.profileStatLabel}>Peak window</span>
                  <span className={styles.profileStatValue}>
                    {readerProfile.readingTimes.peakWindow.replace('-', ' ')}
                  </span>
                </div>
                <div className={styles.profileStat}>
                  <span className={styles.profileStatLabel}>Avg session</span>
                  <span className={styles.profileStatValue}>
                    {readerProfile.avgSessionMinutes
                      ? `${readerProfile.avgSessionMinutes} min`
                      : 'Not tracked yet'}
                  </span>
                </div>
                <div className={styles.profileStat}>
                  <span className={styles.profileStatLabel}>Pace & style</span>
                  <span className={styles.profileStatValue}>
                    {readerProfile.wordsPerMinute} wpm · {readerProfile.completionStyle}
                  </span>
                </div>
                <div className={styles.profileStat}>
                  <span className={styles.profileStatLabel}>Top shelves</span>
                  <span className={styles.profileStatValue}>
                    {readerProfile.rankedShelves
                      .slice(0, 2)
                      .map((id) => SHELF_LABELS[id])
                      .join(', ')}
                  </span>
                </div>
              </div>
              <p className={styles.metaText}>
                You can adjust your topic interests in Personal profile above anytime.
              </p>
            </div>
          )}
        </section>

        <section className={styles.section} aria-label="Backup and restore">
          <h3 className="type-h3" style={{margin: 0}}>
            Back up & restore
          </h3>
          <p className={styles.metaText}>
            {lastBackupAt
              ? `Last backup: ${new Date(lastBackupAt).toLocaleDateString()}`
              : 'No backup created yet. Everything is stored locally on this device.'}
          </p>

          <label className={styles.checkboxRow}>
            <input
              type="checkbox"
              checked={includeBookFiles}
              onChange={(e) => setIncludeBookFiles(e.target.checked)}
            />
            <span>Include book files in backup (uncheck for a tiny notes-only archive)</span>
          </label>

          <div className={styles.actionRow}>
            <Button
              variant="primary"
              id="backup-export-btn"
              disabled={busy}
              leftIcon={<Download size={18} strokeWidth={1.75} />}
              onClick={() => void handleExport()}
            >
              Back up my Shelf
            </Button>

            <Button
              variant="secondary"
              id="backup-restore-trigger"
              disabled={busy}
              leftIcon={<Upload size={18} strokeWidth={1.75} />}
              onClick={() => restoreInputRef.current?.click()}
            >
              Restore from backup
            </Button>
            <input
              ref={restoreInputRef}
              id="backup-restore-input"
              type="file"
              accept=".shelf,.zip,application/zip"
              hidden
              onChange={(e) => void handleSelectRestoreFile(e)}
            />
          </div>

          {autoBackup.supported && (
            <div className={styles.subBox}>
              <p className="type-small" style={{margin: 0, fontWeight: 600}}>
                Auto-backup to a folder (weekly)
              </p>
              <p className={styles.metaText}>
                {autoBackup.folderName
                  ? `Connected to "${autoBackup.folderName}"${
                      autoBackup.lastAutoBackupAt
                        ? ` · Last auto-backup ${new Date(autoBackup.lastAutoBackupAt).toLocaleDateString()}`
                        : ''
                    }`
                  : 'Pick a local folder (like iCloud Drive, Dropbox, or Documents) for weekly .shelf snapshots.'}
              </p>
              <div className={styles.actionRow}>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={busy}
                  leftIcon={<FolderSync size={15} strokeWidth={1.75} />}
                  onClick={() => void handlePickAutoFolder()}
                >
                  {autoBackup.folderName ? 'Change folder' : 'Auto-backup to a folder'}
                </Button>
                {autoBackup.folderName && (
                  <>
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={busy}
                      onClick={() => void handleRunFolderBackup()}
                    >
                      Save now
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={busy}
                      onClick={() => void disconnectAutoBackup()}
                    >
                      Disconnect
                    </Button>
                  </>
                )}
              </div>
            </div>
          )}

          {pendingRestore && (
            <div className={styles.restorePreview} id="restore-preview">
              <p className="type-small" style={{margin: 0}}>
                <strong>{pendingRestore.file.name}</strong> ({new Date(pendingRestore.manifest.exportedAt).toLocaleDateString()})
              </p>
              <p className={styles.metaText}>
                Contains {pendingRestore.manifest.counts.files} files, {pendingRestore.manifest.counts.highlights} highlights, {pendingRestore.manifest.counts.notebooks} notebooks, and {pendingRestore.manifest.counts.words} words.
              </p>
              <div className={styles.actionRow}>
                <Button
                  variant="primary"
                  id="restore-merge-btn"
                  disabled={busy}
                  onClick={() => void handleConfirmRestore('merge')}
                >
                  Merge with current Shelf
                </Button>
                <Button
                  variant="secondary"
                  id="restore-replace-btn"
                  disabled={busy}
                  onClick={() => void handleConfirmRestore('replace')}
                >
                  Replace everything
                </Button>
                <Button variant="ghost" disabled={busy} onClick={() => setPendingRestore(null)}>
                  Cancel
                </Button>
              </div>
            </div>
          )}

          {status && (
            <p className={styles.statusText} id="settings-status" role="status">
              {status}
            </p>
          )}
        </section>
      </div>
    </Sheet>
  );
}
