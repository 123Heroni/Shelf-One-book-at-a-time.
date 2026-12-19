import {RecapSlide} from './recommendations';

function drawWrappedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
  maxLines: number = 4,
): number {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = '';

  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      line = candidate;
    } else {
      if (line) lines.push(line);
      line = word;
      if (lines.length === maxLines - 1) break;
    }
  }
  if (line && lines.length < maxLines) {
    lines.push(line);
  }

  lines.forEach((entry, idx) => {
    ctx.fillText(entry, x, y + idx * lineHeight);
  });

  return y + lines.length * lineHeight;
}

export async function renderRecapCardPng(params: {
  slide: RecapSlide;
  periodLabel: string;
  readerName?: string;
}): Promise<Blob> {
  const width = 1080;
  const height = 1350;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context is unavailable.');
  }

  // Background base
  ctx.fillStyle = '#101110';
  ctx.fillRect(0, 0, width, height);

  // Subtle lime radial glow top-right
  const glow = ctx.createRadialGradient(880, 180, 40, 880, 180, 640);
  glow.addColorStop(0, 'rgba(215, 238, 162, 0.2)');
  glow.addColorStop(1, 'rgba(16, 17, 16, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, height);

  // Inner card panel
  const pad = 72;
  const cardX = pad;
  const cardY = pad;
  const cardW = width - pad * 2;
  const cardH = height - pad * 2;
  const r = 36;

  ctx.beginPath();
  ctx.moveTo(cardX + r, cardY);
  ctx.lineTo(cardX + cardW - r, cardY);
  ctx.quadraticCurveTo(cardX + cardW, cardY, cardX + cardW, cardY + r);
  ctx.lineTo(cardX + cardW, cardY + cardH - r);
  ctx.quadraticCurveTo(cardX + cardW, cardY + cardH, cardX + cardW - r, cardY + cardH);
  ctx.lineTo(cardX + r, cardY + cardH);
  ctx.quadraticCurveTo(cardX, cardY + cardH, cardX, cardY + cardH - r);
  ctx.lineTo(cardX, cardY + r);
  ctx.quadraticCurveTo(cardX, cardY, cardX + r, cardY);
  ctx.closePath();
  ctx.fillStyle = '#151614';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#2b2d28';
  ctx.stroke();

  const innerX = cardX + 64;
  const maxTextW = cardW - 128;

  // Brand + Period header
  ctx.fillStyle = '#d7eea2';
  ctx.font = '700 28px system-ui, -apple-system, sans-serif';
  const brandTitle = params.readerName ? `${params.readerName}'s Shelf` : 'Shelf';
  ctx.fillText(brandTitle.toUpperCase(), innerX, cardY + 88);

  ctx.fillStyle = '#aaa99f';
  ctx.font = '500 26px system-ui, -apple-system, sans-serif';
  ctx.fillText(params.periodLabel, innerX, cardY + 132);

  // Slide eyebrow
  ctx.fillStyle = '#d7eea2';
  ctx.font = '700 24px system-ui, -apple-system, sans-serif';
  ctx.fillText(params.slide.eyebrow.toUpperCase(), innerX, cardY + 300);

  // Slide headline
  ctx.fillStyle = '#f1f1e9';
  ctx.font = '400 76px Georgia, serif';
  const afterHeadlineY = drawWrappedText(
    ctx,
    params.slide.headline,
    innerX,
    cardY + 392,
    maxTextW,
    92,
    3,
  );

  // Highlighted metric pill text
  ctx.fillStyle = '#d7eea2';
  ctx.font = '700 40px system-ui, -apple-system, sans-serif';
  const afterMetricY = drawWrappedText(
    ctx,
    params.slide.metric,
    innerX,
    Math.max(afterHeadlineY + 42, cardY + 560),
    maxTextW,
    52,
    2,
  );

  // Caption body
  ctx.fillStyle = '#f1f1e9';
  ctx.font = '400 34px Georgia, serif';
  drawWrappedText(
    ctx,
    params.slide.caption,
    innerX,
    afterMetricY + 54,
    maxTextW,
    50,
    5,
  );

  // Divider line & footer
  ctx.strokeStyle = '#2b2d28';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(innerX, cardY + cardH - 120);
  ctx.lineTo(cardX + cardW - 64, cardY + cardH - 120);
  ctx.stroke();

  ctx.fillStyle = '#aaa99f';
  ctx.font = '500 24px system-ui, -apple-system, sans-serif';
  ctx.fillText(params.slide.footer, innerX, cardY + cardH - 68);

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Could not export card image.'));
    }, 'image/png');
  });
}

export interface RippleCardNoteInput {
  text: string;
  chapterLabel: string;
}

export async function renderRippleCardPng(params: {
  bookTitle: string;
  author?: string;
  chapterLabel: string;
  quote: string;
  notes: RippleCardNoteInput[];
  readerName?: string;
}): Promise<Blob> {
  const width = 1080;
  const height = 1350;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context is unavailable.');
  }

  ctx.fillStyle = '#101110';
  ctx.fillRect(0, 0, width, height);

  const glow = ctx.createRadialGradient(860, 210, 40, 860, 210, 620);
  glow.addColorStop(0, 'rgba(215, 238, 162, 0.18)');
  glow.addColorStop(1, 'rgba(16, 17, 16, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, height);

  const pad = 72;
  const cardX = pad;
  const cardY = pad;
  const cardW = width - pad * 2;
  const cardH = height - pad * 2;
  const r = 36;

  ctx.beginPath();
  ctx.moveTo(cardX + r, cardY);
  ctx.lineTo(cardX + cardW - r, cardY);
  ctx.quadraticCurveTo(cardX + cardW, cardY, cardX + cardW, cardY + r);
  ctx.lineTo(cardX + cardW, cardY + cardH - r);
  ctx.quadraticCurveTo(cardX + cardW, cardY + cardH, cardX + cardW - r, cardY + cardH);
  ctx.lineTo(cardX + r, cardY + cardH);
  ctx.quadraticCurveTo(cardX, cardY + cardH, cardX, cardY + cardH - r);
  ctx.lineTo(cardX, cardY + r);
  ctx.quadraticCurveTo(cardX, cardY, cardX + r, cardY);
  ctx.closePath();
  ctx.fillStyle = '#151614';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#2b2d28';
  ctx.stroke();

  const innerX = cardX + 64;
  const maxTextW = cardW - 128;

  ctx.fillStyle = '#d7eea2';
  ctx.font = '700 26px system-ui, -apple-system, sans-serif';
  const brand = params.readerName ? `${params.readerName}'s Shelf` : 'Shelf Ripple Notes';
  ctx.fillText(brand.toUpperCase(), innerX, cardY + 86);

  ctx.fillStyle = '#aaa99f';
  ctx.font = '500 24px system-ui, -apple-system, sans-serif';
  ctx.fillText(params.chapterLabel, innerX, cardY + 128);

  // Quote accent rail
  const quoteTop = cardY + 198;
  ctx.fillStyle = '#f1f1e9';
  ctx.font = '400 44px Georgia, serif';
  const quoteText = `"${params.quote.trim()}"`;
  const maxQuoteLines = params.notes.length > 0 ? 6 : 10;
  const afterQuoteY = drawWrappedText(
    ctx,
    quoteText,
    innerX + 28,
    quoteTop,
    maxTextW - 28,
    58,
    maxQuoteLines,
  );

  ctx.fillStyle = '#d7eea2';
  ctx.fillRect(innerX, quoteTop - 36, 6, Math.max(48, afterQuoteY - quoteTop + 14));

  let cursorY = afterQuoteY + 46;
  const selectedNotes = params.notes.slice(0, 2);
  if (selectedNotes.length > 0) {
    ctx.strokeStyle = '#2b2d28';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(innerX, cursorY - 18);
    ctx.lineTo(cardX + cardW - 64, cursorY - 18);
    ctx.stroke();

    for (const note of selectedNotes) {
      if (cursorY > cardY + cardH - 190) break;
      ctx.fillStyle = '#d7eea2';
      ctx.font = '700 21px system-ui, -apple-system, sans-serif';
      ctx.fillText(`FROM ${note.chapterLabel.toUpperCase()}`, innerX, cursorY + 18);

      ctx.fillStyle = '#f1f1e9';
      ctx.font = '400 30px system-ui, -apple-system, sans-serif';
      cursorY = drawWrappedText(
        ctx,
        note.text.trim(),
        innerX,
        cursorY + 60,
        maxTextW,
        42,
        4,
      );
      cursorY += 28;
    }
  }

  ctx.strokeStyle = '#2b2d28';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(innerX, cardY + cardH - 122);
  ctx.lineTo(cardX + cardW - 64, cardY + cardH - 122);
  ctx.stroke();

  ctx.fillStyle = '#f1f1e9';
  ctx.font = '600 26px system-ui, -apple-system, sans-serif';
  ctx.fillText(params.bookTitle.slice(0, 56), innerX, cardY + cardH - 76);

  if (params.author) {
    ctx.fillStyle = '#aaa99f';
    ctx.font = '400 22px system-ui, -apple-system, sans-serif';
    ctx.fillText(params.author.slice(0, 64), innerX, cardY + cardH - 44);
  }

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Could not export Ripple card image.'));
    }, 'image/png');
  });
}
