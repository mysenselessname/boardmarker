import { BMProject, Photo } from "../types";
import { drawField } from "./render";

import { useStore } from "../store";

export const GITHUB_URL = "https://github.com/mysenselessname";

export function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

export async function loadFieldImages(photo: Photo): Promise<Map<string, HTMLImageElement>> {
  const map = new Map<string, HTMLImageElement>();
  await Promise.all(
    photo.images.map(async (img) => {
      try {
        map.set(img.id, await loadImage(img.src));
      } catch {
        /* пропускаем */
      }
    }),
  );
  return map;
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxW: number,
  maxLines = 4,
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
  if (lines.length >= maxLines) lines[maxLines - 1] += "…";
  return lines;
}

export function buildBoardCanvas(
  project: BMProject,
  photo: Photo,
  scale: number,
  _legend?: boolean,
): Promise<HTMLCanvasElement> {
  const d = { w: photo.fieldW, h: photo.fieldH };
  return (async () => {
    const imageEls = await loadFieldImages(photo);
    const lang = useStore.getState().lang;
    const dark = project.bg === "black";

    const pad = 16;
    const footerH = 46;
    const bodyW = Math.round(d.w * scale);
    const bodyH = Math.round(d.h * scale);

    const probe = document.createElement("canvas").getContext("2d")!;
    probe.font = '400 13px "Segoe UI", system-ui, sans-serif';
    const noteLines = project.note
      ? wrapText(probe, project.note, bodyW - 8)
      : [];

    const nameH = 34;
    const noteH = noteLines.length * 19;
    const headerH = nameH + noteH + 10;
    const cw = pad + bodyW + pad;
    const ch = pad + headerH + 12 + bodyH + 12 + footerH;
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.min(cw, 16384));
    canvas.height = Math.max(1, Math.min(ch, 16384));
    const ctx = canvas.getContext("2d")!;

    const bg = project.bg;
    if (bg === "white") {
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    } else if (bg === "black") {
      ctx.fillStyle = "#000000";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }

    const fg = dark ? "#eeeeee" : "#1a1d23";
    const muted = dark ? "#9aa3af" : "#5b6470";

    let hy = pad;
    ctx.fillStyle = fg;
    ctx.font = '600 24px "Segoe UI", system-ui, sans-serif';
    ctx.textBaseline = "top";
    ctx.textAlign = "left";
    ctx.fillText(project.name, pad, hy);
    const dateStr = new Date().toLocaleString(lang === "ru" ? "ru-RU" : "en-GB");
    ctx.font = '400 13px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = "right";
    ctx.fillStyle = muted;
    ctx.fillText(`${photo.title} · ${dateStr}`, pad + bodyW, hy + 8);
    ctx.textAlign = "left";
    hy += nameH;

    if (noteLines.length) {
      ctx.fillStyle = muted;
      ctx.font = '400 13px "Segoe UI", system-ui, sans-serif';
      for (const ln of noteLines) {
        ctx.fillText(ln, pad, hy);
        hy += 19;
      }
    }

    const oy = pad + headerH + 12;
    ctx.save();
    ctx.translate(pad, oy);
    ctx.scale(scale, scale);
    drawField(ctx, photo, imageEls, {
      hideMarkers: false,
      selection: [],
      selectedImgId: null,
    });
    ctx.restore();

    const fy = ch - footerH / 2;
    const footerFg = dark ? "#3a7bd5" : "#2563eb";
    ctx.save();
    ctx.fillStyle = "rgba(242,244,247,0.96)";
    ctx.fillRect(0, ch - footerH, canvas.width, footerH);
    ctx.fillStyle = footerFg;
    ctx.font = '600 15px "Segoe UI", system-ui, sans-serif';
    ctx.textBaseline = "middle";
    ctx.textAlign = "left";
    ctx.fillText("github.com/mysenselessname", pad, fy);
    ctx.fillStyle = dark ? "#777f8a" : "#8a93a0";
    ctx.font = '400 12px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = "right";
    ctx.fillText("BoardMarker", canvas.width - pad, fy);
    ctx.restore();

    return canvas;
  })();
}

export async function renderExport(
  project: BMProject,
  photo: Photo,
  scale: number,
  legend: boolean,
): Promise<string> {
  const canvas = await buildBoardCanvas(project, photo, scale, legend);
  return canvas.toDataURL("image/png");
}

export { drawField };
