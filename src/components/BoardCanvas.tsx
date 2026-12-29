import { useCallback, useEffect, useRef, useState } from "react";
import { useStore, useActivePhoto } from "../store";
import { FieldImage, Marker, Pt, imgDisplaySize } from "../types";
import {
  drawField,
  layoutPlaque,
  distToSegment,
  resolveColor,
} from "../lib/render";
import { tr } from "../i18n";


type Drag =
  | { kind: "pan"; sx: number; sy: number; tx: number; ty: number }
  | { kind: "plaque"; id: string; start: Pt; origPx: number; origPy: number }
  | { kind: "anchor"; id: string; start: Pt; orig: Marker }
  | { kind: "vertex"; id: string; idx: number }
  | { kind: "imgmove"; id: string; start: Pt; origX: number; origY: number }
  | { kind: "imgscale"; id: string; start: Pt; orig: FieldImage; dist0: number }
  | { kind: "box"; sx: number; sy: number; cx: number; cy: number }
  | null;

interface CtxMenu {
  x: number;
  y: number;
  markerId: string;
  pt?: Pt;
  vertexIdx?: number;
}

interface InlineEdit {
  id: string;
  label: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

const RULER = 20;

export default function BoardCanvas() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const photo = useActivePhoto();
  const project = useStore((s) => s.project);
  const selection = useStore((s) => s.selection);
  const selectedImgId = useStore((s) => s.selectedImgId);
  const theme = useStore((s) => s.theme);
  const hideMarkers = useStore((s) => s.hideMarkers);
  const showRuler = useStore((s) => s.showRuler);
  const imgEdit = useStore((s) => s.imageEditMode);

  const [view, setView] = useState({ scale: 1, tx: RULER, ty: RULER });
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [ctxMenu, setCtxMenu] = useState<CtxMenu | null>(null);
  const [inline, setInline] = useState<InlineEdit | null>(null);
  const [box, setBox] = useState<Pt[] | null>(null);

  const viewRef = useRef(view);
  viewRef.current = view;
  const dragRef = useRef<Drag>(null);
  const overrideRef = useRef<{ kind: "marker" | "image"; id: string; patch: Record<string, unknown> } | null>(null);
  const imgElsRef = useRef(new Map<string, HTMLImageElement>());
  const [imgTick, setImgTick] = useState(0);
  const spaceRef = useRef(false);
  const fittedRef = useRef<string | null>(null);

  const store = useStore;

  const livePhoto = useCallback(() => {
    if (!photo) return null;
    const ov = overrideRef.current;
    if (!ov) return photo;
    if (ov.kind === "marker") {
      return {
        ...photo,
        markers: photo.markers.map((m) => (m.id === ov.id ? { ...m, ...ov.patch } : m)),
      };
    }
    return {
      ...photo,
      images: photo.images.map((im) => (im.id === ov.id ? { ...im, ...ov.patch } : im)),
    };
  }, [photo]);

  const redraw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.max(1, Math.round(size.w * dpr));
    canvas.height = Math.max(1, Math.round(size.h * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size.w, size.h);
    const dark = theme === "dark";
    ctx.fillStyle = dark ? "#14161b" : "#d5d8de";
    ctx.fillRect(0, 0, size.w, size.h);

    const ph = livePhoto();
    if (!ph) {
      ctx.fillStyle = dark ? "#5b6470" : "#8a93a0";
      ctx.font = "600 22px system-ui";
      ctx.textAlign = "center";
      ctx.fillText(tr(store.getState().lang, "emptyCanvas"), size.w / 2, size.h / 2);
      return;
    }

    ctx.save();
    ctx.translate(view.tx, view.ty);
    ctx.scale(view.scale, view.scale);
    ctx.fillStyle = dark ? "#1b1e26" : "#c3c8d0";
    ctx.fillRect(0, 0, ph.fieldW, ph.fieldH);
    ctx.strokeStyle = dark ? "#3a3f4a" : "#9aa1ab";
    ctx.lineWidth = 1 / view.scale;
    ctx.strokeRect(0, 0, ph.fieldW, ph.fieldH);
    drawField(ctx, ph, imgElsRef.current, {
      hideMarkers,
      selection: selection.slice(),
      selectedImgId,
    });
    ctx.restore();

    if (box && box.length === 2) {
      ctx.save();
      ctx.strokeStyle = "#3b82f6";
      ctx.fillStyle = "rgba(59,130,246,0.12)";
      const x = Math.min(box[0].x, box[1].x);
      const y = Math.min(box[0].y, box[1].y);
      ctx.fillRect(x, y, Math.abs(box[1].x - box[0].x), Math.abs(box[1].y - box[0].y));
      ctx.strokeRect(x, y, Math.abs(box[1].x - box[0].x), Math.abs(box[1].y - box[0].y));
      ctx.restore();
    }

    if (showRuler) {
      drawRulers(ctx);
    }

    function drawRulers(c: CanvasRenderingContext2D) {
      const v = viewRef.current;
      c.save();
      c.fillStyle = "#23262e";
      c.fillRect(0, 0, size.w, RULER);
      c.fillRect(0, 0, RULER, size.h);
      c.strokeStyle = "#454b57";
      c.lineWidth = 1;
      c.beginPath();
      c.moveTo(0, RULER + 0.5);
      c.lineTo(size.w, RULER + 0.5);
      c.moveTo(RULER + 0.5, 0);
      c.lineTo(RULER + 0.5, size.h);
      c.stroke();
      const steps = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000];
      let step = steps[steps.length - 1];
      for (const s of steps) {
        if (s * v.scale >= 56) {
          step = s;
          break;
        }
      }
      c.fillStyle = "#8a93a0";
      c.font = "500 9px system-ui";
      c.textBaseline = "middle";
      c.strokeStyle = "#454b57";
      const fx0 = Math.floor(-v.tx / v.scale / step) * step;
      const fx1 = Math.ceil((size.w - v.tx) / v.scale / step) * step;
      for (let fx = fx0; fx <= fx1; fx += step) {
        const x = v.tx + fx * v.scale;
        c.beginPath();
        c.moveTo(x, RULER - 7);
        c.lineTo(x, RULER);
        c.stroke();
        c.textAlign = "center";
        c.fillText(String(fx), x, RULER / 2 - 2);
      }
      const fy0 = Math.floor(-v.ty / v.scale / step) * step;
      const fy1 = Math.ceil((size.h - v.ty) / v.scale / step) * step;
      for (let fy = fy0; fy <= fy1; fy += step) {
        const y = v.ty + fy * v.scale;
        c.beginPath();
        c.moveTo(RULER - 7, y);
        c.lineTo(RULER, y);
        c.stroke();
        c.save();
        c.translate(RULER / 2 - 2, y);
        c.rotate(-Math.PI / 2);
        c.textAlign = "center";
        c.fillText(String(fy), 0, 0);
        c.restore();
      }
      c.fillStyle = "#2b3039";
      c.fillRect(0, 0, RULER, RULER);
      c.fillStyle = "#8a93a0";
      c.font = "600 8px system-ui";
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.fillText("px", RULER / 2, RULER / 2);
      c.restore();
    }
  }, [photo, project, size, view, theme, hideMarkers, selection, selectedImgId, box, imgTick, showRuler, livePhoto]);

  useEffect(() => {
    redraw();
  }, [redraw]);

  useEffect(() => {
    if (!photo) {
      imgElsRef.current.clear();
      fittedRef.current = null;
      return;
    }
    const dead: string[] = [];
    for (const id of imgElsRef.current.keys()) {
      if (!photo.images.find((i) => i.id === id)) dead.push(id);
    }
    for (const id of dead) imgElsRef.current.delete(id);
    let pending = 0;
    for (const img of photo.images) {
      if (imgElsRef.current.has(img.id)) continue;
      if (typeof img.src !== "string" || !img.src) continue;
      pending++;
      const el = new Image();
      el.onload = () => {
        setImgTick((t) => t + 1);
      };
      el.onerror = () => {
        console.error("[img] ошибка загрузки:", img.id, String(img.src).slice(0, 40));
        store.getState().setStatus(
          `${tr(store.getState().lang, "stImgError")} ${String(img.src).slice(0, 30)}…`,
        );
      };
      el.src = img.src;
      imgElsRef.current.set(img.id, el);
    }
    if (pending) setImgTick((t) => t + 1);
  }, [photo?.id, photo?.images]);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      setSize({ w: el.clientWidth, h: el.clientHeight });
    });
    ro.observe(el);
    setSize({ w: el.clientWidth, h: el.clientHeight });
    return () => ro.disconnect();
  }, []);

  const fit = useCallback(() => {
    if (!photo || !size.w) return;
    const s = Math.max(
      0.05,
      Math.min((size.w - RULER - 30) / photo.fieldW, (size.h - RULER - 30) / photo.fieldH, 4),
    );
    setView({
      scale: s,
      tx: RULER + (size.w - RULER - photo.fieldW * s) / 2,
      ty: RULER + (size.h - RULER - photo.fieldH * s) / 2,
    });
  }, [photo, size]);

  useEffect(() => {
    if (photo && fittedRef.current !== photo.id) {
      fittedRef.current = photo.id;
      const t = setTimeout(fit, 30);
      return () => clearTimeout(t);
    }
  }, [photo, fit, imgTick, size]);

  useEffect(() => {
    store.getState().setZoom(view.scale);
  }, [view.scale, store]);

  const screenToField = (e: { clientX: number; clientY: number }): Pt => {
    const rect = canvasRef.current!.getBoundingClientRect();
    const v = viewRef.current;
    return {
      x: (e.clientX - rect.left - v.tx) / v.scale,
      y: (e.clientY - rect.top - v.ty) / v.scale,
    };
  };

  const imgHit = (mp: Pt): FieldImage | null => {
    if (!photo) return null;
    const lp = livePhoto() ?? photo;
    for (let i = lp.images.length - 1; i >= 0; i--) {
      const img = lp.images[i];
      const d = imgDisplaySize(img);
      if (mp.x >= img.x && mp.x <= img.x + d.w && mp.y >= img.y && mp.y <= img.y + d.h) return img;
    }
    return null;
  };

  const scaleHandleHit = (mp: Pt): boolean => {
    if (!photo || !selectedImgId) return false;
    const lp = livePhoto() ?? photo;
    const img = lp.images.find((i) => i.id === selectedImgId);
    if (!img) return false;
    const d = imgDisplaySize(img);
    return Math.abs(mp.x - (img.x + d.w)) <= 10 / view.scale && Math.abs(mp.y - (img.y + d.h)) <= 10 / view.scale;
  };

  const hitTest = (
    mp: Pt,
  ): { marker: Marker; part: "plaque" | "shape" | "vertex"; vertexIdx?: number } | null => {
    const canvas = canvasRef.current;
    if (!canvas || !photo) return null;
    const ctx = canvas.getContext("2d")!;
    const ph = livePhoto() ?? photo;
    const markers = ph.markers.filter((m) => !photo.hiddenLayers.includes(m.layerId));
    const selSet = new Set(selection);
    for (let i = markers.length - 1; i >= 0; i--) {
      const m = markers[i];
      if (selSet.has(m.id) && m.shape === "line") {
        for (let j = 0; j < m.linePts.length; j++) {
          if (Math.hypot(mp.x - m.linePts[j].x, mp.y - m.linePts[j].y) <= 9 / view.scale)
            return { marker: m, part: "vertex", vertexIdx: j };
        }
      }
    }
    for (let i = markers.length - 1; i >= 0; i--) {
      const m = markers[i];
      const lay = layoutPlaque(ctx, m, { x: m.px, y: m.py });
      let qx = mp.x;
      let qy = mp.y;
      if (m.plaqueRot) {
        const rad = (-m.plaqueRot * Math.PI) / 180;
        const dx = mp.x - m.px;
        const dy = mp.y - m.py;
        qx = m.px + dx * Math.cos(rad) - dy * Math.sin(rad);
        qy = m.py + dx * Math.sin(rad) + dy * Math.cos(rad);
      }
      if (
        qx >= lay.x - 4 &&
        qx <= lay.x + lay.w + 4 &&
        qy >= lay.y - 4 &&
        qy <= lay.y + lay.h + 4
      )
        return { marker: m, part: "plaque" };
    }
    for (let i = markers.length - 1; i >= 0; i--) {
      const m = markers[i];
      switch (m.shape) {
        case "point":
          if (Math.hypot(mp.x - m.x, mp.y - m.y) <= Math.max(m.d / 2, 7) + 4) return { marker: m, part: "shape" };
          break;
        case "circle": {
          const nx = (mp.x - m.x) / (m.w / 2);
          const ny = (mp.y - m.y) / (m.h / 2);
          if (nx * nx + ny * ny <= 1.35) return { marker: m, part: "shape" };
          break;
        }
        case "rect": {
          const rad = (-m.angle * Math.PI) / 180;
          const dx = mp.x - m.x;
          const dy = mp.y - m.y;
          const rx = dx * Math.cos(rad) - dy * Math.sin(rad);
          const ry = dx * Math.sin(rad) + dy * Math.cos(rad);
          if (Math.abs(rx) <= m.w / 2 + 5 && Math.abs(ry) <= m.h / 2 + 5) return { marker: m, part: "shape" };
          break;
        }
        case "line": {
          for (let j = 0; j + 1 < m.linePts.length; j++) {
            if (distToSegment(mp, m.linePts[j], m.linePts[j + 1]) <= m.lineW / 2 + 6)
              return { marker: m, part: "shape" };
          }
          break;
        }
      }
    }
    return null;
  };

  const onMouseDown = (e: React.MouseEvent) => {
    if (inline) commitInline();
    setCtxMenu(null);
    const mp = screenToField(e);
    if (e.button === 1 || (e.button === 0 && (spaceRef.current || e.altKey))) {
      e.preventDefault();
      dragRef.current = { kind: "pan", sx: e.clientX, sy: e.clientY, tx: view.tx, ty: view.ty };
      return;
    }
    if (e.button === 2) {
      const hit = hitTest(mp);
      if (hit) {
        store.getState().setSelection([hit.marker.id]);
        setCtxMenu({
          x: e.clientX,
          y: e.clientY,
          markerId: hit.marker.id,
          pt: mp,
          vertexIdx: hit.part === "vertex" ? hit.vertexIdx : undefined,
        });
      } else if (imgEdit && photo) {
        const img = imgHit(mp);
        if (img) store.getState().setSelectedImg(img.id);
      } else if (photo) {
        store.getState().addMarkerAt(mp.x, mp.y);
      }
      return;
    }
    if (e.button !== 0) return;
    if (imgEdit && scaleHandleHit(mp) && photo) {
      const lp = livePhoto() ?? photo;
      const img = lp.images.find((i) => i.id === selectedImgId)!;
      dragRef.current = {
        kind: "imgscale",
        id: img.id,
        start: mp,
        orig: { ...img },
        dist0: Math.max(1, Math.hypot(mp.x - img.x, mp.y - img.y)),
      };
      return;
    }
    const hit = hitTest(mp);
    if (hit) {
      const m = hit.marker;
      const layer = project.layers.find((l) => l.id === m.layerId);
      store.getState().setSelection([m.id]);
      if (layer?.locked) {
        store.getState().setStatus(tr(store.getState().lang, "stLayerLockedEdit"));
        return;
      }
      if (hit.part === "vertex" && hit.vertexIdx !== undefined) {
        dragRef.current = { kind: "vertex", id: m.id, idx: hit.vertexIdx };
      } else if (hit.part === "plaque") {
        dragRef.current = { kind: "plaque", id: m.id, start: mp, origPx: m.px, origPy: m.py };
      } else {
        dragRef.current = { kind: "anchor", id: m.id, start: mp, orig: { ...m, linePts: m.linePts.slice() } };
      }
      return;
    }
    if (imgEdit) {
      const img = imgHit(mp);
      if (img && photo) {
        store.getState().setSelectedImg(img.id);
        dragRef.current = { kind: "imgmove", id: img.id, start: mp, origX: img.x, origY: img.y };
        return;
      }
    }
    if (photo) {
      store.getState().setSelectedImg(null);
      dragRef.current = { kind: "box", sx: e.clientX, sy: e.clientY, cx: e.clientX, cy: e.clientY };
    }
  };

  const onMouseMove = (e: React.MouseEvent) => {
    const d = dragRef.current;
    if (!d) return;
    if (d.kind === "pan") {
      setView((v) => ({ ...v, tx: d.tx + (e.clientX - d.sx), ty: d.ty + (e.clientY - d.sy) }));
      return;
    }
    if (!photo) return;
    const mp = screenToField(e);
    if (d.kind === "plaque") {
      overrideRef.current = {
        kind: "marker",
        id: d.id,
        patch: { px: d.origPx + (mp.x - d.start.x), py: d.origPy + (mp.y - d.start.y) },
      };
      redraw();
      return;
    }
    if (d.kind === "anchor") {
      const dx = mp.x - d.start.x;
      const dy = mp.y - d.start.y;
      overrideRef.current = {
        kind: "marker",
        id: d.id,
        patch: {
          x: d.orig.x + dx,
          y: d.orig.y + dy,
          linePts: d.orig.linePts.map((p) => ({ x: p.x + dx, y: p.y + dy })),
        },
      };
      redraw();
      return;
    }
    if (d.kind === "vertex") {
      const ph = livePhoto() ?? photo;
      const m = ph.markers.find((z) => z.id === d.id);
      if (m) {
        const pts = m.linePts.map((q) => ({ ...q }));
        pts[d.idx] = mp;
        overrideRef.current = { kind: "marker", id: d.id, patch: { linePts: pts } };
        redraw();
      }
      return;
    }
    if (d.kind === "imgmove") {
      overrideRef.current = {
        kind: "image",
        id: d.id,
        patch: { x: d.origX + (mp.x - d.start.x), y: d.origY + (mp.y - d.start.y) },
      };
      redraw();
      return;
    }
    if (d.kind === "imgscale") {
      const dist = Math.hypot(mp.x - d.orig.x, mp.y - d.orig.y);
      const k = Math.max(0.03, Math.min(20, (dist / d.dist0) * d.orig.scale));
      overrideRef.current = { kind: "image", id: d.id, patch: { scale: k } };
      redraw();
      return;
    }
    if (d.kind === "box") {
      d.cx = e.clientX;
      d.cy = e.clientY;
      const rect = canvasRef.current!.getBoundingClientRect();
      setBox([
        { x: d.sx - rect.left, y: d.sy - rect.top },
        { x: d.cx - rect.left, y: d.cy - rect.top },
      ]);
    }
  };

  const onMouseUp = () => {
    const d = dragRef.current;
    dragRef.current = null;
    const ov = overrideRef.current;
    overrideRef.current = null;
    if (ov) {
      if (ov.kind === "marker") {
        store.getState().updateMarkers([ov.id], ov.patch as Partial<Marker>);
      } else if (photo) {
        store.getState().updateImage(photo.id, ov.id, ov.patch as Partial<FieldImage>);
      }
    }
    if (d?.kind === "box" && box && box.length === 2 && photo) {
      const rect = canvasRef.current!.getBoundingClientRect();
      const v = viewRef.current;
      const x0 = (Math.min(box[0].x, box[1].x) + rect.left - v.tx) / v.scale;
      const x1 = (Math.max(box[0].x, box[1].x) + rect.left - v.tx) / v.scale;
      const y0 = (Math.min(box[0].y, box[1].y) + rect.top - v.ty) / v.scale;
      const y1 = (Math.max(box[0].y, box[1].y) + rect.top - v.ty) / v.scale;
      const ph = livePhoto() ?? photo;
      const ids = ph.markers
        .filter((m) => {
          if (m.x >= x0 && m.x <= x1 && m.y >= y0 && m.y <= y1) return true;
          return m.px >= x0 && m.px <= x1 && m.py >= y0 && m.py <= y1;
        })
        .map((m) => m.id);
      store.getState().setSelection(ids);
    } else if (d?.kind === "box") {
      store.getState().setSelection([]);
    }
    setBox(null);
  };

  const onWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    const rect = canvasRef.current!.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    setView((v) => {
      const factor = e.deltaY < 0 ? 1.12 : 1 / 1.12;
      const scale = Math.min(20, Math.max(0.04, v.scale * factor));
      const k = scale / v.scale;
      return { scale, tx: mx - (mx - v.tx) * k, ty: my - (my - v.ty) * k };
    });
  };

  const onDoubleClick = (e: React.MouseEvent) => {
    if (!photo) return;
    const mp = screenToField(e);
    const hit = hitTest(mp);
    if (hit && hit.part === "plaque") {
      if (hit.marker.measure === "scope" && hit.marker.scopeImg) {
        store.getState().openScopeViewer(hit.marker.id);
        return;
      }
      if (hit.marker.plaqueRot) {
        store.getState().setStatus(tr(store.getState().lang, "stRotatedPlaque"));
        return;
      }
      const canvas = canvasRef.current!;
      const ctx = canvas.getContext("2d")!;
      const lay = layoutPlaque(ctx, hit.marker, { x: hit.marker.px, y: hit.marker.py });
      const sx = view.tx + lay.x * view.scale;
      const sy = view.ty + lay.y * view.scale;
      setInline({
        id: hit.marker.id,
        label: hit.marker.label,
        x: sx,
        y: sy,
        w: lay.w * view.scale,
        h: lay.h * view.scale,
      });
    }
  };

  const commitInline = () => {
    if (!inline) return;
    const label = inline.label;
    const m = photo?.markers.find((z) => z.id === inline.id);
    if (m && label !== m.label) {
      store.getState().updateMarkers([inline.id], { label }, tr(store.getState().lang, "stLabelChanged"));
    }
    setInline(null);
  };

  useEffect(() => {
    const kd = (e: KeyboardEvent) => {
      if (e.code === "Space") spaceRef.current = true;
      if (e.key === "Escape") {
        setCtxMenu(null);
        if (inline) setInline(null);
        store.getState().setSelection([]);
        store.getState().setSelectedImg(null);
        if (store.getState().imageEditMode) store.getState().setImageEditMode(false);
      }
    };
    const ku = (e: KeyboardEvent) => {
      if (e.code === "Space") spaceRef.current = false;
    };
    window.addEventListener("keydown", kd);
    window.addEventListener("keyup", ku);
    return () => {
      window.removeEventListener("keydown", kd);
      window.removeEventListener("keyup", ku);
    };
  }, [inline]);

  const markerOfCtx = ctxMenu ? photo?.markers.find((m) => m.id === ctxMenu.markerId) : null;

  return (
    <div
      ref={wrapRef}
      className="canvas-wrap"
      onContextMenu={(e) => e.preventDefault()}
      style={{ position: "relative", flex: 1, overflow: "hidden" }}
    >
      <canvas
        ref={canvasRef}
        style={{ width: "100%", height: "100%", display: "block" }}
        onMouseDown={onMouseDown}
        onMouseMove={onMouseMove}
        onMouseUp={onMouseUp}
        onMouseLeave={onMouseUp}
        onWheel={onWheel}
        onDoubleClick={onDoubleClick}
      />
      <div className="canvas-zoom">{Math.round(view.scale * 100)}%</div>
      {inline && (
        <input
          autoFocus
          className="inline-edit"
          style={{
            left: inline.x,
            top: inline.y,
            width: Math.max(90, inline.w),
            height: Math.max(26, inline.h),
            fontSize: 13,
          }}
          value={inline.label}
          onChange={(e) => setInline({ ...inline, label: e.target.value })}
          onBlur={commitInline}
          onKeyDown={(e) => {
            if (e.key === "Enter") commitInline();
            if (e.key === "Escape") setInline(null);
            e.stopPropagation();
          }}
        />
      )}
      {ctxMenu && markerOfCtx && (
        <div
          className="ctx-menu"
          style={{
            left: Math.min(ctxMenu.x - (wrapRef.current?.getBoundingClientRect().left ?? 0), (wrapRef.current?.clientWidth ?? 400) - 210),
            top: Math.min(ctxMenu.y - (wrapRef.current?.getBoundingClientRect().top ?? 0), (wrapRef.current?.clientHeight ?? 400) - 230),
          }}
        >
          {markerOfCtx.shape === "line" && ctxMenu.vertexIdx === undefined && ctxMenu.pt && (
            <button
              onClick={() => {
                const pts = markerOfCtx.linePts.map((p) => ({ ...p }));
                let best = 0;
                let bestD = Infinity;
                for (let j = 0; j + 1 < pts.length; j++) {
                  const dm = distToSegment(ctxMenu.pt!, pts[j], pts[j + 1]);
                  if (dm < bestD) {
                    bestD = dm;
                    best = j;
                  }
                }
                pts.splice(best + 1, 0, ctxMenu.pt!);
                store.getState().updateMarkers([markerOfCtx.id], { linePts: pts }, tr(store.getState().lang, "stVertexAdded"));
                setCtxMenu(null);
              }}
            >
              Добавить вершину
            </button>
          )}
          {markerOfCtx.shape === "line" &&
            ctxMenu.vertexIdx !== undefined &&
            markerOfCtx.linePts.length > 2 && (
              <button
                onClick={() => {
                  const pts = markerOfCtx.linePts.filter((_, i) => i !== ctxMenu.vertexIdx);
                  store.getState().updateMarkers([markerOfCtx.id], { linePts: pts }, tr(store.getState().lang, "stVertexDeleted"));
                  setCtxMenu(null);
                }}
              >
                Удалить вершину
              </button>
            )}
          <button
            onClick={() => {
              store.getState().setStatus(tr(store.getState().lang, "stMarkerSelected"));
              setCtxMenu(null);
            }}
          >
            {tr(store.getState().lang, "editMenu")}
          </button>
          {markerOfCtx.measure === "scope" && (
            <button
              onClick={() => {
                if (markerOfCtx.scopeImg) store.getState().openScopeViewer(markerOfCtx.id);
                else store.getState().setStatus(tr(store.getState().lang, "stAttachScope"));
                setCtxMenu(null);
              }}
            >
            {tr(store.getState().lang, "scopeMenu")}
            </button>
          )}
          <button
            onClick={() => {
              store.getState().updateMarkers([markerOfCtx.id], { plaqueRot: markerOfCtx.plaqueRot ? 0 : 90 }, tr(store.getState().lang, "stPlaqueRotated"));
              setCtxMenu(null);
            }}
          >
            {markerOfCtx.plaqueRot ? tr(store.getState().lang, "plaqueMenuH") : tr(store.getState().lang, "plaqueMenuV")}
          </button>
          <button
            onClick={() => {
              store.getState().duplicateMarker(markerOfCtx.id);
              setCtxMenu(null);
            }}
          >
            {tr(store.getState().lang, "duplicate")}
          </button>
          <button
            className="danger"
            onClick={() => {
              store.getState().deleteMarkers([markerOfCtx.id]);
              setCtxMenu(null);
            }}
          >
            {tr(store.getState().lang, "delete")}
          </button>
          <button
            onClick={() => {
              const colors = ["#f2b02c", "#ff5252", "#4aa3ff", "#33c471", "#c86bff", "#e8eaed"];
              const cur = markerOfCtx.color || resolveColor(markerOfCtx);
              const idx = colors.indexOf(cur);
              store.getState().updateMarkers([markerOfCtx.id], {
                color: colors[(idx + 1) % colors.length],
              }, tr(store.getState().lang, "stColorChanged"));
              setCtxMenu(null);
            }}
          >
            {tr(store.getState().lang, "changeColor")}
          </button>
        </div>
      )}
    </div>
  );
}
