import {BookOpen, ExternalLink} from 'lucide-react';
import {useEffect, useState} from 'react';
import {relatedBook} from '../../data/catalog';
import {offlineFacts, yearLabel, yearsAgo} from '../../lib/habit';
import {useShelfStore} from '../../store/useShelfStore';
import {Carousel, Pill, SectionHeader, SkeletonFactRow} from '../../ui';
import styles from './TodayPage.module.css';

export function HistoryFacts() {
  const liveFacts = useShelfStore((s) => s.liveFacts);
  const factsLoading = useShelfStore((s) => s.factsLoading);
  const loadTodayFacts = useShelfStore((s) => s.loadTodayFacts);
  const openBookSheet = useShelfStore((s) => s.openBookSheet);
  const [expanded, setExpanded] = useState<Record<number, boolean>>({});

  useEffect(() => {
    void loadTodayFacts();
  }, [loadTodayFacts]);

  const facts = liveFacts?.length ? liveFacts : offlineFacts();
  const isLive = Boolean(liveFacts?.length);

  if (factsLoading && !liveFacts) {
    return (
      <section aria-label="On this day in history">
        <SectionHeader
          title="On this day in history"
          action={
            <span className="type-small" id="facts-source" style={{color: 'var(--muted)'}}>
              Loading...
            </span>
          }
        />
        <SkeletonFactRow count={3} />
      </section>
    );
  }

  return (
    <div id="facts" aria-label="History facts">
      <Carousel
        variant="fact"
        title="On this day in history"
        headerAction={
          <span className="type-small" id="facts-source" style={{color: 'var(--muted)'}}>
            {isLive ? 'From Wikipedia' : 'Offline picks'}
          </span>
        }
      >
        {facts.map((fact, idx) => {
          const hasAllowedImage =
            Boolean(fact.image) && /^https:\/\/upload\.wikimedia\.org\//.test(fact.image ?? '');
          const related = relatedBook(`${fact.text} ${fact.topic || ''}`);
          const isExpanded = Boolean(expanded[idx]);
          const isLong = fact.text.length > 135;

          return (
            <article key={`${fact.year}-${idx}`} className={styles.factCard}>
              <div className={styles.factMedia}>
                {hasAllowedImage ? (
                  <img
                    src={fact.image}
                    alt=""
                    loading="lazy"
                    decoding="async"
                    className={styles.factPhoto}
                  />
                ) : (
                  <span className={styles.factEmojiFallback} aria-hidden="true">
                    {fact.emoji || '🏛️'}
                  </span>
                )}
              </div>

              <div className={styles.factBody}>
                <div className={styles.factTop}>
                  <Pill tone="neutral">{yearLabel(fact.year)}</Pill>
                  <span className={styles.factAgo}>
                    {yearsAgo(fact.year).toLocaleString()} yrs ago{fact.offline ? '' : ' today'}
                  </span>
                </div>

                <p className={[styles.factText, !isExpanded ? styles.factTextClamped : ''].filter(Boolean).join(' ')}>
                  {fact.text}
                </p>

                {isLong && (
                  <button
                    type="button"
                    className={styles.factReadMore}
                    onClick={() => setExpanded((prev) => ({...prev, [idx]: !prev[idx]}))}
                  >
                    {isExpanded ? 'Show less' : 'Read more'}
                  </button>
                )}

                {(fact.link || related) && (
                  <div className={styles.factLinks}>
                    {fact.link && (
                      <a
                        className={styles.factLinkBtn}
                        href={fact.link}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        Rabbit hole <ExternalLink size={14} strokeWidth={1.75} />
                      </a>
                    )}
                    {related && (
                      <button
                        type="button"
                        className={styles.factLinkBtn}
                        onClick={() => openBookSheet(related)}
                      >
                        <BookOpen size={14} strokeWidth={1.75} />
                        {related.title.split(':')[0]}
                      </button>
                    )}
                  </div>
                )}
              </div>
            </article>
          );
        })}
      </Carousel>
    </div>
  );
}
