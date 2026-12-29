import { create } from "zustand";
import { Lang, tr } from "./i18n";
import {
  BMProject,
  FieldImage,
  KINDS,
  Marker,
  Photo,
  PX_PER_CM,
  ToolState,
  defaultProject,
  makeMarker,
  makePhotoFromImage,
  uid,
} from "./types";
import {
  openProjectFolder,
  saveProjectFolder,
  readImageAsDataUrl,
  readImagePath,
  readDocumentFile,
  openMaterial,
  exportPng as tauriExportPng,
  exportPdf as tauriExportPdf,
  loadImageSize,
} from "./lib/tauri";
import { buildSaveBundle } from "./lib/saveBundle";
import { imgDisplaySize } from "./types";

const AUTOSAVE_KEY = "bm.autosave.v1";
const THEME_KEY = "bm.theme";
const LANG_KEY = "bm.lang";
const HISTORY_LIMIT = 60;

let nudgeTs = 0;
let nudgeId = "";

interface StoreState {
  project: BMProject;
  past: BMProject[];
  future: BMProject[];
  filePath: string | null;
  dirty: boolean;
  selection: string[];
  selectedImgId: string | null;
  tool: ToolState;
  theme: "dark" | "light";
  lang: Lang;
  status: string;
  crashSave: BMProject | null;
  markerCount: number;
  hideMarkers: boolean;
  showRuler: boolean;
  imageEditMode: boolean;
  zoom: number;
  scopeViewerId: string | null;
  showAbout: boolean;

  setHideMarkers(b: boolean): void;
  setShowRuler(b: boolean): void;
  setImageEditMode(b: boolean): void;
  setShowAbout(b: boolean): void;
  nudge(dx: number, dy: number): void;
  setZoom(z: number): void;
  openScopeViewer(id: string): void;
  closeScopeViewer(): void;
  setSelectedImg(id: string | null): void;
  setTool(patch: Partial<ToolState>): void;
  commit(fn: (p: BMProject) => void, status?: string): void;
  undo(): void;
  redo(): void;

  newProject(): void;
  openProject(): Promise<void>;
  saveProject(): Promise<void>;
  saveProjectAs(): Promise<void>;
  restoreCrash(): void;
  discardCrash(): void;

  addPhotoViaDialog(): Promise<void>;
  addPhotoFromPath(path: string): Promise<void>;
  addPhotoData(src: string, name: string): Promise<void>;
  removePhoto(id: string): void;
  updatePhoto(id: string, patch: Partial<Photo>): void;
  setActivePhoto(id: string): void;

  addImageToField(): Promise<void>;
  updateImage(photoId: string, imgId: string, patch: Partial<FieldImage>): void;
  deleteImage(photoId: string, imgId: string): void;
  fitImageToField(imgId: string): void;
  setFieldSize(w: number, h: number): void;

  addMarkerAt(x: number, y: number): void;
  updateMarkers(ids: string[], patch: Partial<Marker>, status?: string): void;
  deleteMarkers(ids: string[]): void;
  duplicateMarker(id: string): void;

  addLayer(name: string): void;
  updateLayer(id: string, patch: Partial<BMProject["layers"][0]>): void;
  deleteLayer(id: string): void;
  togglePhotoLayer(layerId: string): void;

  addGroup(name: string): void;
  updateGroup(id: string, patch: Partial<BMProject["groups"][0]>): void;
  deleteGroup(id: string): void;
  toggleMarkerGroup(markerIds: string[], groupId: string): void;

  addMaterial(): Promise<void>;
  removeMaterial(id: string): void;
  openMaterialDoc(id: string): Promise<void>;

  setSelection(ids: string[]): void;
  setTheme(t: "dark" | "light"): void;
  setLang(l: Lang): void;
  setProjectField(patch: Partial<BMProject>): void;
  setStatus(s: string): void;

  exportPng(scale: number, legend: boolean): Promise<void>;
  exportPdf(): Promise<void>;
}

function activePhoto(p: BMProject): Photo | null {
  return p.photos.find((ph) => ph.id === p.activePhotoId) ?? null;
}

function saveAutosave(p: BMProject) {
  try {
    localStorage.setItem(AUTOSAVE_KEY, JSON.stringify(p));
  } catch {
    /* переполнение localStorage — игнорируем */
  }
}

function toDisplayOld(
  w: number,
  h: number,
  rotation: number,
  flipH: boolean,
  flipV: boolean,
  p: { x: number; y: number },
): { x: number; y: number } {
  const swap = rotation === 90 || rotation === 270;
  const dw = swap ? h : w;
  const dh = swap ? w : h;
  let r: { x: number; y: number };
  switch (rotation) {
    case 90:
      r = { x: h - p.y, y: p.x };
      break;
    case 180:
      r = { x: w - p.x, y: h - p.y };
      break;
    case 270:
      r = { x: p.y, y: w - p.x };
      break;
    default:
      r = { x: p.x, y: p.y };
  }
  if (flipH) r.x = dw - r.x;
  if (flipV) r.y = dh - r.y;
  return r;
}

export function migrateProject(p: BMProject): BMProject {
  if (typeof p.fieldW !== "number" || typeof p.fieldH !== "number") {
    p.fieldW = p.photos[0]?.fieldW ?? Math.round(PX_PER_CM * 21);
    p.fieldH = p.photos[0]?.fieldH ?? Math.round(PX_PER_CM * 29.7);
  }
  for (const ph of p.photos as unknown as Record<string, unknown>[]) {
    if (typeof ph.fieldW === "number") {
      if (!Array.isArray(ph.images)) ph.images = [];
      if (!Array.isArray(ph.markers)) ph.markers = [];
      for (const im of (ph.images as FieldImage[]) || []) {
        if (typeof im.src !== "string") im.src = "";
      }
      for (const mk of (ph.markers as Marker[]) || []) {
        if (mk.plaqueRot === undefined) mk.plaqueRot = 0;
        if (mk.scopeImg === undefined) mk.scopeImg = null;
      }
      continue;
    }
    const w = ph.w as number;
    const h = ph.h as number;
    const rotation = (ph.rotation as number) || 0;
    const flipH = !!ph.flipH;
    const flipV = !!ph.flipV;
    const swap = rotation === 90 || rotation === 270;
    const dw = swap ? h : w;
    const dh = swap ? w : h;
    ph.fieldW = dw;
    ph.fieldH = dh;
    ph.images = [
      {
        id: uid(),
        src: typeof ph.src === "string" ? ph.src : "",
        w,
        h,
        x: 0,
        y: 0,
        scale: 1,
        rotation,
        flipH,
        flipV,
      },
    ] as FieldImage[];
    for (const mk of ((ph.markers as Marker[]) || []).slice()) {
      const conv = (pt: { x: number; y: number }) => toDisplayOld(w, h, rotation, flipH, flipV, pt);
      const a = conv({ x: mk.x, y: mk.y });
      mk.x = a.x;
      mk.y = a.y;
      const c = conv({ x: mk.px, y: mk.py });
      mk.px = c.x;
      mk.py = c.y;
      if (mk.linePts) mk.linePts = mk.linePts.map(conv);
      if (mk.angle) mk.angle = mk.angle + rotation * (flipH !== flipV ? -1 : 1);
      if (mk.plaqueRot === undefined) mk.plaqueRot = 0;
      if (mk.scopeImg === undefined) mk.scopeImg = null;
    }
    delete ph.src;
    delete ph.w;
    delete ph.h;
    delete ph.rotation;
    delete ph.flipH;
    delete ph.flipV;
  }
  for (const ph of p.photos) {
    ph.fieldW = p.fieldW;
    ph.fieldH = p.fieldH;
  }
  return p;
}

export const useStore = create<StoreState>((set, get) => ({
  project: defaultProject(),
  past: [],
  future: [],
  filePath: null,
  dirty: false,
  selection: [],
  selectedImgId: null,
  tool: {
    measureKind: "resistance",
    shape: "point",
    label: "",
    value: "",
    unit: "Ω",
    fontSize: 14,
    layerId: null,
    d: 10,
    w: 36,
    h: 24,
    angle: 0,
    lineW: 2,
    filled: false,
    rounded: false,
  },
  theme: (localStorage.getItem(THEME_KEY) as "dark" | "light") || "dark",
  lang: ((localStorage.getItem(LANG_KEY) as Lang) === "en" ? "en" : "ru") as Lang,
  status: "",
  crashSave: (() => {
    try {
      const raw = localStorage.getItem(AUTOSAVE_KEY);
      if (raw) {
        const p = migrateProject(JSON.parse(raw) as BMProject);
        if (p && Array.isArray(p.photos)) return p;
      }
    } catch {
      /* пусто */
    }
    return null;
  })(),
  markerCount: 0,
  hideMarkers: false,
  showRuler: true,
  imageEditMode: false,
  zoom: 1,
  scopeViewerId: null,
  showAbout: false,

  setHideMarkers(b) {
    set({ hideMarkers: b });
  },

  setShowAbout(b) {
    set({ showAbout: b });
  },

  setShowRuler(b) {
    set({ showRuler: b });
  },

  setImageEditMode(b) {
    set({ imageEditMode: b, selection: [] });
  },

  nudge(dx, dy) {
    const st = get();
    const now = Date.now();
    const coalesce = now - nudgeTs < 700 && nudgeId === (st.selection[0] ?? st.selectedImgId ?? "");
    nudgeTs = now;
    nudgeId = st.selection[0] ?? st.selectedImgId ?? "";
    const { project, past } = st;
    const next: BMProject = JSON.parse(JSON.stringify(project));
    if (st.imageEditMode && st.selectedImgId && !st.selection.length) {
      const ph = next.photos.find((z) => z.id === next.activePhotoId);
      const img = ph?.images.find((i) => i.id === st.selectedImgId);
      if (img) {
        img.x += dx;
        img.y += dy;
        if (coalesce) {
          set({ project: next, dirty: true });
        } else {
          set({
            project: next,
            past: [...past, project].slice(-HISTORY_LIMIT),
            future: [],
            dirty: true,
          });
        }
        saveAutosave(next);
      }
      return;
    }
    if (!st.selection.length) return;
    const ph = next.photos.find((z) => z.id === next.activePhotoId);
    if (!ph) return;
    for (const m of ph.markers) {
      if (!st.selection.includes(m.id)) continue;
      m.x += dx;
      m.y += dy;
      m.px += dx;
      m.py += dy;
      if (m.linePts) m.linePts = m.linePts.map((p) => ({ x: p.x + dx, y: p.y + dy }));
    }
    if (coalesce) {
      set({ project: next, dirty: true });
    } else {
      set({
        project: next,
        past: [...past, project].slice(-HISTORY_LIMIT),
        future: [],
        dirty: true,
      });
    }
    saveAutosave(next);
  },

  setZoom(z) {
    set({ zoom: z });
  },

  openScopeViewer(id) {
    set({ scopeViewerId: id });
  },

  closeScopeViewer() {
    set({ scopeViewerId: null });
  },

  setSelectedImg(id) {
    set({ selectedImgId: id, selection: [] });
  },

  setTool(patch) {
    const tool = { ...get().tool, ...patch };
    if (patch.measureKind) {
      const k = KINDS[patch.measureKind];
      tool.unit = k.unit;
      tool.label = "";
    }
    set({ tool });
  },

  commit(fn, status) {
    const { project, past } = get();
    const next: BMProject = JSON.parse(JSON.stringify(project));
    fn(next);
    set({
      project: next,
      past: [...past, project].slice(-HISTORY_LIMIT),
      future: [],
      dirty: true,
      status: status ?? "",
      markerCount: next.photos.reduce((s, ph) => s + ph.markers.length, 0),
    });
    saveAutosave(next);
  },

  undo() {
    const { past, project, future } = get();
    if (!past.length) return;
    const prev = past[past.length - 1];
    set({
      project: prev,
      past: past.slice(0, -1),
      future: [project, ...future].slice(0, HISTORY_LIMIT),
      dirty: true,
      markerCount: prev.photos.reduce((s, ph) => s + ph.markers.length, 0),
    });
    saveAutosave(prev);
  },

  redo() {
    const { past, project, future } = get();
    if (!future.length) return;
    const next = future[0];
    set({
      project: next,
      past: [...past, project].slice(-HISTORY_LIMIT),
      future: future.slice(1),
      dirty: true,
      markerCount: next.photos.reduce((s, ph) => s + ph.markers.length, 0),
    });
    saveAutosave(next);
  },

  newProject() {
    const p = defaultProject();
    set({
      project: p,
      past: [],
      future: [],
      filePath: null,
      dirty: false,
      selection: [],
      selectedImgId: null,
      markerCount: 0,
      status: S("stCreated"),
    });
    saveAutosave(p);
    const t = get().tool;
    set({ tool: { ...t, layerId: p.layers[0].id } });
  },

  async openProject() {
    const res = await openProjectFolder();
    if (!res) return;
    try {
      const [raw, dir, isFolder] = res;
      const p = migrateProject(JSON.parse(raw) as BMProject);
      if (!Array.isArray(p.photos) || !Array.isArray(p.layers)) throw new Error("bad");
      if (!p.layers.length) p.layers = [{ id: uid(), name: "Основной", locked: false }];
      if (!p.groups) p.groups = [];
      if (!p.materials) p.materials = [];
      if (!p.note) p.note = "";
      if (!p.bg) p.bg = "white";
      let imgTotal = 0;
      let imgFixed = 0;
      if (isFolder) {
        const fix = async (s: unknown): Promise<string> => {
          if (typeof s !== "string" || !s || s.startsWith("data:")) return typeof s === "string" ? s : "";
          try {
            const [du] = await readImagePath(`${dir}/${s}`);
            imgFixed++;
            return du;
          } catch {
            return s;
          }
        };
        for (const ph of p.photos) {
          if (!Array.isArray(ph.images)) ph.images = [];
          for (const im of ph.images) {
            im.src = await fix(im.src);
          }
          if (!Array.isArray(ph.markers)) ph.markers = [];
          for (const m of ph.markers) {
            if (m.scopeImg) m.scopeImg = await fix(m.scopeImg);
          }
        }
        if (!Array.isArray(p.materials)) p.materials = [];
        for (const mat of p.materials) {
          mat.data = await fix(mat.data);
        }
      }
      imgTotal = p.photos.reduce((s, ph) => s + (ph.images?.length ?? 0), 0);
      const imgData = p.photos.reduce(
        (s, ph) =>
          s + (ph.images ?? []).filter((i) => typeof i?.src === "string" && i.src.startsWith("data:")).length,
        0,
      );
      console.log("[open] фото:", p.photos.length, "изображений:", imgTotal, "data-url:", imgData, "дочитано:", imgFixed);
      set({
        project: p,
        past: [],
        future: [],
        filePath: isFolder ? dir : null,
        dirty: true,
        selection: [],
        selectedImgId: null,
        imageEditMode: false,
        markerCount: p.photos.reduce((s, ph) => s + ph.markers.length, 0),
        status: isFolder
          ? `${S("stOpenedFolder")}: ${dir} — ${p.photos.length} / ${imgData}/${imgTotal}`
          : S("stOpenedLegacy"),
      });
      saveAutosave(p);
      const t = get().tool;
      set({ tool: { ...t, layerId: p.layers[0].id } });
    } catch (e) {
      set({ status: `${S("stOpenError")}: ${e}` });
    }
  },

  async saveProject() {
    const { project, filePath } = get();
    const { json, files } = buildSaveBundle(project);
    const safe = project.name.replace(/[\\/:*?"<>|]/g, "_") || "проект";
    const res = await saveProjectFolder(filePath, json, files, `${safe}.boardmarker`);
    if (res) {
      set({ filePath: res, dirty: false, status: `${S("stSaved")}: ${res}` });
    }
  },

  async saveProjectAs() {
    const { project } = get();
    const { json, files } = buildSaveBundle(project);
    const safe = project.name.replace(/[\\/:*?"<>|]/g, "_") || "проект";
    const res = await saveProjectFolder(null, json, files, `${safe}.boardmarker`);
    if (res) {
      set({ filePath: res, dirty: false, status: `${S("stSaved")}: ${res}` });
    }
  },

  restoreCrash() {
    const p = get().crashSave;
    if (!p) return;
    set({
      project: p,
      past: [],
      future: [],
      filePath: null,
      dirty: true,
      crashSave: null,
      markerCount: p.photos.reduce((s, ph) => s + ph.markers.length, 0),
      status: "Автосохранение восстановлено",
    });
  },

  discardCrash() {
    localStorage.removeItem(AUTOSAVE_KEY);
    set({ crashSave: null });
  },

  async addPhotoViaDialog() {
    const res = await readImageAsDataUrl();
    if (!res) return;
    await get().addPhotoData(res[0], res[1]);
  },

  async addPhotoFromPath(path) {
    try {
      const res = await readImagePath(path);
      await get().addPhotoData(res[0], res[1]);
    } catch {
      set({ status: S("stReadFail") });
    }
  },

  async addPhotoData(src, name) {
    try {
      const size = await loadImageSize(src);
      const side = String.fromCharCode(65 + get().project.photos.length);
      const { fieldW, fieldH } = get().project;
      const photo = makePhotoFromImage(src, size.w, size.h, name, side, fieldW, fieldH);
      get().commit((p) => {
        p.photos.push(photo);
        p.activePhotoId = photo.id;
      }, S("stPhotoAdded"));
    } catch {
      set({ status: S("stLoadFail") });
    }
  },

  removePhoto(id) {
    get().commit((p) => {
      const idx = p.photos.findIndex((ph) => ph.id === id);
      if (idx >= 0) p.photos.splice(idx, 1);
      if (p.activePhotoId === id) p.activePhotoId = p.photos[0]?.id ?? null;
    }, S("stPhotoDeleted"));
    set({ selectedImgId: null });
  },

  updatePhoto(id, patch) {
    get().commit((p) => {
      const ph = p.photos.find((x) => x.id === id);
      if (ph) Object.assign(ph, patch);
    });
  },

  setActivePhoto(id) {
    get().commit((p) => {
      p.activePhotoId = id;
    });
    set({ selection: [], selectedImgId: null });
  },

  async addImageToField() {
    let photo = activePhoto(get().project);
    if (!photo) {
      await get().addPhotoViaDialog();
      return;
    }
    const res = await readImageAsDataUrl();
    if (!res) return;
    try {
      const size = await loadImageSize(res[0]);
      const id = uid();
      const img: FieldImage = {
        id,
        src: res[0],
        w: size.w,
        h: size.h,
        x: 0,
        y: 0,
        scale: 1,
        rotation: 0,
        flipH: false,
        flipV: false,
      };
      const d = imgDisplaySize(img);
      let k = 1;
      if (d.w > photo.fieldW * 0.9 || d.h > photo.fieldH * 0.9) {
        k = Math.min((photo.fieldW * 0.9) / d.w, (photo.fieldH * 0.9) / d.h);
        img.scale = k;
      }
      const d2 = imgDisplaySize(img);
      img.x = Math.round((photo.fieldW - d2.w) / 2);
      img.y = Math.round((photo.fieldH - d2.h) / 2);
      const imgId = id;
      get().commit((p) => {
        const ph = p.photos.find((z) => z.id === p.activePhotoId);
        if (ph) ph.images.push(img);
      }, S("stImgAdded"));
      set({ selectedImgId: imgId });
    } catch {
      set({ status: S("stLoadFail") });
    }
  },

  updateImage(photoId, imgId, patch) {
    get().commit((p) => {
      const ph = p.photos.find((x) => x.id === photoId);
      const img = ph?.images.find((i) => i.id === imgId);
      if (img) Object.assign(img, patch);
    });
  },

  deleteImage(photoId, imgId) {
    get().commit((p) => {
      const ph = p.photos.find((x) => x.id === photoId);
      if (ph) ph.images = ph.images.filter((i) => i.id !== imgId);
    }, S("stImgDeleted"));
    if (get().selectedImgId === imgId) set({ selectedImgId: null });
  },

  fitImageToField(imgId) {
    const photo = activePhoto(get().project);
    const img = photo?.images.find((i) => i.id === imgId);
    if (!photo || !img) return;
    const d = imgDisplaySize({ ...img, scale: 1 });
    const k = Math.min(photo.fieldW / d.w, photo.fieldH / d.h);
    const d2 = { w: d.w * k, h: d.h * k };
    get().updateImage(photo.id, imgId, {
      scale: k,
      x: Math.round((photo.fieldW - d2.w) / 2),
      y: Math.round((photo.fieldH - d2.h) / 2),
      rotation: 0,
    });
  },

  setFieldSize(w, h) {
    const fw = Math.max(100, Math.round(w));
    const fh = Math.max(100, Math.round(h));
    get().commit((p) => {
      p.fieldW = fw;
      p.fieldH = fh;
      for (const ph of p.photos) {
        ph.fieldW = fw;
        ph.fieldH = fh;
      }
    }, S("stFieldResized"));
  },

  addMarkerAt(x, y) {
    const { tool, project } = get();
    const photo = activePhoto(project);
    if (!photo) {
      set({ status: S("stNoPhoto") });
      return;
    }
    const layer = project.layers.find((l) => l.id === (tool.layerId || project.layers[0].id));
    if (!layer || layer.locked) {
      set({ status: S("stLayerLocked") });
      return;
    }
    const m = makeMarker(tool, x, y);
    m.layerId = layer.id;
    if (tool.measureKind === "scope" && !tool.label) {
      const n = photo.markers.filter((z) => z.measure === "scope").length + 1;
      m.label = `OSC${n}`;
    }
    get().commit((p) => {
      const ph = p.photos.find((z) => z.id === p.activePhotoId);
      if (ph) ph.markers.push(m);
    }, S("stMarkerAdded"));
    set({ selection: [m.id], selectedImgId: null });
  },

  updateMarkers(ids, patch, status) {
    get().commit((p) => {
      const ph = p.photos.find((z) => z.id === p.activePhotoId);
      if (!ph) return;
      for (const m of ph.markers) if (ids.includes(m.id)) Object.assign(m, patch);
    }, status);
  },

  deleteMarkers(ids) {
    get().commit((p) => {
      const ph = p.photos.find((z) => z.id === p.activePhotoId);
      if (!ph) return;
      ph.markers = ph.markers.filter((m) => !ids.includes(m.id));
    }, S("stDeleted"));
    set({ selection: [] });
  },

  duplicateMarker(id) {
    get().commit((p) => {
      const ph = p.photos.find((z) => z.id === p.activePhotoId);
      if (!ph) return;
      const m = ph.markers.find((z) => z.id === id);
      if (!m) return;
      const copy: Marker = { ...JSON.parse(JSON.stringify(m)), id: uid() };
      copy.x += 24;
      copy.y += 24;
      copy.px += 24;
      copy.py += 24;
      ph.markers.push(copy);
      setTimeout(() => set({ selection: [copy.id] }), 0);
    }, S("stCopied"));
  },

  addLayer(name) {
    get().commit((p) => {
      p.layers.push({ id: uid(), name, locked: false });
    }, S("stLayerCreated"));
  },

  updateLayer(id, patch) {
    get().commit((p) => {
      const l = p.layers.find((x) => x.id === id);
      if (l) Object.assign(l, patch);
    });
  },

  deleteLayer(id) {
    const { project } = get();
    if (project.layers.length <= 1) {
      set({ status: S("stLastLayer") });
      return;
    }
    get().commit((p) => {
      p.layers = p.layers.filter((l) => l.id !== id);
      for (const ph of p.photos) {
        ph.hiddenLayers = ph.hiddenLayers.filter((x) => x !== id);
        for (const m of ph.markers) if (m.layerId === id) m.layerId = p.layers[0].id;
      }
    }, S("stLayerDeleted"));
    const t = get().tool;
    if (t.layerId === id) set({ tool: { ...t, layerId: get().project.layers[0].id } });
  },

  togglePhotoLayer(layerId) {
    get().commit((p) => {
      const ph = p.photos.find((z) => z.id === p.activePhotoId);
      if (!ph) return;
      ph.hiddenLayers = ph.hiddenLayers.includes(layerId)
        ? ph.hiddenLayers.filter((x) => x !== layerId)
        : [...ph.hiddenLayers, layerId];
    });
  },

  addGroup(name) {
    get().commit((p) => {
      p.groups.push({ id: uid(), name, color: null });
    }, "Группа создана");
  },

  updateGroup(id, patch) {
    get().commit((p) => {
      const g = p.groups.find((x) => x.id === id);
      if (g) Object.assign(g, patch);
    });
  },

  deleteGroup(id) {
    get().commit((p) => {
      p.groups = p.groups.filter((g) => g.id !== id);
      for (const ph of p.photos)
        for (const m of ph.markers) m.groups = m.groups.filter((g) => g !== id);
    }, "Группа удалена");
  },

  toggleMarkerGroup(markerIds, groupId) {
    get().commit((p) => {
      const ph = p.photos.find((z) => z.id === p.activePhotoId);
      if (!ph) return;
      for (const m of ph.markers) {
        if (!markerIds.includes(m.id)) continue;
        m.groups = m.groups.includes(groupId)
          ? m.groups.filter((g) => g !== groupId)
          : [...m.groups, groupId];
      }
    }, "Группы обновлены");
  },

  async addMaterial() {
    const res = await readDocumentFile();
    if (!res) return;
    const [dataUrl, name, size] = res;
    const mime = dataUrl.slice(5, dataUrl.indexOf(";"));
    get().commit((p) => {
      p.materials.push({
        id: uid(),
        name,
        mime,
        data: dataUrl,
        size,
      });
    }, S("stMatAdded"));
  },

  removeMaterial(id) {
    get().commit((p) => {
      p.materials = p.materials.filter((m) => m.id !== id);
    }, S("stMatDeleted"));
  },

  async openMaterialDoc(id) {
    const m = get().project.materials.find((x) => x.id === id);
    if (!m) return;
    try {
      await openMaterial(m.data, m.name);
    } catch {
      set({ status: S("stDocOpenFail") });
    }
  },

  setSelection(ids) {
    set({ selection: ids });
    if (ids.length) set({ selectedImgId: null });
  },

  setTheme(t) {
    localStorage.setItem(THEME_KEY, t);
    set({ theme: t });
  },

  setLang(l) {
    localStorage.setItem(LANG_KEY, l);
    set({ lang: l, status: l === "ru" ? "Язык: русский" : "Language: English" });
  },

  setProjectField(patch) {
    get().commit((p) => {
      Object.assign(p, patch);
    });
  },

  setStatus(s) {
    set({ status: s });
  },

  async exportPng(scale, legend) {
    const { project } = get();
    const photo = activePhoto(project);
    if (!photo) {
      set({ status: S("stNoPhotoExport") });
      return;
    }
    try {
      set({ status: S("stPreparing") });
      const { renderExport } = await import("./lib/exportPng");
      const dataUrl = await renderExport(project, photo, scale, legend);
      const res = await tauriExportPng(
        dataUrl,
        `${photo.title.replace(/[\\/:*?"<>|]/g, "_")}.png`,
      );
      if (res) set({ status: `${S("stPngSaved")}: ${res}` });
    } catch (e) {
      set({ status: `${S("stExportError")}: ${e}` });
    }
  },

  async exportPdf() {
    const { project } = get();
    if (!project.photos.length) {
      set({ status: S("stNoPhotoExport") });
      return;
    }
    try {
      set({ status: S("stPreparingPdf") });
      const { buildPdf } = await import("./lib/exportPdf");
      const dataUrl = await buildPdf(project);
      const safe = project.name.replace(/[\\/:*?"<>|]/g, "_");
      const res = await tauriExportPdf(dataUrl, `${safe}.pdf`);
      if (res) set({ status: `${S("stPdfSaved")}: ${res}` });
    } catch (e) {
      set({ status: `${S("stPdfError")}: ${e}` });
    }
  },
}));

const S = (k: string) => tr(useStore.getState().lang, k);

export function useActivePhoto(): Photo | null {
  return useStore((s) => s.project.photos.find((p) => p.id === s.project.activePhotoId) ?? null);
}

if (import.meta.env.DEV) {
  (window as unknown as Record<string, unknown>).__bmStore = useStore;
}
