import {ArrowRight, Bookmark, BookOpen, Check, Flame, Plus, Settings2, Sparkles} from 'lucide-react';
import {useState} from 'react';
import {CATALOG, coverSrc, readTime} from '../../data/catalog';
import {
  BookCover,
  Button,
  Card,
  Carousel,
  ChipRow,
  IconButton,
  PageTransition,
  Pill,
  Popover,
  SectionHeader,
  Sheet,
  SkeletonFactRow,
  SkeletonShelfRow,
} from '../../ui';
import styles from './DesignSystemPage.module.css';

const SWATCHES = [
  {name: 'Base', hex: '#101110', value: 'var(--base)'},
  {name: 'Panel', hex: '#151614', value: 'var(--panel)'},
  {name: 'Floating', hex: 'rgba(23,25,22,.88)', value: 'var(--floating)'},
  {name: 'Line', hex: '#2b2d28', value: 'var(--line)'},
  {name: 'Text', hex: '#f1f1e9', value: 'var(--text)'},
  {name: 'Accent', hex: '#d7eea2', value: 'var(--accent)'},
];

const CHIPS = [
  {id: 'all', label: 'All shelves'},
  {id: 'quick', label: 'Quick reads'},
  {id: 'history', label: 'History'},
  {id: 'africa', label: 'Africa & Black exp'},
  {id: 'mind', label: 'Mind expanders'},
  {id: 'thrills', label: 'Thrills'},
  {id: 'myths', label: 'Myths'},
  {id: 'classics', label: 'Classics'},
  {id: 'faith', label: 'Faith & meaning'},
];

export function DesignSystemPage() {
  const [chip, setChip] = useState('all');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [popoverOpen, setPopoverOpen] = useState(false);

  return (
    <PageTransition>
      <main className="container page-stack">
        <header className={styles.hero}>
          <p className="type-caption">Shelf Design System</p>
          <h1 className="type-display">Tokens &amp; Primitives</h1>
          <p className={['type-body', styles.lead].join(' ')}>
            Spacing on a 4px grid, three surface levels, single-row horizontal controls, and motion primitives.
          </p>
        </header>

        <section>
          <SectionHeader title="Color & Surface Tokens" subtitle="Base, Panel, Floating, and Accent." />
          <div className={styles.swatchGrid}>
            {SWATCHES.map((s) => (
              <Card key={s.name} padding="compact" className={styles.swatchCard}>
                <div className={styles.swatchBox} style={{background: s.value}} />
                <div className="type-h3">{s.name}</div>
                <div className="type-small" style={{color: 'var(--muted)'}}>
                  {s.hex}
                </div>
              </Card>
            ))}
          </div>
        </section>

        <section>
          <SectionHeader title="Typography Scale" subtitle="Georgia display & reading serif paired with system UI." />
          <Card className={styles.typeStack}>
            <div className="type-caption">Caption 12px uppercase tracking 0.08em</div>
            <div className="type-display">Display 48 / 36px Georgia</div>
            <div className="type-h1">Heading 1 32 / 26px Georgia</div>
            <div className="type-h2">Heading 2 22 / 20px Georgia</div>
            <div className="type-h3">Heading 3 17px UI semibold</div>
            <p className="type-body" style={{margin: 0}}>
              Body 16px capped at 60ch max line length so paragraphs remain effortless to scan across mobile, tablet, and wide desktop screens.
            </p>
            <div className="type-small" style={{color: 'var(--muted)'}}>
              Small 14px muted metadata line
            </div>
          </Card>
        </section>

        <section>
          <SectionHeader title="Buttons, Icon Buttons & Pills" />
          <Card className={styles.typeStack}>
            <div className={styles.row}>
              <Button variant="primary" size="lg" rightIcon={<ArrowRight size={18} strokeWidth={1.75} />}>
                Primary Large
              </Button>
              <Button variant="primary">Primary Default</Button>
              <Button variant="secondary" leftIcon={<Plus size={18} strokeWidth={1.75} />}>
                Secondary
              </Button>
              <Button variant="ghost">Ghost</Button>
              <Button variant="primary" disabled>
                Disabled
              </Button>
            </div>

            <div className={styles.row}>
              <IconButton variant="secondary" aria-label="Display settings">
                <Settings2 size={20} strokeWidth={1.75} />
              </IconButton>
              <IconButton variant="ghost" aria-label="Bookmark">
                <Bookmark size={20} strokeWidth={1.75} />
              </IconButton>
              <IconButton variant="floating" aria-label="Open book">
                <BookOpen size={20} strokeWidth={1.75} />
              </IconButton>
              <IconButton variant="secondary" disabled aria-label="Disabled icon">
                <Plus size={20} strokeWidth={1.75} />
              </IconButton>

              <Pill tone="neutral">
                <Flame size={14} strokeWidth={1.75} /> 7d streak
              </Pill>
              <Pill tone="accent">
                <Sparkles size={14} strokeWidth={1.75} /> Goal met
              </Pill>
              <Pill tone="overlay">
                <Check size={14} strokeWidth={2} /> Owned
              </Pill>
            </div>
          </Card>
        </section>

        <section>
          <SectionHeader title="Surfaces & Interactive Dialogs" />
          <div className={styles.surfaceGrid}>
            <Card surface="panel">
              <div className="type-h3">Panel Surface</div>
              <p className="type-small" style={{color: 'var(--muted)'}}>
                +1 step lighter with a crisp 1px line border.
              </p>
            </Card>
            <Card surface="hero">
              <div className="type-h3">Hero Surface</div>
              <p className="type-small" style={{color: 'var(--muted)'}}>
                24px radius with subtle lime radial ambient light.
              </p>
            </Card>
            <Card surface="panel" interactive>
              <div className="type-h3">Interactive Card</div>
              <p className="type-small" style={{color: 'var(--muted)'}}>
                Hover lift 2px + shadow, press scale 0.985.
              </p>
            </Card>
          </div>

          <div className={styles.row} style={{marginTop: 'var(--space-4)'}}>
            <Button variant="secondary" onClick={() => setDrawerOpen(true)}>
              Open Drawer Sheet
            </Button>
            <Button variant="secondary" onClick={() => setModalOpen(true)}>
              Open Modal Sheet
            </Button>
            <div className={styles.popoverAnchor}>
              <Button variant="secondary" onClick={() => setPopoverOpen((v) => !v)}>
                Toggle Floating Popover
              </Button>
              <Popover
                open={popoverOpen}
                onClose={() => setPopoverOpen(false)}
                arrow="top"
                className={styles.popoverFloating}
                ariaLabel="Example popover"
              >
                <div className="type-h3">Floating Surface</div>
                <p className="type-small" style={{color: 'var(--muted)', margin: '6px 0 0'}}>
                  Blurred backdrop with soft elevation shadow.
                </p>
              </Popover>
            </div>
          </div>
        </section>

        <section>
          <SectionHeader title="Single-Row Chip Strip" subtitle="Horizontally scrollable with edge fades, never wraps." />
          <ChipRow items={CHIPS} activeId={chip} onChange={setChip} ariaLabel="Demo shelves" />
        </section>

        <Carousel
          title="Book Covers & Carousel"
          subtitle="2:3 covers with skeleton shimmer, fade-in, fallback typography, and snap scrolling."
        >
          {CATALOG.slice(0, 8).map((book, idx) => (
            <div key={book.path} className={styles.bookDemo}>
              <BookCover
                src={idx === 2 ? undefined : coverSrc(book)}
                title={book.title}
                author={book.author}
                readTimeBadge={readTime(book.words)}
                owned={idx === 0}
              />
              <div className={styles.bookTitle}>{book.title}</div>
              <div className={styles.bookAuthor}>{book.author}</div>
            </div>
          ))}
        </Carousel>

        <section>
          <SectionHeader title="Skeleton Loading Placeholders" />
          <div style={{display: 'flex', flexDirection: 'column', gap: 'var(--space-6)'}}>
            <SkeletonShelfRow count={6} />
            <SkeletonFactRow count={3} />
          </div>
        </section>

        <Sheet
          open={drawerOpen}
          onClose={() => setDrawerOpen(false)}
          title="Drawer Sheet (480px Desktop)"
          desktopMode="drawer"
        >
          <p className="type-body" style={{margin: 0}}>
            Slides in from the right on desktop and rises from the bottom with a drag handle on mobile.
          </p>
        </Sheet>

        <Sheet
          open={modalOpen}
          onClose={() => setModalOpen(false)}
          title="Modal Sheet"
          desktopMode="modal"
        >
          <p className="type-body" style={{margin: 0}}>
            Scales cleanly from 0.96 on desktop and slides up from the bottom on mobile.
          </p>
        </Sheet>
      </main>
    </PageTransition>
  );
}
