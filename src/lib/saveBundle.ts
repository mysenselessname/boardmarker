import { BMProject } from "../types";
import type { SaveFileEntry } from "./tauri";

function extFromDataUrl(dataUrl: string): string {
  const mime = dataUrl.slice(5, dataUrl.indexOf(";"));
  const sub = mime.split("/")[1] || "png";
  if (sub === "jpeg") return "jpg";
  return sub;
}

function extFromName(name: string, dataUrl: string): string {
  const m = /\.([A-Za-z0-9]+)$/.exec(name);
  if (m) return m[1].toLowerCase();
  const mime = dataUrl.slice(5, dataUrl.indexOf(";"));
  if (mime === "application/pdf") return "pdf";
  return extFromDataUrl(dataUrl);
}

function sanitize(name: string): string {
  return name.replace(/[^A-Za-z0-9А-Яа-я._-]+/g, "_").slice(0, 60);
}

export function buildSaveBundle(project: BMProject): {
  json: string;
  files: SaveFileEntry[];
} {
  const clone: BMProject = JSON.parse(JSON.stringify(project));
  const files: SaveFileEntry[] = [];

  for (const ph of clone.photos) {
    for (const img of ph.images) {
      if (img.src.startsWith("data:")) {
        const rel = `images/img_${img.id}.${extFromDataUrl(img.src)}`;
        files.push({ path: rel, dataUrl: img.src });
        img.src = rel;
      }
    }
    for (const m of ph.markers) {
      if (m.scopeImg && m.scopeImg.startsWith("data:")) {
        const rel = `images/osc_${m.id}.${extFromDataUrl(m.scopeImg)}`;
        files.push({ path: rel, dataUrl: m.scopeImg });
        m.scopeImg = rel;
      }
    }
  }

  for (const mat of clone.materials) {
    if (mat.data.startsWith("data:")) {
      const rel = `docs/mat_${mat.id}_${sanitize(mat.name)}.${extFromName(mat.name, mat.data)}`;
      files.push({ path: rel, dataUrl: mat.data });
      mat.data = rel;
    }
  }

  return { json: JSON.stringify(clone), files };
}
