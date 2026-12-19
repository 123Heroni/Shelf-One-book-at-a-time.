const ALLOWED_PASTE_TAGS = new Set([
  'h1',
  'h2',
  'h3',
  'p',
  'strong',
  'b',
  'em',
  'i',
  'ul',
  'ol',
  'li',
  'blockquote',
  'a',
  'br',
]);

const STRIP_PASTE_TAGS = new Set(['script', 'style', 'iframe', 'object', 'embed', 'svg']);

export function sanitizeNotebookPasteHtml(html: string): string {
  const parser = new DOMParser();
  const doc = parser.parseFromString(html, 'text/html');
  const outDoc = document.implementation.createHTMLDocument('');

  function cloneSafe(node: ChildNode): Node | null {
    if (node.nodeType === Node.TEXT_NODE) {
      return outDoc.createTextNode(node.textContent || '');
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return null;
    const el = node as Element;
    const tag = el.localName.toLowerCase();
    if (STRIP_PASTE_TAGS.has(tag)) return null;

    if (ALLOWED_PASTE_TAGS.has(tag)) {
      const normalizedTag = tag === 'b' ? 'strong' : tag === 'i' ? 'em' : tag;
      const safeEl = outDoc.createElement(normalizedTag);

      if (normalizedTag === 'a') {
        const href = (el.getAttribute('href') || '').trim();
        if (/^(https?:|mailto:)/i.test(href)) {
          safeEl.setAttribute('href', href);
        }
      }

      for (const child of Array.from(el.childNodes)) {
        const safeChild = cloneSafe(child);
        if (safeChild) safeEl.appendChild(safeChild);
      }
      return safeEl;
    }

    const frag = outDoc.createDocumentFragment();
    for (const child of Array.from(el.childNodes)) {
      const safeChild = cloneSafe(child);
      if (safeChild) frag.appendChild(safeChild);
    }
    return frag;
  }

  const wrapper = outDoc.createElement('div');
  for (const child of Array.from(doc.body.childNodes)) {
    const safeChild = cloneSafe(child);
    if (safeChild) wrapper.appendChild(safeChild);
  }
  return wrapper.innerHTML;
}

export interface TipTapMark {
  type: string;
  attrs?: Record<string, unknown>;
}

export interface TipTapNode {
  type: string;
  attrs?: Record<string, unknown>;
  content?: TipTapNode[];
  marks?: TipTapMark[];
  text?: string;
}

function inlineToMarkdown(nodes: TipTapNode[] = []): string {
  return nodes
    .map((node) => {
      if (node.type === 'hardBreak') return '  \n';
      if (node.type !== 'text') return '';
      let text = node.text || '';
      for (const mark of node.marks || []) {
        if (mark.type === 'bold') text = `**${text}**`;
        else if (mark.type === 'italic') text = `*${text}*`;
        else if (mark.type === 'link' && typeof mark.attrs?.href === 'string') {
          text = `[${text}](${mark.attrs.href})`;
        }
      }
      return text;
    })
    .join('');
}

export function tiptapJsonToMarkdown(title: string, doc: Record<string, unknown>): string {
  const root = doc as unknown as TipTapNode;
  const blocks = (root.content || []).map((node) => {
    switch (node.type) {
      case 'heading': {
        const level = Math.min(3, Math.max(1, Number(node.attrs?.level) || 2));
        return `${'#'.repeat(level)} ${inlineToMarkdown(node.content)}`;
      }
      case 'paragraph':
        return inlineToMarkdown(node.content);
      case 'blockquote': {
        const inner = (node.content || [])
          .map((child) => inlineToMarkdown(child.content))
          .join('\n')
          .split('\n')
          .map((line) => `> ${line}`)
          .join('\n');
        return inner;
      }
      case 'bulletList':
        return (node.content || [])
          .map((li) => {
            const inner = (li.content || [])
              .map((child) => inlineToMarkdown(child.content))
              .join(' ');
            return `- ${inner}`;
          })
          .join('\n');
      case 'orderedList':
        return (node.content || [])
          .map((li, idx) => {
            const inner = (li.content || [])
              .map((child) => inlineToMarkdown(child.content))
              .join(' ');
            return `${idx + 1}. ${inner}`;
          })
          .join('\n');
      default:
        return inlineToMarkdown(node.content);
    }
  });

  const body = blocks.filter((b) => b.length > 0).join('\n\n');
  return `# ${title}\n\n${body}\n`;
}

export function tiptapJsonToPlainText(doc: Record<string, unknown>): string {
  const parts: string[] = [];
  function walk(node: TipTapNode): void {
    if (node.text) parts.push(node.text);
    if (node.content) {
      for (const child of node.content) walk(child);
    }
    if (['paragraph', 'heading', 'blockquote', 'listItem'].includes(node.type)) {
      parts.push('\n');
    }
  }
  walk(doc as unknown as TipTapNode);
  return parts.join('').replace(/\n{3,}/g, '\n\n').trim();
}

export function emptyNotebookDoc(): Record<string, unknown> {
  return {
    type: 'doc',
    content: [{type: 'paragraph'}],
  };
}
