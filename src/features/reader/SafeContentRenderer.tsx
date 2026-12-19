import React, {createElement} from 'react';
import {SafeNode} from '../../lib/epub';
import {InlineNode, MarkdownBlock} from '../../lib/markdown';
import {OfficeBlock, OfficeInline} from '../../lib/office';
import styles from './ReaderPage.module.css';

interface SafeChapterProps {
  nodes: SafeNode[];
  onJump: (chapter: number, hash: string) => void;
}

const VOID_TAGS = new Set(['br', 'hr', 'img']);

function renderSafeNode(
  node: SafeNode,
  key: string,
  onJump: (chapter: number, hash: string) => void,
): React.ReactNode {
  if (node.type === 'text') return node.value;

  const props: Record<string, unknown> = {key};
  if (node.anchor) props['data-anchor'] = node.anchor;

  if (node.tag === 'img') {
    props.alt = node.alt || '';
    if (node.src) props.src = node.src;
    return createElement('img', props);
  }

  if (node.tag === 'a' && node.internalLink) {
    const {chapter, hash} = node.internalLink;
    props.href = '#';
    props.onClick = (event: React.MouseEvent<HTMLAnchorElement>) => {
      event.preventDefault();
      onJump(chapter, hash);
    };
  }

  if (VOID_TAGS.has(node.tag)) {
    return createElement(node.tag, props);
  }

  return createElement(
    node.tag,
    props,
    node.children.map((child, i) => renderSafeNode(child, `${key}-${i}`, onJump)),
  );
}

export function SafeChapterView({nodes, onJump}: SafeChapterProps) {
  return (
    <article className={styles.reading}>
      {nodes.map((node, i) => renderSafeNode(node, `n-${i}`, onJump))}
    </article>
  );
}

function renderMdInline(nodes: InlineNode[], key: string): React.ReactNode {
  return nodes.map((node, i) => {
    const k = `${key}-${i}`;
    switch (node.type) {
      case 'text':
        return node.value;
      case 'code':
        return <code key={k}>{node.value}</code>;
      case 'strong':
        return <strong key={k}>{renderMdInline(node.children, k)}</strong>;
      case 'em':
        return <em key={k}>{renderMdInline(node.children, k)}</em>;
      case 'link':
        return (
          <a key={k} href={node.href} target="_blank" rel="noopener noreferrer">
            {renderMdInline(node.children, k)}
          </a>
        );
    }
  });
}

function renderMdBlock(block: MarkdownBlock, key: string): React.ReactNode {
  switch (block.type) {
    case 'heading':
      return createElement(`h${block.level}`, {key}, renderMdInline(block.children, key));
    case 'paragraph':
      return <p key={key}>{renderMdInline(block.children, key)}</p>;
    case 'codeblock':
      return (
        <pre key={key}>
          <code>{block.code}</code>
        </pre>
      );
    case 'hr':
      return <hr key={key} />;
    case 'list': {
      const ListTag = block.ordered ? 'ol' : 'ul';
      return (
        <ListTag key={key}>
          {block.items.map((item, idx) => (
            <li key={`${key}-li-${idx}`}>{renderMdInline(item, `${key}-li-${idx}`)}</li>
          ))}
        </ListTag>
      );
    }
    case 'blockquote':
      return (
        <blockquote key={key}>
          {block.blocks.map((child, idx) => renderMdBlock(child, `${key}-bq-${idx}`))}
        </blockquote>
      );
  }
}

export function MarkdownView({blocks}: {blocks: MarkdownBlock[]}) {
  return (
    <article className={styles.reading}>
      {blocks.map((block, i) => renderMdBlock(block, `md-${i}`))}
    </article>
  );
}

function renderOfficeInline(nodes: OfficeInline[], key: string): React.ReactNode {
  return nodes.map((node, i) => {
    const k = `${key}-${i}`;
    switch (node.type) {
      case 'text':
        return node.value;
      case 'br':
        return <br key={k} />;
      case 'strong':
        return <strong key={k}>{renderOfficeInline(node.children, k)}</strong>;
      case 'em':
        return <em key={k}>{renderOfficeInline(node.children, k)}</em>;
      case 'u':
        return <u key={k}>{renderOfficeInline(node.children, k)}</u>;
      case 's':
        return <s key={k}>{renderOfficeInline(node.children, k)}</s>;
    }
  });
}

export function OfficeView({blocks}: {blocks: OfficeBlock[]}) {
  return (
    <article className={styles.reading}>
      {blocks.map((block, i) => {
        const key = `off-${i}`;
        switch (block.type) {
          case 'heading':
            return createElement(`h${block.level}`, {key}, renderOfficeInline(block.children, key));
          case 'paragraph':
            return <p key={key}>{renderOfficeInline(block.children, key)}</p>;
          case 'list':
            return (
              <ul key={key}>
                {block.items.map((item, idx) => (
                  <li key={`${key}-li-${idx}`}>{renderOfficeInline(item, `${key}-li-${idx}`)}</li>
                ))}
              </ul>
            );
          case 'table':
            return (
              <table key={key}>
                <tbody>
                  {block.rows.map((row, rIdx) => (
                    <tr key={`${key}-r-${rIdx}`}>
                      {row.map((cell, cIdx) => (
                        <td key={`${key}-c-${rIdx}-${cIdx}`}>
                          {renderOfficeInline(cell, `${key}-c-${rIdx}-${cIdx}`)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            );
        }
      })}
    </article>
  );
}
