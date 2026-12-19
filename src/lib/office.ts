import {parseXml, readZip, resolvePath, sortedPaths, xmlFirst, xmlNodes, ZipArchive} from './zip';

export type OfficeInline =
  | {type: 'text'; value: string}
  | {type: 'br'}
  | {type: 'strong'; children: OfficeInline[]}
  | {type: 'em'; children: OfficeInline[]}
  | {type: 'u'; children: OfficeInline[]}
  | {type: 's'; children: OfficeInline[]};

export type OfficeBlock =
  | {type: 'heading'; level: 1 | 2 | 3 | 4 | 5 | 6; children: OfficeInline[]}
  | {type: 'paragraph'; children: OfficeInline[]}
  | {type: 'list'; items: OfficeInline[][]}
  | {type: 'table'; rows: OfficeInline[][][]};

export type OfficeFileType = 'docx' | 'xlsx' | 'pptx' | 'odt' | 'ods' | 'odp';

const directChildren = (node: Element | null | undefined, name: string): Element[] =>
  Array.from(node?.children || []).filter((child) => child.localName === name);

const wordValue = (node: Element | undefined): string | undefined =>
  node?.getAttribute('w:val') ??
  Array.from(node?.attributes || []).find((attr) => attr.localName === 'val')?.value;

const wordOn = (node: Element | undefined): boolean =>
  !!node && !['0', 'false', 'none', 'off'].includes(String(wordValue(node)).toLowerCase());

function inlineTextLength(nodes: OfficeInline[]): string {
  return nodes
    .map((n) => (n.type === 'text' ? n.value : n.type === 'br' ? '\n' : inlineTextLength(n.children)))
    .join('');
}

function hasBreak(nodes: OfficeInline[]): boolean {
  return nodes.some((n) => n.type === 'br' || ('children' in n && hasBreak(n.children)));
}

async function parseWordDocument(zip: ZipArchive): Promise<OfficeBlock[]> {
  const doc = parseXml(await zip.text('word/document.xml'));
  const styles = new Map<string, string>();
  if (zip.entries.has('word/styles.xml')) {
    try {
      for (const style of xmlNodes(parseXml(await zip.text('word/styles.xml')), 'style')) {
        const id = Array.from(style.attributes).find((attr) => attr.localName === 'styleId')?.value;
        if (id) {
          styles.set(id, (wordValue(xmlFirst(style, 'name')) || id).toLowerCase());
        }
      }
    } catch {
      /* Styles only improve headings. */
    }
  }

  const headingLevel = (paragraph: Element): number => {
    const id = wordValue(xmlFirst(directChildren(paragraph, 'pPr')[0], 'pStyle'));
    if (!id) return 0;
    const name = styles.get(id) || id.toLowerCase();
    if (name === 'title') return 1;
    if (name === 'subtitle') return 2;
    const level = name.match(/heading\s*(\d)/);
    return level ? Math.min(6, Number(level[1])) : 0;
  };

  function parseRuns(paragraph: Element, target: OfficeInline[]): void {
    for (const child of Array.from(paragraph.children)) {
      if (child.localName === 'hyperlink' || child.localName === 'smartTag' || child.localName === 'ins') {
        parseRuns(child, target);
        continue;
      }
      if (child.localName !== 'r') continue;
      const properties = directChildren(child, 'rPr')[0];
      const runNodes: OfficeInline[] = [];
      for (const part of Array.from(child.children)) {
        if (part.localName === 't') runNodes.push({type: 'text', value: part.textContent ?? ''});
        else if (part.localName === 'tab') runNodes.push({type: 'text', value: '\t'});
        else if (part.localName === 'br' || part.localName === 'cr') runNodes.push({type: 'br'});
      }
      let wrapped: OfficeInline[] = runNodes;
      const wrappers: Array<['b' | 'i' | 'u' | 'strike', 'strong' | 'em' | 'u' | 's']> = [
        ['strike', 's'],
        ['u', 'u'],
        ['i', 'em'],
        ['b', 'strong'],
      ];
      for (const [xmlName, tagType] of wrappers) {
        const flag = directChildren(properties, xmlName)[0];
        if (flag && (xmlName !== 'u' || wordValue(flag) !== 'none') && wordOn(flag)) {
          wrapped = [{type: tagType, children: wrapped}];
        }
      }
      target.push(...wrapped);
    }
  }

  const blocks: OfficeBlock[] = [];
  let activeList: {type: 'list'; items: OfficeInline[][]} | null = null;

  function parseBlock(node: Element): void {
    if (node.localName === 'sdt') {
      for (const child of Array.from(directChildren(node, 'sdtContent')[0]?.children || [])) {
        parseBlock(child);
      }
      return;
    }
    if (node.localName === 'tbl') {
      activeList = null;
      const rows: OfficeInline[][][] = [];
      for (const row of directChildren(node, 'tr')) {
        const cells: OfficeInline[][] = [];
        for (const cell of directChildren(row, 'tc')) {
          const cellInlines: OfficeInline[] = [];
          for (const [index, paragraph] of xmlNodes(cell, 'p').entries()) {
            if (index > 0) cellInlines.push({type: 'br'});
            parseRuns(paragraph, cellInlines);
          }
          cells.push(cellInlines);
        }
        rows.push(cells);
      }
      blocks.push({type: 'table', rows});
      return;
    }
    if (node.localName !== 'p') return;
    const level = headingLevel(node);
    const isListItem = !level && Boolean(xmlFirst(directChildren(node, 'pPr')[0], 'numPr'));
    const children: OfficeInline[] = [];
    parseRuns(node, children);
    if (!inlineTextLength(children).trim() && !hasBreak(children)) {
      if (!isListItem) activeList = null;
      return;
    }
    if (isListItem) {
      if (!activeList) {
        activeList = {type: 'list', items: []};
        blocks.push(activeList);
      }
      activeList.items.push(children);
    } else if (level > 0) {
      activeList = null;
      blocks.push({
        type: 'heading',
        level: Math.min(6, Math.max(1, level)) as 1 | 2 | 3 | 4 | 5 | 6,
        children,
      });
    } else {
      activeList = null;
      blocks.push({type: 'paragraph', children});
    }
  }

  for (const node of Array.from(xmlFirst(doc, 'body')?.children || [])) {
    parseBlock(node);
  }
  return blocks;
}

export async function parseOffice(file: Blob, type: OfficeFileType): Promise<OfficeBlock[]> {
  const zip = await readZip(file);
  const blocks: OfficeBlock[] = [];

  if (type === 'docx') {
    blocks.push(...(await parseWordDocument(zip)));
  } else if (type === 'odt') {
    const doc = parseXml(await zip.text('content.xml'));
    for (const paragraph of xmlNodes(doc, 'p')) {
      blocks.push({type: 'paragraph', children: [{type: 'text', value: paragraph.textContent ?? ''}]});
    }
  } else if (type === 'pptx') {
    const slides = sortedPaths(zip, /^ppt\/slides\/slide\d+\.xml$/);
    for (const [index, path] of slides.entries()) {
      const doc = parseXml(await zip.text(path));
      blocks.push({type: 'heading', level: 2, children: [{type: 'text', value: `Slide ${index + 1}`}]});
      for (const paragraph of xmlNodes(doc, 'p')) {
        const value = xmlNodes(paragraph, 't')
          .map((node) => node.textContent ?? '')
          .join('');
        if (value) blocks.push({type: 'paragraph', children: [{type: 'text', value}]});
      }
    }
  } else if (type === 'xlsx') {
    const workbookPath = 'xl/workbook.xml';
    const workbook = parseXml(await zip.text(workbookPath));
    const relations = parseXml(await zip.text('xl/_rels/workbook.xml.rels'));
    const paths = new Map(
      xmlNodes(relations, 'Relationship').map((node) => [
        node.getAttribute('Id') ?? '',
        node.getAttribute('Target') ?? '',
      ]),
    );
    const shared = zip.entries.has('xl/sharedStrings.xml')
      ? xmlNodes(parseXml(await zip.text('xl/sharedStrings.xml')), 'si').map((node) =>
          xmlNodes(node, 't')
            .map((text) => text.textContent ?? '')
            .join(''),
        )
      : [];
    for (const sheet of xmlNodes(workbook, 'sheet')) {
      const id = Array.from(sheet.attributes).find((attr) => attr.localName === 'id')?.value ?? '';
      const target = paths.get(id);
      if (!target) continue;
      const data = parseXml(await zip.text(resolvePath(workbookPath, target)));
      const sheetName = sheet.getAttribute('name') || 'Sheet';
      blocks.push({type: 'heading', level: 2, children: [{type: 'text', value: sheetName}]});
      const rows = xmlNodes(data, 'row').map((row) => {
        const values: string[] = [];
        for (const cell of xmlNodes(row, 'c')) {
          const column = (cell.getAttribute('r') || '').match(/^[A-Z]+/)?.[0];
          const position = column
            ? [...column].reduce((sum, letter) => sum * 26 + letter.charCodeAt(0) - 64, 0) - 1
            : values.length;
          const value = xmlFirst(cell, 'v')?.textContent || '';
          const cellType = cell.getAttribute('t');
          if (position < 16384) {
            values[position] =
              cellType === 's'
                ? shared[Number(value)] || ''
                : cellType === 'inlineStr'
                  ? xmlFirst(cell, 'is')?.textContent || ''
                  : value;
          }
        }
        return Array.from(values, (value): OfficeInline[] => [{type: 'text', value: value ?? ''}]);
      });
      blocks.push({type: 'table', rows});
    }
  } else {
    const document = parseXml(await zip.text('content.xml'));
    if (type === 'ods') {
      for (const sheet of xmlNodes(document, 'table')) {
        const name =
          Array.from(sheet.attributes).find((attr) => attr.localName === 'name')?.value || 'Sheet';
        blocks.push({type: 'heading', level: 2, children: [{type: 'text', value: name}]});
        const rows = xmlNodes(sheet, 'table-row').map((row) =>
          Array.from(row.children)
            .filter((cell) => cell.localName.endsWith('table-cell'))
            .flatMap((cell) => {
              const repeatAttr = Array.from(cell.attributes).find(
                (attr) => attr.localName === 'number-columns-repeated',
              )?.value;
              const repeat = Number(repeatAttr) || 1;
              const text = xmlNodes(cell, 'p')
                .map((p) => p.textContent ?? '')
                .join(' ');
              return Array.from({length: Math.min(256, Math.max(1, repeat))}, (): OfficeInline[] => [
                {type: 'text', value: text},
              ]);
            }),
        );
        blocks.push({type: 'table', rows});
      }
    } else {
      for (const [index, page] of xmlNodes(document, 'page').entries()) {
        blocks.push({type: 'heading', level: 2, children: [{type: 'text', value: `Slide ${index + 1}`}]});
        for (const paragraph of xmlNodes(page, 'p')) {
          blocks.push({type: 'paragraph', children: [{type: 'text', value: paragraph.textContent ?? ''}]});
        }
      }
    }
  }

  if (!blocks.length) {
    blocks.push({
      type: 'paragraph',
      children: [{type: 'text', value: 'There is no content Shelf can preview in this document.'}],
    });
  }
  return blocks;
}
