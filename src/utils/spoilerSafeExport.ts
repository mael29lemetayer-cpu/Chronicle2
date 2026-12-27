/**
 * Spoiler-Safe Dossier Export (Standalone HTML & Collector PNG Card)
 * Strictly capped at the active view chapter so zero future spoilers ever leak.
 */
import type {
  ActiveLinkView,
  Entry,
  EntrySnapshot,
  Kind,
  RelationType,
  Story,
  UnitNumber,
} from '../types/chronicle';
import { formatUnitLabel } from '../engine/normalize';

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export interface SpoilerSafeExportPayload {
  story: Story;
  snapshot: EntrySnapshot;
  chapter: UnitNumber;
  activeLinks: ActiveLinkView[];
  entriesById: Map<string, Entry>;
  relationTypesById: Map<string, RelationType>;
  portraitUrl?: string | null;
  coverUrl?: string | null;
}

function collectDisplayFields(snapshot: EntrySnapshot): Array<{ label: string; value: string }> {
  const out: Array<{ label: string; value: string }> = [];
  for (const field of snapshot.kind.fields) {
    if (field.archived) continue;
    if (field.type === 'list') {
      const vals = snapshot.listFields[field.id];
      if (vals && vals.length > 0) out.push({ label: field.label, value: vals.join(', ') });
    } else {
      const val = snapshot.fields[field.id]?.value;
      if (val) out.push({ label: field.label, value: val });
    }
  }
  return out;
}

function collectDisplayRelations(
  snapshot: EntrySnapshot,
  activeLinks: ActiveLinkView[],
  entriesById: Map<string, Entry>,
  relationTypesById: Map<string, RelationType>,
): Array<{ relation: string; target: string; role?: string }> {
  const out: Array<{ relation: string; target: string; role?: string }> = [];
  for (const l of activeLinks) {
    if (l.fromId !== snapshot.entry.id && l.toId !== snapshot.entry.id) continue;
    const rel = relationTypesById.get(l.relationTypeId);
    if (!rel) continue;
    const outgoing = l.fromId === snapshot.entry.id;
    const other = entriesById.get(outgoing ? l.toId : l.fromId);
    if (!other) continue;
    out.push({
      relation: outgoing || !rel.directed ? rel.name : rel.reverseName || rel.name,
      target: other.name,
      role: l.role,
    });
  }
  return out;
}

async function resolveStandaloneImageSrc(url?: string | null): Promise<string | null> {
  if (!url) return null;
  if (url.startsWith('data:image/')) return url;
  if (url.startsWith('https://') || url.startsWith('http://')) return url;
  if (url.startsWith('blob:')) {
    try {
      const res = await fetch(url);
      const blob = await res.blob();
      return await new Promise<string | null>((resolve) => {
        const reader = new FileReader();
        reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : null);
        reader.onerror = () => resolve(null);
        reader.readAsDataURL(blob);
      });
    } catch {
      return null;
    }
  }
  return null;
}

/**
 * Pure builder for a self-contained, spoiler-capped editorial HTML dossier.
 * Rejects ephemeral `blob:` URLs so exported HTML files never contain broken session links.
 */
export function buildEntrySpoilerSafeHtml(payload: SpoilerSafeExportPayload): string {
  const { story, snapshot, chapter, activeLinks, entriesById, relationTypesById } = payload;
  const portraitUrl =
    payload.portraitUrl && !payload.portraitUrl.startsWith('blob:') ? payload.portraitUrl : null;
  const coverUrl =
    payload.coverUrl && !payload.coverUrl.startsWith('blob:') ? payload.coverUrl : null;
  const chLabel = formatUnitLabel(story.vocabulary.unitSingular, chapter);
  const fields = collectDisplayFields(snapshot);
  const relations = collectDisplayRelations(snapshot, activeLinks, entriesById, relationTypesById);
  const aliases = snapshot.aliases.map((a) => a.name);

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${escapeHtml(snapshot.entry.name)} — ${escapeHtml(story.name)} (${escapeHtml(chLabel)})</title>
<style>
  :root { color-scheme: light dark; }
  body { margin: 0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; background: #F6F4EF; color: #181715; line-height: 1.6; }
  .wrap { max-width: 760px; margin: 32px auto; background: #FFFFFF; border: 1px solid #E4DFD5; border-radius: 16px; overflow: hidden; box-shadow: 0 8px 24px -6px rgba(24,23,21,0.08); }
  .banner { height: 180px; background: linear-gradient(135deg, ${escapeHtml(snapshot.kind.color)}28, ${escapeHtml(snapshot.kind.color)}0c); position: relative; overflow: hidden; }
  .banner img { width: 100%; height: 100%; object-fit: cover; display: block; }
  .content { padding: 28px 32px 36px; }
  .head { display: flex; align-items: flex-end; gap: 20px; margin-top: -56px; position: relative; z-index: 2; }
  .avatar { width: 96px; height: 96px; border-radius: 16px; border: 4px solid #FFFFFF; background: ${escapeHtml(snapshot.kind.color)}22; color: ${escapeHtml(snapshot.kind.color)}; display: flex; align-items: center; justify-content: center; font-size: 30px; font-weight: 700; overflow: hidden; flex-shrink: 0; box-shadow: 0 4px 12px rgba(0,0,0,0.1); }
  .avatar img { width: 100%; height: 100%; object-fit: cover; }
  h1 { margin: 0; font-family: Georgia, "Times New Roman", serif; font-size: 32px; line-height: 1.15; letter-spacing: -0.02em; }
  .meta { margin-top: 6px; font-size: 13px; color: #625D55; }
  .desc { margin-top: 22px; font-size: 15px; color: #262420; white-space: pre-wrap; }
  .section { margin-top: 26px; padding-top: 18px; border-top: 1px solid #EFECE5; }
  .section h2 { margin: 0 0 12px; font-size: 13px; font-weight: 700; color: #625D55; letter-spacing: 0.04em; text-transform: uppercase; }
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(190px, 1fr)); gap: 12px 20px; }
  .kv-k { font-size: 12px; color: #625D55; }
  .kv-v { font-size: 14px; font-weight: 600; color: #181715; }
  .rel-list { list-style: none; padding: 0; margin: 0; display: grid; gap: 8px; }
  .rel-list li { font-size: 14px; }
  .rel-verb { color: #625D55; }
  .foot { margin-top: 28px; padding-top: 14px; border-top: 1px solid #EFECE5; font-size: 12px; color: #625D55; display: flex; justify-content: space-between; }
</style>
</head>
<body>
  <article class="wrap">
    <div class="banner">${coverUrl ? `<img src="${escapeHtml(coverUrl)}" alt="" />` : ''}</div>
    <div class="content">
      <div class="head">
        <div class="avatar">${portraitUrl ? `<img src="${escapeHtml(portraitUrl)}" alt="${escapeHtml(snapshot.entry.name)}" />` : escapeHtml(snapshot.entry.name.slice(0, 2).toUpperCase())}</div>
        <div>
          <h1>${escapeHtml(snapshot.entry.name)}</h1>
          <div class="meta">${escapeHtml(snapshot.kind.name)} · ${escapeHtml(story.name)} · Spoiler-safe as of ${escapeHtml(chLabel)}${snapshot.status ? ` · ${escapeHtml(snapshot.status)}` : ''}</div>
        </div>
      </div>
      ${aliases.length > 0 ? `<div class="meta" style="margin-top:12px;">Also known as: ${escapeHtml(aliases.join(' · '))}</div>` : ''}
      ${snapshot.description ? `<p class="desc">${escapeHtml(snapshot.description)}</p>` : ''}
      ${
        fields.length > 0
          ? `<section class="section"><h2>Attributes</h2><div class="grid">${fields
              .map(
                (f) =>
                  `<div><div class="kv-k">${escapeHtml(f.label)}</div><div class="kv-v">${escapeHtml(f.value)}</div></div>`,
              )
              .join('')}</div></section>`
          : ''
      }
      ${
        relations.length > 0
          ? `<section class="section"><h2>Active Connections (${relations.length})</h2><ul class="rel-list">${relations
              .slice(0, 24)
              .map(
                (r) =>
                  `<li><span class="rel-verb">${escapeHtml(r.relation)}</span> <strong>${escapeHtml(r.target)}</strong>${r.role ? ` — ${escapeHtml(r.role)}` : ''}</li>`,
              )
              .join('')}</ul></section>`
          : ''
      }
      <footer class="foot">
        <span>First seen: ${escapeHtml(formatUnitLabel(story.vocabulary.unitShort, snapshot.firstSeen))} · Last seen: ${escapeHtml(formatUnitLabel(story.vocabulary.unitShort, snapshot.lastSeen))}</span>
        <span>Spoiler-capped at ${escapeHtml(chLabel)}</span>
      </footer>
    </div>
  </article>
</body>
</html>`;
}

/**
 * Downloads a clean, self-contained, spoiler-capped editorial HTML dossier
 * with portraits and banners embedded as portable inline data URLs.
 */
export async function exportEntrySpoilerSafeHtml(
  payload: SpoilerSafeExportPayload,
): Promise<void> {
  const [inlinePortrait, inlineCover] = await Promise.all([
    resolveStandaloneImageSrc(payload.portraitUrl),
    resolveStandaloneImageSrc(payload.coverUrl),
  ]);
  const html = buildEntrySpoilerSafeHtml({
    ...payload,
    portraitUrl: inlinePortrait,
    coverUrl: inlineCover,
  });

  const slug =
    payload.snapshot.entry.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'entry';
  triggerDownload(
    new Blob([html], { type: 'text/html;charset=utf-8' }),
    `${slug}-ch${payload.chapter}-dossier.html`,
  );
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, maxLines: number): string[] {
  const words = text.replace(/\s+/g, ' ').trim().split(' ');
  const lines: string[] = [];
  let curr = '';
  for (const w of words) {
    const next = curr ? `${curr} ${w}` : w;
    if (ctx.measureText(next).width <= maxWidth) {
      curr = next;
    } else {
      if (curr) lines.push(curr);
      curr = w;
      if (lines.length >= maxLines - 1) break;
    }
  }
  if (curr && lines.length < maxLines) lines.push(curr);
  if (lines.length === maxLines && words.join(' ').length > lines.join(' ').length) {
    lines[maxLines - 1] = lines[maxLines - 1].replace(/\s*\S*$/, '') + '…';
  }
  return lines;
}

/**
 * Renders and downloads a crisp 1200x675 collector PNG dossier card strictly capped at `chapter`.
 */
export async function exportEntrySpoilerSafePng(payload: SpoilerSafeExportPayload): Promise<void> {
  const { story, snapshot, chapter, activeLinks, entriesById, relationTypesById, portraitUrl, coverUrl } =
    payload;
  const W = 1200;
  const H = 675;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  // Warm editorial paper canvas
  ctx.fillStyle = '#F6F4EF';
  ctx.fillRect(0, 0, W, H);

  // Inner editorial card
  const pad = 36;
  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = '#E4DFD5';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(pad, pad, W - pad * 2, H - pad * 2, 24);
  ctx.fill();
  ctx.stroke();

  // Top banner strip
  const bannerH = 160;
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(pad, pad, W - pad * 2, bannerH, [24, 24, 0, 0]);
  ctx.clip();
  const grad = ctx.createLinearGradient(pad, pad, W - pad, pad + bannerH);
  grad.addColorStop(0, `${snapshot.kind.color}38`);
  grad.addColorStop(1, `${snapshot.kind.color}10`);
  ctx.fillStyle = grad;
  ctx.fillRect(pad, pad, W - pad * 2, bannerH);

  if (coverUrl) {
    const coverImg = await loadImage(coverUrl);
    if (coverImg) {
      const scale = Math.max((W - pad * 2) / coverImg.width, bannerH / coverImg.height);
      const dw = coverImg.width * scale;
      const dh = coverImg.height * scale;
      ctx.drawImage(coverImg, pad + (W - pad * 2 - dw) / 2, pad + (bannerH - dh) / 2, dw, dh);
      const scrim = ctx.createLinearGradient(0, pad, 0, pad + bannerH);
      scrim.addColorStop(0, 'rgba(0,0,0,0.08)');
      scrim.addColorStop(1, 'rgba(0,0,0,0.45)');
      ctx.fillStyle = scrim;
      ctx.fillRect(pad, pad, W - pad * 2, bannerH);
    }
  }
  ctx.restore();

  // Portrait avatar overlapping banner
  const avX = pad + 44;
  const avY = pad + bannerH - 64;
  const avSize = 128;
  ctx.save();
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.roundRect(avX - 5, avY - 5, avSize + 10, avSize + 10, 24);
  ctx.fill();

  ctx.beginPath();
  ctx.roundRect(avX, avY, avSize, avSize, 20);
  ctx.clip();
  ctx.fillStyle = `${snapshot.kind.color}24`;
  ctx.fillRect(avX, avY, avSize, avSize);

  const portraitImg = portraitUrl ? await loadImage(portraitUrl) : null;
  if (portraitImg) {
    const scale = Math.max(avSize / portraitImg.width, avSize / portraitImg.height);
    const dw = portraitImg.width * scale;
    const dh = portraitImg.height * scale;
    ctx.drawImage(portraitImg, avX + (avSize - dw) / 2, avY + (avSize - dh) / 2, dw, dh);
  } else {
    ctx.fillStyle = snapshot.kind.color;
    ctx.font = '700 44px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(snapshot.entry.name.slice(0, 2).toUpperCase(), avX + avSize / 2, avY + avSize / 2 + 2);
  }
  ctx.restore();

  // Title & unboxed metadata
  const textX = avX + avSize + 28;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#181715';
  ctx.font = '700 40px Georgia, serif';
  ctx.fillText(snapshot.entry.name.slice(0, 34), textX, pad + bannerH + 46);

  const chLabel = formatUnitLabel(story.vocabulary.unitSingular, chapter);
  ctx.fillStyle = '#625D55';
  ctx.font = '500 18px -apple-system, BlinkMacSystemFont, sans-serif';
  const metaParts = [snapshot.kind.name, story.name, `As of ${chLabel}`];
  if (snapshot.status) metaParts.push(snapshot.status);
  ctx.fillText(metaParts.join('  ·  '), textX, pad + bannerH + 78);

  // Description
  let cursorY = avY + avSize + 34;
  if (snapshot.description) {
    ctx.fillStyle = '#2A2824';
    ctx.font = '400 19px -apple-system, BlinkMacSystemFont, sans-serif';
    const lines = wrapLines(ctx, snapshot.description, W - pad * 2 - 88, 3);
    for (const line of lines) {
      ctx.fillText(line, avX, cursorY);
      cursorY += 28;
    }
    cursorY += 16;
  }

  // Divider
  ctx.strokeStyle = '#EFECE5';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(avX, cursorY);
  ctx.lineTo(W - pad - 44, cursorY);
  ctx.stroke();
  cursorY += 28;

  // Fields (up to 4 columns)
  const fields = collectDisplayFields(snapshot).slice(0, 4);
  if (fields.length > 0) {
    const colW = (W - pad * 2 - 88) / Math.min(4, fields.length);
    fields.forEach((f, idx) => {
      const fx = avX + idx * colW;
      ctx.fillStyle = '#625D55';
      ctx.font = '600 14px -apple-system, BlinkMacSystemFont, sans-serif';
      ctx.fillText(f.label.slice(0, 22), fx, cursorY);
      ctx.fillStyle = '#181715';
      ctx.font = '600 18px -apple-system, BlinkMacSystemFont, sans-serif';
      ctx.fillText(f.value.slice(0, 22), fx, cursorY + 26);
    });
    cursorY += 62;
  }

  // Top active connections line
  const relations = collectDisplayRelations(snapshot, activeLinks, entriesById, relationTypesById).slice(0, 4);
  if (relations.length > 0) {
    ctx.fillStyle = '#625D55';
    ctx.font = '600 14px -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.fillText('Active Connections', avX, cursorY);
    ctx.fillStyle = '#181715';
    ctx.font = '500 16px -apple-system, BlinkMacSystemFont, sans-serif';
    const relLine = relations.map((r) => `${r.relation} ${r.target}`).join('  ·  ');
    const lines = wrapLines(ctx, relLine, W - pad * 2 - 88, 2);
    lines.forEach((line, i) => ctx.fillText(line, avX, cursorY + 24 + i * 22));
  }

  // Footer strip
  ctx.fillStyle = '#625D55';
  ctx.font = '500 14px ui-monospace, SFMono-Regular, monospace';
  ctx.fillText(
    `Spoiler-Safe Snapshot · First seen ${formatUnitLabel(story.vocabulary.unitShort, snapshot.firstSeen)} · Last seen ${formatUnitLabel(story.vocabulary.unitShort, snapshot.lastSeen)}`,
    avX,
    H - pad - 24,
  );

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) return;
  const slug = snapshot.entry.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'entry';
  triggerDownload(blob, `${slug}-ch${chapter}-card.png`);
}
