import { BMProject, KIND_LIST, Photo, imgDisplaySize } from "../types";
import { drawField, drawMarker } from "./render";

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

export function buildBoardCanvas(
  project: BMProject,
  photo: Photo,
  scale: number,
  legend: boolean,
): Promise<HTMLCanvasElement> {
  const d = { w: photo.fieldW, h: photo.fieldH };
  return (async () => {
    const imageEls = await loadFieldImages(photo);

    const pad = 14;
    const footerH = 52;
    const legendW = legend ? 320 : 0;
    const bodyW = Math.round(d.w * scale);
    const bodyH = Math.round(d.h * scale);
    const cw = pad + bodyW + (legend ? pad + legendW : pad);
    const ch = pad + bodyH + footerH;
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

    const ox = pad;
    const oy = pad;

    ctx.save();
    ctx.translate(ox, oy);
    ctx.scale(scale, scale);
    drawField(ctx, photo, imageEls, {
      hideMarkers: false,
      selection: [],
      selectedImgId: null,
    });
    ctx.restore();

    if (legend) {
      const lx = pad + bodyW + pad;
      const dark = bg === "black";
      const fg = dark ? "#eeeeee" : "#1a1d23";
      const muted = dark ? "#9aa3af" : "#5b6470";
      ctx.save();
      ctx.fillStyle = fg;
      ctx.font = '600 20px "Segoe UI", system-ui, sans-serif';
      ctx.fillText("Легенда", lx, 34);
      let y = 66;
      const visible = photo.markers.filter((m) => !photo.hiddenLayers.includes(m.layerId));
      for (const k of KIND_LIST) {
        const items = visible.filter((m) => m.type === "measure" && m.measure === k.id);
        if (!items.length) continue;
        ctx.fillStyle = k.color;
        ctx.fillRect(lx, y - 12, 5, 18);
        ctx.fillStyle = fg;
        ctx.font = '500 16px "Segoe UI", system-ui, sans-serif';
        ctx.fillText(`${k.label} — ${items.length}`, lx + 14, y + 2);
        y += 30;
        const maxList = 24;
        items.slice(0, maxList).forEach((m) => {
          ctx.fillStyle = muted;
          ctx.font = '400 13px "Segoe UI", system-ui, sans-serif';
          const txt = `${m.label || k.label} ${m.value}${m.unit ? " " + m.unit : ""}`.trim();
          ctx.fillText(txt, lx + 14, y + 2);
          y += 20;
        });
        if (items.length > maxList) {
          ctx.fillStyle = muted;
          ctx.font = '400 13px "Segoe UI", system-ui, sans-serif';
          ctx.fillText(`… ещё ${items.length - maxList}`, lx + 14, y + 2);
          y += 20;
        }
        y += 8;
      }
      const comps = visible.filter((m) => m.type === "component");
      if (comps.length) {
        ctx.fillStyle = fg;
        ctx.font = '600 16px "Segoe UI", system-ui, sans-serif';
        ctx.fillText(`Компоненты — ${comps.length}`, lx, y + 2);
        y += 26;
        comps.slice(0, 30).forEach((m) => {
          ctx.fillStyle = muted;
          ctx.font = '400 13px "Segoe UI", system-ui, sans-serif';
          ctx.fillText(m.label, lx + 14, y + 2);
          y += 20;
        });
      }
      ctx.restore();
    }

    const fy = ch - footerH / 2;
    const dark = bg === "black";
    const footerFg = dark ? "#cccccc" : "#3a4150";
    ctx.save();
    ctx.fillStyle = "rgba(242,244,247,0.96)";
    ctx.fillRect(0, ch - footerH, canvas.width, footerH);
    ctx.fillStyle = footerFg;
    ctx.font = '600 17px "Segoe UI", system-ui, sans-serif';
    ctx.textBaseline = "middle";
    ctx.fillText("BoardMarker", pad, fy);
    ctx.font = '400 13px "Segoe UI", system-ui, sans-serif';
    const date = new Date().toLocaleDateString("ru-RU");
    ctx.textAlign = "right";
    ctx.fillText(`${project.name} · ${photo.title} · ${date}`, canvas.width - pad, fy);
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

export { drawMarker, imgDisplaySize };
