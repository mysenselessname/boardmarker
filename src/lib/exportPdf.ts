import { jsPDF } from "jspdf";
import { BMProject, Marker, Photo } from "../types";
import { buildBoardCanvas, loadFieldImages } from "./exportPng";
import { drawField, resolveColor } from "./render";
import { tr, kindLabel } from "../i18n";
import { useStore } from "../store";

const PT = 72 / 150;
const SCOPE_W = 1240;

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxW: number,
  maxLines = 12,
): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    const test = cur ? cur + " " + w : w;
    if (ctx.measureText(test).width > maxW && cur) {
      lines.push(cur);
      cur = w;
      if (lines.length >= maxLines) break;
    } else {
      cur = test;
    }
  }
  if (cur && lines.length < maxLines) lines.push(cur);
  if (lines.length >= maxLines && words.length) {
    lines[maxLines - 1] += "…";
  }
  return lines;
}

async function buildScopePageCanvas(
  project: BMProject,
  photo: Photo,
  m: Marker,
): Promise<HTMLCanvasElement> {
  const pad = 24;
  const headerH = 72;
  const mapW = 480;
  const mapH = 360;
  const color = resolveColor(m);

  const imageEls = await loadFieldImages(photo);
  let scopeImg: HTMLImageElement | null = null;
  try {
    scopeImg = await loadImage(m.scopeImg!);
  } catch {
    scopeImg = null;
  }

  const infoX = pad + mapW + 20;
  const infoW = SCOPE_W - infoX - pad;
  const probe = document.createElement("canvas").getContext("2d")!;
  probe.font = '400 16px "Segoe UI", system-ui, sans-serif';
  const noteLines = m.note ? wrapText(probe, m.note, infoW) : [];
  const infoLines = 3 + noteLines.length + (m.value ? 1 : 0) + 1;
  const infoH = Math.max(mapH, infoLines * 26 + 10);

  const scopeW = SCOPE_W - pad * 2;
  const scopeH = scopeImg
    ? Math.min(Math.round((scopeImg.naturalHeight / scopeImg.naturalWidth) * scopeW), 1400)
    : 90;

  const H = headerH + 16 + infoH + 16 + scopeH + pad + 34;

  const canvas = document.createElement("canvas");
  canvas.width = SCOPE_W;
  canvas.height = H;
  const ctx = canvas.getContext("2d")!;

  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, SCOPE_W, H);

  ctx.fillStyle = "#101318";
  ctx.fillRect(0, 0, SCOPE_W, headerH);
  ctx.fillStyle = color;
  ctx.font = '700 26px "Segoe UI", system-ui, sans-serif';
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  ctx.fillText(m.label || kindLabel(useStore.getState().lang, "scope"), pad, headerH / 2 - 6);
  ctx.fillStyle = "#9aa3af";
  ctx.font = '400 14px "Segoe UI", system-ui, sans-serif';
  ctx.fillText(
    `${tr(useStore.getState().lang, "scopeViewerPhoto")}: ${photo.title} (${photo.side})`,
    pad,
    headerH / 2 + 16,
  );
  ctx.textAlign = "right";
  ctx.fillStyle = "#e8eaee";
  ctx.font = '400 13px "Segoe UI", system-ui, sans-serif';
  ctx.fillText(project.name, SCOPE_W - pad, headerH / 2);

  ctx.fillStyle = "#101318";
  ctx.fillRect(pad, headerH + 16, mapW, mapH);
  const cropW = Math.min(600, photo.fieldW);
  const cropH = Math.min(450, photo.fieldH);
  const rx = Math.max(0, Math.min(photo.fieldW - cropW, m.x - cropW / 2));
  const ry = Math.max(0, Math.min(photo.fieldH - cropH, m.y - cropH / 2));
  ctx.save();
  ctx.beginPath();
  ctx.rect(pad, headerH + 16, mapW, mapH);
  ctx.clip();
  const ks = Math.max(mapW / cropW, mapH / cropH);
  ctx.translate(pad, headerH + 16);
  ctx.scale(ks, ks);
  ctx.translate(-rx, -ry);
  drawField(ctx, photo, imageEls, { hideMarkers: false, selection: [m.id], selectedImgId: null });
  ctx.restore();
  const mx = pad + ((m.x - rx) / cropW) * mapW;
  const my = headerH + 16 + ((m.y - ry) / cropH) * mapH;
  ctx.save();
  ctx.strokeStyle = "#2dd4a7";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(pad, my);
  ctx.lineTo(pad + mapW, my);
  ctx.moveTo(mx, headerH + 16);
  ctx.lineTo(mx, headerH + 16 + mapH);
  ctx.stroke();
  ctx.fillStyle = "#2dd4a7";
  ctx.beginPath();
  ctx.arc(mx, my, 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#fff";
  ctx.lineWidth = 3;
  ctx.stroke();
  const chip = m.label || tr(useStore.getState().lang, "scopeChip");
  ctx.font = '700 15px "Segoe UI", system-ui, sans-serif';
  const tw = ctx.measureText(chip).width;
  const cx = Math.min(Math.max(mx + 14, pad), pad + mapW - tw - 16);
  const cy = Math.min(Math.max(my - 30, headerH + 22), headerH + 16 + mapH - 30);
  ctx.fillStyle = "rgba(16,19,25,0.92)";
  ctx.fillRect(cx - 6, cy, tw + 12, 24);
  ctx.fillStyle = "#fff";
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(chip, cx, cy + 12);
  ctx.restore();

  const tx = infoX;
  let ty = headerH + 16 + 8;
  const label = (text: string, bold = false, col = "#1a1d23") => {
    ctx.fillStyle = col;
    ctx.font = `${bold ? "600" : "400"} 16px "Segoe UI", system-ui, sans-serif`;
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillText(text, tx, ty);
    ty += 26;
  };
  label(tr(useStore.getState().lang, "scopeBinding"), true, color);
  label(`${tr(useStore.getState().lang, "scopePhoto")}: ${photo.title} — ${tr(useStore.getState().lang, "scopeSide")} ${photo.side}`);
  label(`${tr(useStore.getState().lang, "scopePoint")}: ${m.label || "—"}`);
  if (m.value) label(`${tr(useStore.getState().lang, "scopeReading")}: ${m.value}${m.unit ? " " + m.unit : ""}`);
  if (noteLines.length) {
    ty += 2;
    ctx.fillStyle = "#5b6470";
    ctx.font = '400 16px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    for (const ln of noteLines) {
      ctx.fillText(ln, tx, ty);
      ty += 26;
    }
  }

  const sy2 = headerH + 16 + infoH + 16;
  ctx.fillStyle = "#101318";
  ctx.fillRect(pad - 6, sy2 - 6, scopeW + 12, scopeH + 12);
  if (scopeImg && scopeImg.naturalWidth) {
    ctx.fillStyle = "#2a2e36";
    ctx.fillRect(pad, sy2, scopeW, scopeH);
    const s = Math.max(scopeW / scopeImg.naturalWidth, scopeH / scopeImg.naturalHeight);
    const dw = scopeImg.naturalWidth * s;
    const dh = scopeImg.naturalHeight * s;
    ctx.drawImage(scopeImg, pad + (scopeW - dw) / 2, sy2 + (scopeH - dh) / 2, dw, dh);
  } else {
    ctx.fillStyle = "#2a2e36";
    ctx.fillRect(pad, sy2, scopeW, scopeH);
    ctx.fillStyle = "#9aa3af";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(tr(useStore.getState().lang, "scopeNoImg"), SCOPE_W / 2, sy2 + scopeH / 2);
  }

  ctx.fillStyle = "#9aa3af";
  ctx.font = '400 12px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  ctx.fillText("github.com/mysenselessname", SCOPE_W - pad, H - 12);
  ctx.textAlign = "left";
  ctx.fillStyle = "#5b6470";
  ctx.fillText("BoardMarker", pad, H - 12);

  return canvas;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

export async function buildPdf(project: BMProject): Promise<string> {
  const pages: { dataUrl: string; w: number; h: number }[] = [];

  for (const photo of project.photos) {
    const board = await buildBoardCanvas(project, photo, 2, true);
    const mime = project.bg === "transparent" ? "image/png" : "image/jpeg";
    const dataUrl = board.toDataURL(mime, 0.92);
    pages.push({ dataUrl, w: board.width, h: board.height });

    const scopes = photo.markers.filter(
      (m) => m.measure === "scope" && m.scopeImg && !photo.hiddenLayers.includes(m.layerId),
    );
    for (const m of scopes) {
      const c = await buildScopePageCanvas(project, photo, m);
      pages.push({ dataUrl: c.toDataURL("image/jpeg", 0.92), w: c.width, h: c.height });
    }
  }

  if (!pages.length) throw new Error("нет страниц");

  const w0 = pages[0].w * PT;
  const h0 = pages[0].h * PT;
  const doc = new jsPDF({ unit: "pt", format: [w0, h0], orientation: w0 > h0 ? "l" : "p" });
  doc.addImage(pages[0].dataUrl, "JPEG", 0, 0, w0, h0);
  pages[0].dataUrl = "";

  for (let i = 1; i < pages.length; i++) {
    const w = pages[i].w * PT;
    const h = pages[i].h * PT;
    doc.addPage([w, h], w > h ? "l" : "p");
    doc.addImage(pages[i].dataUrl, "JPEG", 0, 0, w, h);
    pages[i].dataUrl = "";
  }

  return doc.output("datauristring");
}
