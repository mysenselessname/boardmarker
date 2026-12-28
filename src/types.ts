export interface Pt {
  x: number;
  y: number;
}

export type MarkerKindId =
  | "resistance"
  | "voltage"
  | "current"
  | "capacitance"
  | "gnd"
  | "signal"
  | "short"
  | "scope"
  | "note";

export interface KindDef {
  id: MarkerKindId;
  label: string;
  short: string;
  unit: string;
  units: string[];
  color: string;
}

export const KINDS: Record<MarkerKindId, KindDef> = {
  resistance: {
    id: "resistance",
    label: "Сопротивление",
    short: "R",
    unit: "Ω",
    units: ["", "mΩ", "Ω", "kΩ", "MΩ"],
    color: "#f2b02c",
  },
  voltage: {
    id: "voltage",
    label: "Напряжение",
    short: "V",
    unit: "V",
    units: ["", "mV", "V"],
    color: "#ff5252",
  },
  current: {
    id: "current",
    label: "Ток",
    short: "I",
    unit: "mA",
    units: ["", "µA", "mA", "A"],
    color: "#c86bff",
  },
  capacitance: {
    id: "capacitance",
    label: "Ёмкость",
    short: "C",
    unit: "µF",
    units: ["", "pF", "nF", "µF", "mF", "F"],
    color: "#33c471",
  },
  gnd: { id: "gnd", label: "GND", short: "GND", unit: "", units: [""], color: "#8a93a0" },
  signal: {
    id: "signal",
    label: "Частота",
    short: "f",
    unit: "Hz",
    units: ["", "Hz", "kHz", "MHz"],
    color: "#4aa3ff",
  },
  short: { id: "short", label: "КЗ", short: "КЗ", unit: "", units: [""], color: "#ff3b30" },
  scope: {
    id: "scope",
    label: "Осциллограмма",
    short: "OSC",
    unit: "V",
    units: ["", "mV", "V"],
    color: "#2dd4a7",
  },
  note: { id: "note", label: "Заметка", short: "Прим", unit: "", units: [""], color: "#d0d4dc" },
};

export const KIND_LIST: KindDef[] = Object.values(KINDS);

export const PX_PER_CM = 150 / 2.54;

export const FIELD_FORMATS: { id: string; label: string; w: number; h: number }[] = [
  { id: "a4p", label: "A4 · 21×29,7 см", w: 21, h: 29.7 },
  { id: "a4l", label: "A4 альбом · 29,7×21 см", w: 29.7, h: 21 },
  { id: "a3p", label: "A3 · 29,7×42 см", w: 29.7, h: 42 },
  { id: "a3l", label: "A3 альбом · 42×29,7 см", w: 42, h: 29.7 },
  { id: "a5p", label: "A5 · 14,8×21 см", w: 14.8, h: 21 },
  { id: "a5l", label: "A5 альбом · 21×14,8 см", w: 21, h: 14.8 },
];

export type ShapeType = "point" | "circle" | "rect" | "line";
export type MarkerType = "measure" | "component" | "note";

export interface Marker {
  id: string;
  layerId: string;
  type: MarkerType;
  measure: MarkerKindId | null;
  label: string;
  value: string;
  unit: string;
  note: string;
  color: string | null;
  fontSize: number;
  x: number;
  y: number;
  px: number;
  py: number;
  plaqueRot: number;
  shape: ShapeType;
  d: number;
  w: number;
  h: number;
  angle: number;
  lineW: number;
  filled: boolean;
  rounded: boolean;
  linePts: Pt[];
  groups: string[];
  scopeImg: string | null;
}

export interface Layer {
  id: string;
  name: string;
  locked: boolean;
}

export interface MGroup {
  id: string;
  name: string;
  color: string | null;
}

export interface FieldImage {
  id: string;
  src: string;
  w: number;
  h: number;
  x: number;
  y: number;
  scale: number;
  rotation: 0 | 90 | 180 | 270;
  flipH: boolean;
  flipV: boolean;
}

export interface Photo {
  id: string;
  title: string;
  side: string;
  fieldW: number;
  fieldH: number;
  images: FieldImage[];
  markers: Marker[];
  note: string;
  hiddenLayers: string[];
}

export interface Material {
  id: string;
  name: string;
  mime: string;
  data: string;
  size: number;
}

export interface BMProject {
  name: string;
  photos: Photo[];
  activePhotoId: string | null;
  layers: Layer[];
  groups: MGroup[];
  materials: Material[];
  note: string;
  bg: "white" | "transparent" | "black";
  fieldW: number;
  fieldH: number;
  appVersion: string;
}

export interface ToolState {
  measureKind: MarkerKindId;
  shape: ShapeType;
  label: string;
  value: string;
  unit: string;
  fontSize: number;
  layerId: string | null;
  d: number;
  w: number;
  h: number;
  angle: number;
  lineW: number;
  filled: boolean;
  rounded: boolean;
}

export function uid(): string {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
}

export function defaultProject(): BMProject {
  const layerId = uid();
  return {
    name: "Новый проект",
    photos: [],
    activePhotoId: null,
    layers: [{ id: layerId, name: "Основной", locked: false }],
    groups: [],
    materials: [],
    note: "",
    bg: "white",
    fieldW: Math.round(PX_PER_CM * 21),
    fieldH: Math.round(PX_PER_CM * 29.7),
    appVersion: "1.0.0",
  };
}

export function imgDisplaySize(img: FieldImage): { w: number; h: number } {
  const swap = img.rotation === 90 || img.rotation === 270;
  return {
    w: (swap ? img.h : img.w) * img.scale,
    h: (swap ? img.w : img.h) * img.scale,
  };
}

export function makePhotoFromImage(
  src: string,
  w: number,
  h: number,
  name: string,
  side: string,
  fieldW: number,
  fieldH: number,
): Photo {
  const img: FieldImage = {
    id: uid(),
    src,
    w,
    h,
    x: 0,
    y: 0,
    scale: 1,
    rotation: 0,
    flipH: false,
    flipV: false,
  };
  const k = Math.min((fieldW * 0.94) / w, (fieldH * 0.94) / h, 1);
  img.scale = k;
  const d = imgDisplaySize(img);
  img.x = Math.round((fieldW - d.w) / 2);
  img.y = Math.round((fieldH - d.h) / 2);
  return {
    id: uid(),
    title: name || "Фото",
    side,
    fieldW,
    fieldH,
    images: [img],
    markers: [],
    note: "",
    hiddenLayers: [],
  };
}

export function makeMarker(tool: ToolState, x: number, y: number): Marker {
  const kind = tool.measureKind;
  const unit = tool.unit || KINDS[kind].unit;
  return {
    id: uid(),
    layerId: tool.layerId || "",
    type: "measure",
    measure: kind,
    label: tool.label,
    value: tool.value,
    unit,
    note: "",
    color: null,
    fontSize: tool.fontSize,
    x,
    y,
    px: x + 40,
    py: y - 56,
    plaqueRot: 0,
    shape: tool.shape,
    d: tool.d,
    w: tool.w,
    h: tool.h,
    angle: tool.angle,
    lineW: tool.lineW,
    filled: tool.filled,
    rounded: tool.rounded,
    linePts: [
      { x: x - 24, y: y - 14 },
      { x: x + 24, y: y + 14 },
    ],
    groups: [],
    scopeImg: null,
  };
}
