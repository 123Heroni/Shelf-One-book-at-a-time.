export type InlineNode =
  | {type: 'text'; value: string}
  | {type: 'code'; value: string}
  | {type: 'strong'; children: InlineNode[]}
  | {type: 'em'; children: InlineNode[]}
  | {type: 'link'; href: string; children: InlineNode[]};

export type MarkdownBlock =
  | {type: 'heading'; level: 1 | 2 | 3 | 4 | 5 | 6; children: InlineNode[]}
  | {type: 'paragraph'; children: InlineNode[]}
  | {type: 'codeblock'; code: string}
  | {type: 'hr'}
  | {type: 'list'; ordered: boolean; items: InlineNode[][]}
  | {type: 'blockquote'; blocks: MarkdownBlock[]};

export function parseInlineMarkdown(source: string): InlineNode[] {
  const result: InlineNode[] = [];
  const pattern =
    /(`[^`]+`)|(\*\*[^*]+\*\*|__[^_]+__)|(\*[^*\s][^*]*\*|_[^_\s][^_]*_)|(!?\[[^\]]*\]\([^)\s]+(?:\s+"[^"]*")?\))/g;
  let last = 0;
  let match: RegExpExecArray | null;

  while ((match = pattern.exec(source)) !== null) {
    if (match.index > last) {
      result.push({type: 'text', value: source.slice(last, match.index)});
    }
    const token = match[0];
    if (match[1]) {
      result.push({type: 'code', value: token.slice(1, -1)});
    } else if (match[2]) {
      result.push({type: 'strong', children: parseInlineMarkdown(token.slice(2, -2))});
    } else if (match[3]) {
      result.push({type: 'em', children: parseInlineMarkdown(token.slice(1, -1))});
    } else {
      const linkMatch = token.match(/^!?\[([^\]]*)\]\(([^)\s]+)/);
      if (linkMatch) {
        const [, label, href] = linkMatch;
        if (token.startsWith('!')) {
          if (label) result.push({type: 'text', value: `[${label}]`});
        } else if (/^(https?:|mailto:)/i.test(href)) {
          result.push({type: 'link', href, children: parseInlineMarkdown(label)});
        } else {
          result.push(...parseInlineMarkdown(label));
        }
      }
    }
    last = match.index + token.length;
  }

  if (last < source.length) {
    result.push({type: 'text', value: source.slice(last)});
  }
  return result;
}

export function parseMarkdown(source: string): MarkdownBlock[] {
  const blocks: MarkdownBlock[] = [];
  const lines = source.replace(/\r\n?/g, '\n').split('\n');
  let paragraph: string[] = [];
  let list: {type: 'list'; ordered: boolean; items: InlineNode[][]} | null = null;
  let quote: {type: 'blockquote'; blocks: MarkdownBlock[]} | null = null;

  const targetBlocks = (): MarkdownBlock[] => (quote ? quote.blocks : blocks);

  const closeParagraph = (): void => {
    if (!paragraph.length) return;
    targetBlocks().push({type: 'paragraph', children: parseInlineMarkdown(paragraph.join(' '))});
    paragraph = [];
  };

  const closeBlocks = (): void => {
    closeParagraph();
    list = null;
    quote = null;
  };

  for (let i = 0; i < lines.length; i++) {
    let line = lines[i];
    const fence = line.match(/^\s*(```|~~~)/);
    if (fence) {
      closeBlocks();
      const code: string[] = [];
      while (++i < lines.length && !lines[i].trim().startsWith(fence[1])) {
        code.push(lines[i]);
      }
      blocks.push({type: 'codeblock', code: code.join('\n')});
      continue;
    }

    if (!line.trim()) {
      closeBlocks();
      continue;
    }

    if (line.startsWith('>')) {
      if (!quote) {
        closeBlocks();
        quote = {type: 'blockquote', blocks: []};
        blocks.push(quote);
      }
      line = line.replace(/^>\s?/, '');
      if (!line.trim()) {
        closeParagraph();
        continue;
      }
    } else if (quote && !paragraph.length) {
      quote = null;
    }

    const heading = line.match(/^(#{1,6})\s+(.*?)\s*#*\s*$/);
    if (heading) {
      closeParagraph();
      list = null;
      const level = Math.min(6, Math.max(1, heading[1].length)) as 1 | 2 | 3 | 4 | 5 | 6;
      targetBlocks().push({type: 'heading', level, children: parseInlineMarkdown(heading[2])});
      continue;
    }

    if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(line)) {
      closeBlocks();
      blocks.push({type: 'hr'});
      continue;
    }

    const item = line.match(/^\s*([-*+]|\d+[.)])\s+(.*)$/);
    if (item) {
      closeParagraph();
      const ordered = /\d/.test(item[1]);
      if (!list || list.ordered !== ordered) {
        list = {type: 'list', ordered, items: []};
        targetBlocks().push(list);
      }
      const taskText = item[2].replace(/^\[( |x)\]\s+/i, (_all, mark: string) =>
        mark === ' ' ? '☐ ' : '☑ ',
      );
      list.items.push(parseInlineMarkdown(taskText));
      continue;
    }

    if (list && /^\s{2,}/.test(line) && list.items.length > 0) {
      const lastItem = list.items[list.items.length - 1];
      lastItem.push({type: 'text', value: ' '}, ...parseInlineMarkdown(line.trim()));
      continue;
    }

    list = null;
    paragraph.push(line.trim());
  }

  closeParagraph();
  return blocks;
}
