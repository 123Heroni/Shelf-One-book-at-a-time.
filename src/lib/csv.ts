export function csvRows(source: string, separator: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;

  for (let i = 0; i < source.length; i++) {
    const char = source[i];
    if (char === '"') {
      if (quoted && source[i + 1] === '"') {
        field += '"';
        i++;
      } else if (quoted || field === '') {
        quoted = !quoted;
      } else {
        field += char;
      }
    } else if (!quoted && char === separator) {
      row.push(field);
      field = '';
    } else if (!quoted && (char === '\n' || char === '\r')) {
      rows.push([...row, field]);
      row = [];
      field = '';
      if (char === '\r' && source[i + 1] === '\n') i++;
    } else {
      field += char;
    }
  }
  if (field || row.length) rows.push([...row, field]);
  return rows;
}
