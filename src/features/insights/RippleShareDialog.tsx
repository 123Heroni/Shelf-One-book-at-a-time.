import {Share2} from 'lucide-react';
import {useEffect, useState} from 'react';
import {RippleRecord} from '../../db/schema';
import {triggerFileDownload} from '../../lib/files';
import {Button, Sheet} from '../../ui';
import {renderRippleCardPng} from './shareCardCanvas';

interface RippleShareDialogProps {
  open: boolean;
  bookTitle: string;
  author?: string;
  chapterLabel: string;
  quote: string;
  ripples: RippleRecord[];
  readerName?: string;
  onClose: () => void;
  onShared?: (message: string) => void;
}

export function RippleShareDialog({
  open,
  bookTitle,
  author,
  chapterLabel,
  quote,
  ripples,
  readerName,
  onClose,
  onShared,
}: RippleShareDialogProps) {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [sharing, setSharing] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');

  useEffect(() => {
    if (open) {
      // Never auto-include personal notes unless the user explicitly checks them.
      setSelectedIds([]);
      setStatusMsg('');
    }
  }, [open, quote]);

  const toggleRipple = (id: string) => {
    setSelectedIds((prev) => {
      if (prev.includes(id)) return prev.filter((item) => item !== id);
      if (prev.length >= 2) return [prev[1], id];
      return [...prev, id];
    });
  };

  const handleRenderAndShare = async () => {
    setSharing(true);
    setStatusMsg('');
    try {
      const selectedRipples = ripples
        .filter((r) => selectedIds.includes(r.id))
        .slice(0, 2)
        .map((r) => ({
          text: r.text,
          chapterLabel: r.writtenAtChapterLabel || `Chapter ${r.writtenAtChapter + 1}`,
        }));

      const blob = await renderRippleCardPng({
        bookTitle,
        author,
        chapterLabel,
        quote,
        notes: selectedRipples,
        readerName,
      });

      const file = new File([blob], 'shelf-ripple-card.png', {type: 'image/png'});
      const navWithShare = navigator as Navigator & {
        canShare?: (data: ShareData) => boolean;
      };
      if (
        typeof navWithShare.share === 'function' &&
        typeof navWithShare.canShare === 'function' &&
        navWithShare.canShare({files: [file]})
      ) {
        await navWithShare.share({
          files: [file],
          title: `${bookTitle} - Ripple card`,
        });
        onShared?.('Ripple card shared.');
        onClose();
      } else {
        triggerFileDownload(file);
        onShared?.('Saved Ripple card PNG.');
        onClose();
      }
    } catch {
      setStatusMsg('Could not render Ripple card image.');
    } finally {
      setSharing(false);
    }
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Share Ripple card"
      id="ripple-share-dialog"
      desktopMode="modal"
    >
      <div style={{display: 'flex', flexDirection: 'column', gap: '16px'}}>
        <blockquote
          style={{
            margin: 0,
            padding: '12px 14px',
            borderLeft: '3px solid var(--accent)',
            background: 'var(--bg)',
            borderRadius: '8px',
            fontFamily: 'Georgia, serif',
            fontSize: '15px',
            lineHeight: 1.5,
          }}
        >
          &ldquo;{quote.trim()}&rdquo;
        </blockquote>

        {ripples.length > 0 && (
          <div style={{display: 'flex', flexDirection: 'column', gap: '8px'}}>
            <p className="type-small" style={{margin: 0, color: 'var(--muted)'}}>
              Include up to 2 of your ripples on the card (optional):
            </p>
            <div style={{display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '220px', overflowY: 'auto'}}>
              {ripples.map((r) => {
                const checked = selectedIds.includes(r.id);
                return (
                  <label
                    key={r.id}
                    style={{
                      display: 'flex',
                      alignItems: 'flex-start',
                      gap: '10px',
                      padding: '10px 12px',
                      borderRadius: '10px',
                      border: `1px solid ${checked ? 'var(--accent)' : 'var(--line)'}`,
                      background: 'var(--panel)',
                      cursor: 'pointer',
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleRipple(r.id)}
                      style={{marginTop: '3px'}}
                    />
                    <span style={{display: 'flex', flexDirection: 'column', gap: '2px'}}>
                      <span className="type-meta" style={{color: 'var(--accent)'}}>
                        {r.writtenAtChapterLabel || `Chapter ${r.writtenAtChapter + 1}`}
                      </span>
                      <span className="type-small">{r.text}</span>
                    </span>
                  </label>
                );
              })}
            </div>
          </div>
        )}

        {statusMsg && (
          <p className="type-small" role="status" style={{margin: 0, color: 'var(--muted)'}}>
            {statusMsg}
          </p>
        )}

        <div style={{display: 'flex', justifyContent: 'flex-end', gap: '8px'}}>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="primary"
            disabled={sharing}
            leftIcon={<Share2 size={15} strokeWidth={1.75} />}
            onClick={() => void handleRenderAndShare()}
          >
            {sharing ? 'Creating card...' : 'Share PNG card'}
          </Button>
        </div>
      </div>
    </Sheet>
  );
}
