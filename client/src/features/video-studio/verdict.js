export const FRAME = { width: 1080, height: 1920, pictureEnd: 1200, panelEnd: 1512 };
const INK = '#1b1b1d';
const PAPER = '#f2ebdd';
const ACCENT = '#e8591a';
const LIGHT_ACCENT = '#ff854d';
const LINE = '#beb4a4';
const HEADLINE = '"Barlow Condensed", "Arial Narrow", system-ui, sans-serif';
const BODY = 'system-ui, sans-serif';

function fill(ctx, color, x, y, width, height) {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, width, height);
}

function write(ctx, value, x, y, size, width, { color = PAPER, family = BODY, weight = 650 } = {}) {
  ctx.font = `${weight} ${size}px ${family}`;
  ctx.fillStyle = color;
  ctx.fillText(String(value), x, y, width);
}

function title(ctx, value, x, y, width, size, rows, options = {}) {
  ctx.font = `${options.weight || 700} ${size}px ${options.family || HEADLINE}`;
  const words = String(value).trim().split(/\s+/);
  const lines = [''];
  for (const word of words) {
    const last = lines.length - 1;
    const candidate = [lines[last], word].filter(Boolean).join(' ');
    if (!lines[last] || ctx.measureText(candidate).width <= width) lines[last] = candidate;
    else lines.push(word);
  }
  lines.slice(0, rows).forEach((line, index) => {
    const final = index === rows - 1 && lines.length > rows ? line + '…' : line;
    write(ctx, final, x, y + index * size * 1.02, size, width, options);
  });
}

function crop(ctx, media, x, y, width, height) {
  const w = media?.videoWidth || media?.naturalWidth || media?.width;
  const h = media?.videoHeight || media?.naturalHeight || media?.height;
  if (!w || !h) return;
  const scale = Math.max(width / w, height / h);
  const cw = width / scale;
  const ch = height / scale;
  // Favor the top of a portrait take; keep a landscape photo centered.
  const offset = h > w ? 0.28 : 0.5;
  ctx.drawImage(media, (w - cw) * 0.5, (h - ch) * offset, cw, ch, x, y, width, height);
}

export function visualAt({ index, total, elapsed, segment, options, card }) {
  if (!(index > 0 && index < total) || segment < 3) return { kind: 'presenter' };
  const photos = options.photosList || [];
  const last = index === total - 1;
  const photo = photos[index - 1];
  if (last && !photo) return { kind: 'presenter' };
  if (!photo && !(options.stats && card) && !options.featured) return { kind: 'presenter' };
  const duration = Math.min(options.face ? 2.6 : 4, segment * (options.face ? 0.4 : 0.64));
  const start = Math.max(0.5, (segment - duration) * (options.face ? 0.62 : 0.30));
  if (elapsed < start || elapsed >= start + duration) return { kind: 'presenter' };
  return {
    kind: photo ? 'photo' : options.stats && card ? 'stats' : 'quote',
    photo,
    progress: options.motion ? Math.min(1, (elapsed - start) / 0.24) : 1,
  };
}

function lowerThird(ctx, ep, edition, cue, override) {
  const y = FRAME.pictureEnd;
  fill(ctx, PAPER, 0, y, FRAME.width, FRAME.panelEnd - y);
  fill(ctx, ACCENT, 0, y, 12, FRAME.panelEnd - y);
  const free = ep.groupId === 'libre';
  const score = Number.isFinite(cue[3]) && Number.isFinite(cue[4]);
  write(ctx, 'HEXA  /  ' + (free ? 'EN PRIMERA PERSONA' : edition === 'pre' ? 'LA PREVIA' : 'EL VEREDICTO'), 72, y + 54, 34, 680,
    { color: INK, family: HEADLINE, weight: 800 });
  const source = edition === 'pre' ? ep.preSource || ep.source : ep.source;
  if (source) write(ctx, source, 746, y + 54, 26, 154, { color: '#544f47' });
  fill(ctx, LINE, 72, y + 77, 828, 2);
  if (score) {
    write(ctx, `${ep.code[0]}  ${cue[3]}–${cue[4]}  ${ep.code[1]}`, 72, y + 148, 65, 798,
      { color: INK, family: HEADLINE, weight: 800 });
  } else {
    write(ctx, free ? ep.title : ep.title.toUpperCase(), 72, y + 140, 50, 810,
      { color: INK, family: HEADLINE, weight: 750 });
  }
  title(ctx, override || cue[1], 72, y + 221, 828, 58, 2,
    { color: INK, family: HEADLINE, weight: 750 });
}

function fullCard(ctx, cue, selected, card, options) {
  write(ctx, selected.kind === 'photo' ? 'FOTO APORTADA' : cue[0], 72, 270, 35, 825,
    { family: HEADLINE, color: LIGHT_ACCENT, weight: 750 });
  fill(ctx, ACCENT, 72, 304, 96 * selected.progress, 4);
  if (selected.kind === 'photo') {
    crop(ctx, selected.photo, 0, 360, FRAME.width, 720);
    return;
  }
  if (selected.kind === 'quote') {
    title(ctx, options.featured || cue[1], 72, 530, 820, 100, 4);
    return;
  }
  title(ctx, card.name, 72, 420, 828, 66, 2);
  const entries = card.tiles || card.labels?.map((label, at) => [card.values[at], label]) || [];
  for (let at = 0; at < Math.min(entries.length, 3); at++) {
    const [value, label] = entries[at];
    const top = 591 + at * 137;
    write(ctx, value, 72, top + 57, 95, 230, {
      family: HEADLINE, color: at === 0 ? LIGHT_ACCENT : PAPER, weight: 800,
    });
    title(ctx, label, 340, top + 44, 550, 44, 2, { family: BODY, weight: 550 });
    fill(ctx, '#59544b', 72, top + 85, 828, 2);
  }
  if (card.note) title(ctx, card.note, 72, 1080, 828, 38, 2, { family: BODY, weight: 500 });
}

export function drawEditorialFrame(ctx, video, ep, edition, cue, { options, index, elapsed, segment, total }) {
  ctx.save();
  ctx.scale(ctx.canvas.width / FRAME.width, ctx.canvas.height / FRAME.height);
  fill(ctx, INK, 0, 0, FRAME.width, FRAME.height);
  const card = (edition === 'pre' ? ep.preCards : ep.cards)?.[index];
  const selected = visualAt({ index, total, elapsed, segment, card, options });
  if (selected.kind === 'presenter') crop(ctx, video, 0, 0, FRAME.width, FRAME.pictureEnd);
  else fullCard(ctx, cue, selected, card, options);
  lowerThird(ctx, ep, edition, cue, selected.kind !== 'presenter' && options.featured);
  ctx.restore();
}

export function copyStill(video) {
  const canvas = document.createElement('canvas');
  canvas.width = 720;
  canvas.height = 800;
  crop(canvas.getContext('2d'), video, 0, 0, canvas.width, canvas.height);
  return canvas;
}

export async function renderEditorialCover(ep, edition, still) {
  const canvas = document.createElement('canvas');
  canvas.width = FRAME.width;
  canvas.height = FRAME.height;
  const ctx = canvas.getContext('2d', { alpha: false });
  fill(ctx, INK, 0, 0, FRAME.width, FRAME.height);
  crop(ctx, still, 0, 0, FRAME.width, 1120);
  fill(ctx, PAPER, 0, 1120, FRAME.width, 435);
  fill(ctx, ACCENT, 0, 1120, 14, 435);
  write(ctx, 'HEXA  /  ESTUDIO', 74, 1188, 42, 830, { color: INK, family: HEADLINE });
  const headline = ep.groupId === 'libre' ? ep.title : edition === 'pre' ? ep.title : ep.cover;
  title(ctx, headline, 72, 1320, 830, 96, 2, { color: INK, family: HEADLINE, weight: 800 });
  write(ctx, ep.groupId === 'libre' ? 'EN PRIMERA PERSONA' : edition === 'pre' ? 'LA PREVIA' : ep.title, 74, 1510, 42, 830,
    { color: INK, family: HEADLINE, weight: 600 });
  return new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
}
