import Link from '@tiptap/extension-link';
import {EditorContent, useEditor} from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import {
  Bold,
  Download,
  Heading2,
  Heading3,
  Italic,
  Link2,
  List,
  Printer,
  Quote,
  Share2,
} from 'lucide-react';
import {useCallback, useEffect, useRef, useState} from 'react';
import {HighlightRecord, NotebookRecord} from '../../db/schema';
import {HIGHLIGHT_COLORS} from '../../lib/annotations';
import {
  emptyNotebookDoc,
  sanitizeNotebookPasteHtml,
  tiptapJsonToMarkdown,
  tiptapJsonToPlainText,
} from '../../lib/notebookUtils';
import {useShelfStore} from '../../store/useShelfStore';
import {Button} from '../../ui';
import styles from './NotebookEditor.module.css';

interface NotebookEditorProps {
  bookId: string;
  bookTitle: string;
  notebook?: NotebookRecord;
  highlights: HighlightRecord[];
  embedded?: boolean;
}

export function NotebookEditor({
  bookId,
  bookTitle,
  notebook,
  highlights,
  embedded = false,
}: NotebookEditorProps) {
  const saveNotebook = useShelfStore((s) => s.saveNotebook);

  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved'>('saved');
  const [linkOpen, setLinkOpen] = useState(false);
  const [linkUrl, setLinkUrl] = useState('');
  const [shareFeedback, setShareFeedback] = useState('');
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const loadedBookRef = useRef<string>('');

  const persistNow = useCallback(
    async (json: Record<string, unknown>) => {
      const plainText = tiptapJsonToPlainText(json);
      await saveNotebook(bookId, bookTitle, json, plainText);
      setSaveState('saved');
    },
    [bookId, bookTitle, saveNotebook],
  );

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: {levels: [2, 3]},
        link: false,
      }),
      Link.configure({
        openOnClick: true,
        HTMLAttributes: {
          rel: 'noopener noreferrer',
          target: '_blank',
        },
      }),
    ],
    content: notebook?.freeformJSON || notebook?.contentJSON || emptyNotebookDoc(),
    editorProps: {
      attributes: {
        'aria-label': `Notebook for ${bookTitle}`,
        id: 'notebook-editor',
      },
      transformPastedHTML: (html) => sanitizeNotebookPasteHtml(html),
    },
    onUpdate: ({editor: ed}) => {
      setSaveState('saving');
      clearTimeout(saveTimerRef.current);
      const json = ed.getJSON() as Record<string, unknown>;
      saveTimerRef.current = setTimeout(() => {
        void persistNow(json);
      }, 320);
    },
  });

  useEffect(() => {
    if (!editor) return;
    if (loadedBookRef.current !== bookId) {
      loadedBookRef.current = bookId;
      editor.commands.setContent(notebook?.freeformJSON || notebook?.contentJSON || emptyNotebookDoc());
      setSaveState('saved');
    }
  }, [bookId, editor, notebook]);

  useEffect(() => {
    return () => {
      clearTimeout(saveTimerRef.current);
      if (editor && !editor.isDestroyed && saveState === 'saving') {
        const json = editor.getJSON() as Record<string, unknown>;
        void saveNotebook(bookId, bookTitle, json, tiptapJsonToPlainText(json));
      }
    };
  }, [bookId, bookTitle, editor, saveNotebook, saveState]);

  const handleInsertQuote = (h: HighlightRecord) => {
    if (!editor) return;
    const content: Record<string, unknown>[] = [
      {
        type: 'blockquote',
        content: [
          {
            type: 'paragraph',
            content: [{type: 'text', text: h.quote.trim()}],
          },
        ],
      },
    ];
    if (h.note?.trim()) {
      content.push({
        type: 'paragraph',
        content: [{type: 'text', text: `Note: ${h.note.trim()}`}],
      });
    } else {
      content.push({type: 'paragraph'});
    }
    editor.chain().focus().insertContent(content).run();
  };

  const handleApplyLink = (event: React.FormEvent) => {
    event.preventDefault();
    if (!editor) return;
    const trimmed = linkUrl.trim();
    if (!trimmed) {
      editor.chain().focus().unsetLink().run();
    } else {
      const normalized = /^https?:\/\//i.test(trimmed) || /^mailto:/i.test(trimmed)
        ? trimmed
        : `https://${trimmed}`;
      editor.chain().focus().extendMarkRange('link').setLink({href: normalized}).run();
    }
    setLinkOpen(false);
    setLinkUrl('');
  };

  const handleExportMarkdown = () => {
    if (!editor) return;
    const md = tiptapJsonToMarkdown(bookTitle, editor.getJSON() as Record<string, unknown>);
    const blob = new Blob([md], {type: 'text/markdown;charset=utf-8'});
    const url = URL.createObjectURL(blob);
    const slug = bookTitle
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    const a = document.createElement('a');
    a.href = url;
    a.download = `${slug || 'book'}-notes.md`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleShareText = async () => {
    if (!editor) return;
    const md = tiptapJsonToMarkdown(bookTitle, editor.getJSON() as Record<string, unknown>);
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({title: `${bookTitle} notes`, text: md});
        return;
      } catch {
        /* Fallback to clipboard copy. */
      }
    }
    try {
      await navigator.clipboard?.writeText(md);
      setShareFeedback('Notes copied to clipboard.');
    } catch {
      setShareFeedback('Clipboard unavailable.');
    }
    window.setTimeout(() => setShareFeedback(''), 2500);
  };

  const sortedHighlights = [...highlights]
    .filter((h) => !h.deletedAt)
    .sort((a, b) => a.chapter - b.chapter || a.blockIndex - b.blockIndex);

  return (
    <div className={styles.notebookShell}>
      <div className={styles.editorCard}>
        <div className={styles.toolbar} role="toolbar" aria-label="Notebook formatting">
          <div className={styles.toolGroup}>
            <button
              type="button"
              className={[
                styles.toolBtn,
                editor?.isActive('heading', {level: 2}) ? styles.toolBtnActive : '',
              ]
                .filter(Boolean)
                .join(' ')}
              aria-label="Heading 2"
              aria-pressed={editor?.isActive('heading', {level: 2}) || false}
              onClick={() => editor?.chain().focus().toggleHeading({level: 2}).run()}
            >
              <Heading2 size={16} strokeWidth={1.75} />
            </button>
            <button
              type="button"
              className={[
                styles.toolBtn,
                editor?.isActive('heading', {level: 3}) ? styles.toolBtnActive : '',
              ]
                .filter(Boolean)
                .join(' ')}
              aria-label="Heading 3"
              aria-pressed={editor?.isActive('heading', {level: 3}) || false}
              onClick={() => editor?.chain().focus().toggleHeading({level: 3}).run()}
            >
              <Heading3 size={16} strokeWidth={1.75} />
            </button>
            <button
              type="button"
              className={[styles.toolBtn, editor?.isActive('bold') ? styles.toolBtnActive : '']
                .filter(Boolean)
                .join(' ')}
              aria-label="Bold"
              aria-pressed={editor?.isActive('bold') || false}
              onClick={() => editor?.chain().focus().toggleBold().run()}
            >
              <Bold size={16} strokeWidth={1.75} />
            </button>
            <button
              type="button"
              className={[styles.toolBtn, editor?.isActive('italic') ? styles.toolBtnActive : '']
                .filter(Boolean)
                .join(' ')}
              aria-label="Italic"
              aria-pressed={editor?.isActive('italic') || false}
              onClick={() => editor?.chain().focus().toggleItalic().run()}
            >
              <Italic size={16} strokeWidth={1.75} />
            </button>
            <button
              type="button"
              className={[
                styles.toolBtn,
                editor?.isActive('bulletList') ? styles.toolBtnActive : '',
              ]
                .filter(Boolean)
                .join(' ')}
              aria-label="Bullet list"
              aria-pressed={editor?.isActive('bulletList') || false}
              onClick={() => editor?.chain().focus().toggleBulletList().run()}
            >
              <List size={16} strokeWidth={1.75} />
            </button>
            <button
              type="button"
              className={[
                styles.toolBtn,
                editor?.isActive('blockquote') ? styles.toolBtnActive : '',
              ]
                .filter(Boolean)
                .join(' ')}
              aria-label="Blockquote"
              aria-pressed={editor?.isActive('blockquote') || false}
              onClick={() => editor?.chain().focus().toggleBlockquote().run()}
            >
              <Quote size={16} strokeWidth={1.75} />
            </button>
            <button
              type="button"
              className={[styles.toolBtn, editor?.isActive('link') ? styles.toolBtnActive : '']
                .filter(Boolean)
                .join(' ')}
              aria-label="Add or edit link"
              aria-pressed={editor?.isActive('link') || linkOpen}
              onClick={() => {
                const currentHref = (editor?.getAttributes('link')?.href as string) || '';
                setLinkUrl(currentHref);
                setLinkOpen((v) => !v);
              }}
            >
              <Link2 size={16} strokeWidth={1.75} />
            </button>
          </div>

          <div className={styles.toolbarRight}>
            <span
              id="notebook-save-status"
              className={[
                styles.saveStatus,
                saveState === 'saved' ? styles.saveStatusSaved : '',
              ]
                .filter(Boolean)
                .join(' ')}
              role="status"
            >
              {saveState === 'saving' ? 'Saving...' : 'Saved'}
            </span>
          </div>
        </div>

        {linkOpen && (
          <form className={styles.linkBar} onSubmit={handleApplyLink}>
            <input
              type="url"
              className={['input', styles.linkInput].join(' ')}
              placeholder="https://example.com"
              aria-label="Link URL"
              value={linkUrl}
              onChange={(e) => setLinkUrl(e.target.value)}
            />
            <Button type="submit" variant="primary" size="sm">
              Apply
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                editor?.chain().focus().unsetLink().run();
                setLinkOpen(false);
              }}
            >
              Remove link
            </Button>
          </form>
        )}

        <div className={styles.editorArea}>
          <EditorContent editor={editor} />
        </div>
      </div>

      {!embedded && (
        <>
          <div className={styles.exportRow}>
            <Button
              variant="secondary"
              size="sm"
              leftIcon={<Download size={15} strokeWidth={1.75} />}
              onClick={handleExportMarkdown}
            >
              Export Markdown
            </Button>
            <Button
              variant="secondary"
              size="sm"
              leftIcon={<Printer size={15} strokeWidth={1.75} />}
              onClick={() => window.print()}
            >
              Print / PDF
            </Button>
            <Button
              variant="secondary"
              size="sm"
              leftIcon={<Share2 size={15} strokeWidth={1.75} />}
              onClick={() => void handleShareText()}
            >
              Share notes
            </Button>
            {shareFeedback && (
              <span className="type-small" style={{color: 'var(--accent)'}} role="status">
                {shareFeedback}
              </span>
            )}
          </div>

          <section className={styles.collectedPanel} aria-label="Collected highlights and notes">
            <div className={styles.collectedHeader}>
              <div>
                <h3 className="type-h3">Collected from this book</h3>
                <p className="type-small" style={{margin: '2px 0 0', color: 'var(--muted)'}}>
                  {sortedHighlights.length
                    ? 'Insert any highlight or sentence note directly into your notebook.'
                    : 'Highlights and sentence notes you make while reading will appear here.'}
                </p>
              </div>
            </div>

            {sortedHighlights.length > 0 && (
              <div className={styles.collectedList}>
                {sortedHighlights.map((h) => {
                  const colorHex = HIGHLIGHT_COLORS.find((c) => c.id === h.color)?.hex || '#d7eea2';
                  return (
                    <article key={h.id} className={styles.collectedCard}>
                      <div className={styles.collectedQuoteRow}>
                        <span
                          className={styles.collectedBar}
                          style={{backgroundColor: h.hasHighlight ? colorHex : 'var(--accent)'}}
                          aria-hidden="true"
                        />
                        <p className={styles.collectedQuote}>&ldquo;{h.quote.trim()}&rdquo;</p>
                      </div>
                      {h.note && <p className={styles.collectedNote}>{h.note}</p>}
                      <div className={styles.collectedFooter}>
                        <span className="type-small" style={{color: 'var(--muted)', fontSize: 12}}>
                          Section {h.chapter + 1}
                        </span>
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => handleInsertQuote(h)}
                        >
                          Insert quote
                        </Button>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
