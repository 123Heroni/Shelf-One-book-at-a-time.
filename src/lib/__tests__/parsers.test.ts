import {describe, expect, it} from 'vitest';
import {csvRows} from '../csv';
import {bookProgress, loadBook, sanitizeChapterHtml} from '../epub';
import {parseMarkdown} from '../markdown';
import {parseOffice} from '../office';
import {readZip, resolvePath} from '../zip';
import {buildTestZip} from '../../test/zipHelper';

describe('zip parser', () => {
  it('reads stored and deflated entries from a ZIP archive', async () => {
    const zipBytes = buildTestZip([
      {path: 'hello.txt', content: 'Hello Shelf!', deflate: false},
      {path: 'nested/note.txt', content: 'Compressed content here repeated repeated', deflate: true},
    ]);
    const zip = await readZip(zipBytes);
    expect(zip.entries.size).toBe(2);
    expect(await zip.text('hello.txt')).toBe('Hello Shelf!');
    expect(await zip.text('nested/note.txt')).toBe('Compressed content here repeated repeated');
  });

  it('rejects non-zip data and path traversal in resolvePath', async () => {
    await expect(readZip(new Uint8Array([1, 2, 3, 4, 5]))).rejects.toThrow(/ZIP/);
    expect(resolvePath('OEBPS/text/ch1.xhtml', '../images/pic.jpg')).toBe('OEBPS/images/pic.jpg');
  });
});

describe('epub parser & safety', () => {
  it('loads metadata, chapters, TOC names, and computes weighted progress', async () => {
    const epubBytes = buildTestZip([
      {
        path: 'META-INF/container.xml',
        content: `<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>`,
      },
      {
        path: 'OEBPS/content.opf',
        content: `<?xml version="1.0"?><package xmlns="http://www.idpf.org/2007/opf" version="3.0">
          <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
            <dc:title>Test Odyssey</dc:title>
            <dc:creator>Ada Reader</dc:creator>
          </metadata>
          <manifest>
            <item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>
            <item id="c1" href="ch1.xhtml" media-type="application/xhtml+xml"/>
            <item id="c2" href="ch2.xhtml" media-type="application/xhtml+xml"/>
          </manifest>
          <spine><itemref idref="c1"/><itemref idref="c2"/></spine>
        </package>`,
      },
      {
        path: 'OEBPS/nav.xhtml',
        content: `<html><body><nav epub:type="toc"><ol><li><a href="ch1.xhtml">Beginning</a></li><li><a href="ch2.xhtml">Ending</a></li></ol></nav></body></html>`,
      },
      {path: 'OEBPS/ch1.xhtml', content: '<html><body><p>Short</p></body></html>'},
      {
        path: 'OEBPS/ch2.xhtml',
        content: '<html><body><p>Much longer second chapter with extra text for weighting.</p></body></html>',
      },
    ]);

    const copy = new Uint8Array(epubBytes.byteLength);
    copy.set(epubBytes);
    const book = await loadBook(new Blob([copy], {type: 'application/epub+zip'}));
    expect(book.title).toBe('Test Odyssey');
    expect(book.author).toBe('Ada Reader');
    expect(book.chapters).toEqual(['OEBPS/ch1.xhtml', 'OEBPS/ch2.xhtml']);
    expect(book.names.get('OEBPS/ch1.xhtml')).toBe('Beginning');

    // Chapter 1 is smaller than Chapter 2, so midpoint of ch1 is less than half of ch1+ch2
    const p1 = bookProgress(book, 0, 0.5);
    const p2 = bookProgress(book, 1, 0);
    expect(p1).toBeGreaterThan(0);
    expect(p1).toBeLessThan(p2);
    expect(bookProgress(book, 1, 1)).toBe(1);
  });

  it('strips scripts, styles, iframes and unsafe tags from chapter HTML', async () => {
    const mockBook = {
      chapters: ['OEBPS/ch1.xhtml', 'OEBPS/ch2.xhtml'],
      zip: {
        entries: new Map(),
        read: async () => new Uint8Array(),
        text: async () => '',
      },
    };
    const nodes = await sanitizeChapterHtml(
      `<html>
        <head><style>body{color:red}</style></head>
        <body>
          <script>alert("xss")</script>
          <iframe src="https://evil.test"></iframe>
          <p id="p1" onclick="evil()">Hello <a href="ch2.xhtml#sec">Next</a> and <strong>bold</strong></p>
        </body>
      </html>`,
      mockBook,
      'OEBPS/ch1.xhtml',
      [],
    );

    const serialized = JSON.stringify(nodes);
    expect(serialized).not.toContain('alert');
    expect(serialized).not.toContain('evil.test');
    expect(serialized).not.toContain('color:red');
    expect(serialized).toContain('"tag":"p"');
    expect(serialized).toContain('"anchor":"p1"');
    expect(serialized).toContain('"internalLink":{"chapter":1,"hash":"sec"}');
  });
});

describe('markdown parser', () => {
  it('parses headings, lists with tasks, blockquotes, code fences, and safe links', () => {
    const blocks = parseMarkdown(
      [
        '# Heading One',
        '',
        '> Quoted **bold** text',
        '',
        '- [ ] Unchecked',
        '- [x] Checked [link](https://example.com)',
        '- Ignored [bad](javascript:alert(1))',
        '',
        '```ts',
        'const x = 1;',
        '```',
      ].join('\n'),
    );

    expect(blocks[0]).toMatchObject({type: 'heading', level: 1});
    expect(blocks[1]).toMatchObject({type: 'blockquote'});
    expect(blocks[2]).toMatchObject({type: 'list', ordered: false});
    const listBlock = blocks[2];
    if (listBlock.type === 'list') {
      expect(listBlock.items[0][0]).toEqual({type: 'text', value: '☐ Unchecked'});
      expect(JSON.stringify(listBlock.items[1])).toContain('https://example.com');
      expect(JSON.stringify(listBlock.items[2])).not.toContain('javascript:');
    }
    expect(blocks[3]).toEqual({type: 'codeblock', code: 'const x = 1;'});
  });
});

describe('csv parser', () => {
  it('handles quoted commas, escaped quotes, and CRLF newlines', () => {
    const rows = csvRows('name,quote\r\n"Ada, Lovelace","She said ""hello"""\r\nAlan,42', ',');
    expect(rows).toEqual([
      ['name', 'quote'],
      ['Ada, Lovelace', 'She said "hello"'],
      ['Alan', '42'],
    ]);
  });
});

describe('office parser', () => {
  it('parses DOCX headings, formatted runs, lists, and tables', async () => {
    const docxBytes = buildTestZip([
      {
        path: 'word/styles.xml',
        content: `<?xml version="1.0"?><w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:style w:styleId="Heading1"><w:name w:val="heading 1"/></w:style></w:styles>`,
      },
      {
        path: 'word/document.xml',
        content: `<?xml version="1.0"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>
          <w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>Report</w:t></w:r></w:p>
          <w:p><w:r><w:rPr><w:b/></w:rPr><w:t>Bold</w:t></w:r><w:r><w:t> plain</w:t></w:r></w:p>
          <w:tbl><w:tr><w:tc><w:p><w:r><w:t>Cell 1</w:t></w:r></w:p></w:tc></w:tr></w:tbl>
        </w:body></w:document>`,
      },
    ]);
    const copy = new Uint8Array(docxBytes.byteLength);
    copy.set(docxBytes);
    const blocks = await parseOffice(new Blob([copy]), 'docx');
    expect(blocks[0]).toMatchObject({type: 'heading', level: 1});
    expect(blocks[1]).toMatchObject({type: 'paragraph'});
    expect(blocks[2]).toMatchObject({type: 'table'});
  });

  it('parses XLSX sheets and shared strings', async () => {
    const xlsxBytes = buildTestZip([
      {
        path: 'xl/workbook.xml',
        content: `<?xml version="1.0"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Books" sheetId="1" r:id="rId1"/></sheets></workbook>`,
      },
      {
        path: 'xl/_rels/workbook.xml.rels',
        content: `<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Target="worksheets/sheet1.xml"/></Relationships>`,
      },
      {
        path: 'xl/sharedStrings.xml',
        content: `<?xml version="1.0"?><sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><si><t>Title</t></si></sst>`,
      },
      {
        path: 'xl/worksheets/sheet1.xml',
        content: `<?xml version="1.0"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData><row><c r="A1" t="s"><v>0</v></c><c r="B1"><v>1897</v></c></row></sheetData></worksheet>`,
      },
    ]);
    const copy = new Uint8Array(xlsxBytes.byteLength);
    copy.set(xlsxBytes);
    const blocks = await parseOffice(new Blob([copy]), 'xlsx');
    expect(blocks[0]).toEqual({type: 'heading', level: 2, children: [{type: 'text', value: 'Books'}]});
    expect(blocks[1]).toEqual({
      type: 'table',
      rows: [[[{type: 'text', value: 'Title'}], [{type: 'text', value: '1897'}]]],
    });
  });
});
