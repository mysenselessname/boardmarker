import { FieldImage, KINDS, Marker, Photo, Pt } from "../types";
import { imgDisplaySize } from "../types";

export const PLAQUE_BG = "rgba(16,19,25,0.95)";
export const PLAQUE_BORDER = "rgba(255,255,255,0.85)";
export const TEXT_COLOR = "#f4f6f8";
export const UNDER_COLOR = "#101318";
export const SELECT_COLOR = "#3b82f6";

export function resolveColor(m: Marker): string {
  if (m.color) return m.color;
  if (m.measure) return KINDS[m.measure].color;
  return "#e8eaed";
}

export interface PlaqueLine {
  text: string;
  tick: string | null;
}

export function plaqueLines(m: Marker): PlaqueLine[] {
  const lines: PlaqueLine[] = [];
  const kindColor = resolveColor(m);
  if (m.type === "measure") {
    if (m.label) lines.push({ text: m.label, tick: null });
    const val = m.value
      ? `${m.value}${m.unit ? " " + m.unit : ""}`.trim()
      : m.unit
        ? `— ${m.unit}`
        : "—";
    lines.push({ text: val, tick: m.measure === "note" ? null : kindColor });
  } else {
    if (m.label) lines.push({ text: m.label, tick: m.type === "component" ? kindColor : null });
    if (m.value) lines.push({ text: m.value, tick: null });
  }
  if (m.note) for (const s of m.note.split("\n")) if (s.trim()) lines.push({ text: s, tick: null });
  if (!lines.length) lines.push({ text: "—", tick: null });
  return lines;
}

export interface PlaqueLayout {
  lines: PlaqueLine[];
  x: number;
  y: number;
  w: number;
  h: number;
  lineH: number;
  font: string;
}

export function layoutPlaque(ctx: CanvasRenderingContext2D, m: Marker, center: Pt): PlaqueLayout {
  const font = `500 ${m.fontSize}px "Segoe UI", system-ui, sans-serif`;
  ctx.font = font;
  const lines = plaqueLines(m);
  const lineH = Math.round(m.fontSize * 1.4);
  const tickW = 4;
  const padX = 8;
  const padY = 6;
  let maxW = 10;
  for (const l of lines) maxW = Math.max(maxW, ctx.measureText(l.text).width);
  const w = Math.round(maxW + padX * 2 + tickW + 3);
  const h = Math.round(lines.length * lineH + padY * 2);
  return {
    lines,
    x: Math.round(center.x - w / 2),
    y: Math.round(center.y - h / 2),
    w,
    h,
    lineH,
    font,
  };
}

function drawUnderStroke(ctx: CanvasRenderingContext2D, draw: () => void, width: number) {
  ctx.save();
  ctx.strokeStyle = UNDER_COLOR;
  ctx.lineWidth = width + 3.5;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  draw();
  ctx.restore();
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  draw();
  ctx.restore();
}

function drawShape(ctx: CanvasRenderingContext2D, m: Marker, color: string, selected: boolean) {
  const a = { x: m.x, y: m.y };
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  switch (m.shape) {
    case "point": {
      const r = m.d / 2;
      drawUnderStroke(
        ctx,
        () => {
          ctx.beginPath();
          ctx.arc(a.x, a.y, r, 0, Math.PI * 2);
          ctx.stroke();
        },
        2,
      );
      ctx.beginPath();
      ctx.arc(a.x, a.y, Math.max(1, r - 1.5), 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case "circle": {
      ctx.save();
      ctx.translate(a.x, a.y);
      if (m.filled) {
        ctx.globalAlpha = 0.22;
        ctx.beginPath();
        ctx.ellipse(0, 0, m.w / 2, m.h / 2, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
      }
      drawUnderStroke(
        ctx,
        () => {
          ctx.beginPath();
          ctx.ellipse(0, 0, m.w / 2, m.h / 2, 0, 0, Math.PI * 2);
          ctx.stroke();
        },
        m.lineW,
      );
      ctx.restore();
      break;
    }
    case "rect": {
      ctx.save();
      ctx.translate(a.x, a.y);
      ctx.rotate((m.angle * Math.PI) / 180);
      const w = m.w;
      const h = m.h;
      const rad = m.rounded ? Math.min(w, h) / 4 : 0;
      const path = new Path2D();
      path.moveTo(-w / 2 + rad, -h / 2);
      path.lineTo(w / 2 - rad, -h / 2);
      if (rad) path.quadraticCurveTo(w / 2, -h / 2, w / 2, -h / 2 + rad);
      path.lineTo(w / 2, h / 2 - rad);
      if (rad) path.quadraticCurveTo(w / 2, h / 2, w / 2 - rad, h / 2);
      path.lineTo(-w / 2 + rad, h / 2);
      if (rad) path.quadraticCurveTo(-w / 2, h / 2, -w / 2, h / 2 - rad);
      path.lineTo(-w / 2, -h / 2 + rad);
      if (rad) path.quadraticCurveTo(-w / 2, -h / 2, -w / 2 + rad, -h / 2);
      if (m.filled) {
        ctx.globalAlpha = 0.22;
        ctx.fill(path);
        ctx.globalAlpha = 1;
      }
      ctx.save();
      ctx.strokeStyle = UNDER_COLOR;
      ctx.lineWidth = m.lineW + 3.5;
      ctx.stroke(path);
      ctx.restore();
      ctx.lineWidth = m.lineW;
      ctx.stroke(path);
      ctx.restore();
      break;
    }
    case "line": {
      const pts = m.linePts;
      drawUnderStroke(
        ctx,
        () => {
          ctx.beginPath();
          pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
          ctx.stroke();
        },
        m.lineW,
      );
      for (const p of pts) {
        ctx.beginPath();
        ctx.arc(p.x, p.y, 2, 0, Math.PI * 2);
        ctx.fill();
      }
      if (selected) {
        ctx.save();
        for (const p of pts) {
          ctx.fillStyle = "#101318";
          ctx.strokeStyle = SELECT_COLOR;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.rect(p.x - 5, p.y - 5, 10, 10);
          ctx.fill();
          ctx.stroke();
        }
        ctx.restore();
      }
      break;
    }
  }
  if (selected && m.shape !== "line") {
    ctx.save();
    ctx.strokeStyle = SELECT_COLOR;
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.arc(a.x, a.y, 12, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
}

export function drawMarker(ctx: CanvasRenderingContext2D, m: Marker, selected: boolean) {
  const color = resolveColor(m);
  const dp = { x: m.px, y: m.py };
  const layout = layoutPlaque(ctx, m, dp);
  const a = { x: m.x, y: m.y };

  const tx = Math.max(layout.x, Math.min(layout.x + layout.w, a.x));
  const ty = Math.max(layout.y, Math.min(layout.y + layout.h, a.y));

  ctx.save();
  ctx.strokeStyle = "rgba(255,255,255,0.5)";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(tx, ty);
  ctx.stroke();
  ctx.strokeStyle = "rgba(16,19,25,0.7)";
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(tx, ty);
  ctx.stroke();
  ctx.restore();

  drawShape(ctx, m, color, selected);

  ctx.save();
  if (m.plaqueRot) {
    ctx.translate(dp.x, dp.y);
    ctx.rotate((m.plaqueRot * Math.PI) / 180);
    ctx.translate(-dp.x, -dp.y);
  }
  ctx.fillStyle = PLAQUE_BG;
  ctx.strokeStyle = selected ? SELECT_COLOR : PLAQUE_BORDER;
  ctx.lineWidth = selected ? 2 : 1;
  const r = 5;
  ctx.beginPath();
  ctx.moveTo(layout.x + r, layout.y);
  ctx.arcTo(layout.x + layout.w, layout.y, layout.x + layout.w, layout.y + layout.h, r);
  ctx.arcTo(layout.x + layout.w, layout.y + layout.h, layout.x, layout.y + layout.h, r);
  ctx.arcTo(layout.x, layout.y + layout.h, layout.x, layout.y, r);
  ctx.arcTo(layout.x, layout.y, layout.x + layout.w, layout.y, r);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.font = layout.font;
  ctx.fillStyle = TEXT_COLOR;
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  layout.lines.forEach((l, i) => {
    const ly = layout.y + 7 + layout.lineH * i + layout.lineH / 2 - 3;
    if (l.tick) {
      ctx.fillStyle = l.tick;
      ctx.fillRect(layout.x + 5, ly - layout.lineH / 2 + 3, 4, layout.lineH - 6);
      ctx.fillStyle = TEXT_COLOR;
    }
    ctx.fillText(l.text, layout.x + 16, ly);
  });
  ctx.restore();

  if (m.type === "measure" && m.measure === "scope" && m.scopeImg) {
    ctx.save();
    ctx.fillStyle = "#2dd4a7";
    ctx.beginPath();
    ctx.arc(layout.x + layout.w - 6, layout.y - 6, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#101318";
    ctx.font = "700 8px system-ui";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("S", layout.x + layout.w - 6, layout.y - 5);
    ctx.restore();
  }
}

export function drawFieldImage(
  ctx: CanvasRenderingContext2D,
  img: FieldImage,
  el: HTMLImageElement | null,
) {
  const d = imgDisplaySize(img);
  ctx.save();
  ctx.translate(img.x, img.y);
  if (img.flipH) {
    ctx.translate(d.w, 0);
    ctx.scale(-1, 1);
  }
  if (img.flipV) {
    ctx.translate(0, d.h);
    ctx.scale(1, -1);
  }
  switch (img.rotation) {
    case 90:
      ctx.translate(d.w, 0);
      ctx.rotate(Math.PI / 2);
      break;
    case 180:
      ctx.translate(d.w, d.h);
      ctx.rotate(Math.PI);
      break;
    case 270:
      ctx.translate(0, d.h);
      ctx.rotate(-Math.PI / 2);
      break;
  }
  if (el && el.complete && el.naturalWidth) {
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(el, 0, 0, img.w * img.scale, img.h * img.scale);
  } else {
    ctx.fillStyle = "#2a2e36";
    ctx.fillRect(0, 0, img.w * img.scale, img.h * img.scale);
    ctx.fillStyle = "#6b7280";
    ctx.font = "600 24px system-ui";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("…", (img.w * img.scale) / 2, (img.h * img.scale) / 2);
  }
  ctx.restore();
}

export interface FieldOpts {
  hideMarkers: boolean;
  selection: string[];
  selectedImgId: string | null;
}

export function drawField(
  ctx: CanvasRenderingContext2D,
  photo: Photo,
  imageEls: Map<string, HTMLImageElement>,
  opts: FieldOpts,
) {
  for (const img of photo.images) {
    drawFieldImage(ctx, img, imageEls.get(img.id) ?? null);
  }
  if (opts.selectedImgId) {
    const img = photo.images.find((i) => i.id === opts.selectedImgId);
    if (img) {
      const d = imgDisplaySize(img);
      ctx.save();
      ctx.strokeStyle = SELECT_COLOR;
      ctx.lineWidth = 1.5;
      ctx.setLineDash([6, 4]);
      ctx.strokeRect(img.x, img.y, d.w, d.h);
      ctx.setLineDash([]);
      ctx.fillStyle = SELECT_COLOR;
      ctx.fillRect(img.x + d.w - 8, img.y + d.h - 8, 16, 16);
      ctx.strokeStyle = "#fff";
      ctx.lineWidth = 2;
      ctx.strokeRect(img.x + d.w - 8, img.y + d.h - 8, 16, 16);
      ctx.restore();
    }
  }
  if (opts.hideMarkers) return;
  const sel = new Set(opts.selection);
  for (const m of photo.markers) {
    if (photo.hiddenLayers.includes(m.layerId)) continue;
    drawMarker(ctx, m, sel.has(m.id));
  }
}

export function distToSegment(p: Pt, a: Pt, b: Pt): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  let t = len2 ? ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2 : 0;
  t = Math.max(0, Math.min(1, t));
  const cx = a.x + t * dx;
  const cy = a.y + t * dy;
  return Math.hypot(p.x - cx, p.y - cy);
}
