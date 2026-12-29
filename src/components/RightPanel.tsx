import { useStore } from "../store";
import { FieldImage, KIND_LIST, Marker, ShapeType } from "../types";
import { resolveColor } from "../lib/render";
import { readImageAsDataUrl } from "../lib/tauri";
import { kindLabel, kindShortLabel, tr, useT } from "../i18n";

const SHAPES: [ShapeType, string][] = [
  ["point", "shapePoint"],
  ["circle", "shapeCircle"],
  ["rect", "shapeRect"],
];

function ShapeFields({
  m,
  onPatch,
  t,
}: {
  m: Pick<Marker, "shape" | "d" | "w" | "h" | "angle" | "lineW" | "filled" | "rounded">;
  onPatch: (patch: Partial<Marker>) => void;
  t: (k: string) => string;
}) {
  return (
    <>
      <div className="chip-row">
        {SHAPES.map(([sh, key]) => (
          <button key={sh} className={m.shape === sh ? "active" : ""} onClick={() => onPatch({ shape: sh })}>
            {t(key)}
          </button>
        ))}
      </div>
      {m.shape === "point" && (
        <label className="fld">
          <span>
            {t("diameter")}: {m.d}px
          </span>
          <input
            type="range"
            min={4}
            max={40}
            value={m.d}
            onChange={(e) => onPatch({ d: +e.target.value })}
          />
        </label>
      )}
      {(m.shape === "circle" || m.shape === "rect") && (
        <>
          <div className="row">
            <label className="fld">
              <span>{t("width")}</span>
              <input
                type="number"
                min={4}
                value={Math.round(m.w)}
                onChange={(e) => onPatch({ w: Math.max(4, +e.target.value) })}
              />
            </label>
            <label className="fld">
              <span>{t("height")}</span>
              <input
                type="number"
                min={4}
                value={Math.round(m.h)}
                onChange={(e) => onPatch({ h: Math.max(4, +e.target.value) })}
              />
            </label>
          </div>
          {m.shape === "rect" && (
            <div className="row">
              <label className="fld">
                <span>{t("angle")}</span>
                <input
                  type="number"
                  value={Math.round(m.angle)}
                  onChange={(e) => onPatch({ angle: +e.target.value })}
                />
              </label>
              <label className="check">
                <input
                  type="checkbox"
                  checked={m.rounded}
                  onChange={(e) => onPatch({ rounded: e.target.checked })}
                />
                <span>{t("rounded")}</span>
              </label>
            </div>
          )}
          <label className="fld">
            <span>
              {t("lineW")}: {m.lineW}px
            </span>
            <input
              type="range"
              min={1}
              max={12}
              value={m.lineW}
              onChange={(e) => onPatch({ lineW: +e.target.value })}
            />
          </label>
          <label className="check">
            <input
              type="checkbox"
              checked={m.filled}
              onChange={(e) => onPatch({ filled: e.target.checked })}
            />
            <span>{t("fill")}</span>
          </label>
        </>
      )}
      {m.shape === "line" && (
        <label className="fld">
          <span>
            {t("lineW")}: {m.lineW}px
          </span>
          <input
            type="range"
            min={1}
            max={12}
            value={m.lineW}
            onChange={(e) => onPatch({ lineW: +e.target.value })}
          />
        </label>
      )}
    </>
  );
}

export default function RightPanel() {
  const s = useStore();
  const t = useT();
  const lk = s.lang;
  const tt = s.tool;
  const photo = s.project.photos.find((p) => p.id === s.project.activePhotoId);
  const selImg = photo?.images.find((i) => i.id === s.selectedImgId) ?? null;
  const selMarkers = photo?.markers.filter((m) => s.selection.includes(m.id)) ?? [];
  const sel = selMarkers[0];

  const toolPatch = (patch: Partial<Marker>) =>
    s.setTool(patch as Record<string, unknown> as Parameters<typeof s.setTool>[0]);

  return (
    <div className="rightpanel">
      <div className="rp-block">
        <div className="rp-title">{t("newMarker")}</div>
        <div className="rp-hint">{t("newMarkerHint")}</div>
        <div className="chip-row">
          {KIND_LIST.map((k, i) => (
            <button
              key={k.id}
              title={`${kindLabel(lk, k.id)} (${t("keyHint")} ${i + 1})`}
              className={tt.measureKind === k.id ? "active kind" : "kind"}
              style={
                tt.measureKind === k.id
                  ? { borderColor: k.color, background: `${k.color}26` }
                  : { borderColor: k.color }
              }
              onClick={() => s.setTool({ measureKind: k.id })}
            >
              <span className="kind-swatch" style={{ background: k.color }} />
              {kindShortLabel(lk, k.id)}
              <span className="chip-key">{i + 1}</span>
            </button>
          ))}
        </div>
        <label className="fld">
          <span>{t("label")}</span>
          <input
            value={tt.label}
            placeholder={tt.measureKind === "scope" ? "OSC1" : kindLabel(lk, tt.measureKind)}
            onChange={(e) => s.setTool({ label: e.target.value })}
          />
        </label>
        <div className="row">
          <label className="fld">
            <span>{t("value")}</span>
            <input
              value={tt.value}
              placeholder="0.00"
              onChange={(e) => s.setTool({ value: e.target.value })}
            />
          </label>
          <label className="fld">
            <span>{t("unit")}</span>
            <select value={tt.unit} onChange={(e) => s.setTool({ unit: e.target.value })}>
              {KIND_LIST.find((k) => k.id === tt.measureKind)!.units.map((u) => (
                <option key={u} value={u}>
                  {u || "—"}
                </option>
              ))}
            </select>
          </label>
        </div>
        {tt.measureKind === "scope" && <div className="rp-hint">{t("scopeHint")}</div>}
        <label className="fld">
          <span>
            {t("fontSize")}: {tt.fontSize}px
          </span>
          <input
            type="range"
            min={10}
            max={28}
            value={tt.fontSize}
            onChange={(e) => s.setTool({ fontSize: +e.target.value })}
          />
        </label>
        <div className="rp-sub">{t("shapeTitle")}</div>
        <ShapeFields m={tt} onPatch={toolPatch} t={t} />
        <label className="fld">
          <span>{t("layerForNew")}</span>
          <select
            value={tt.layerId ?? s.project.layers[0]?.id ?? ""}
            onChange={(e) => s.setTool({ layerId: e.target.value })}
          >
            {s.project.layers.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name}
              </option>
            ))}
          </select>
        </label>
      </div>

      {photo && s.imageEditMode && (
        <div className="rp-block">
          <div className="rp-title">{t("imgEditorTitle")}</div>
          {!selImg ? (
            <div className="rp-hint">{t("imgEditorHintEmpty")}</div>
          ) : (
            <>
              <div className="rp-hint">{t("imgEditorHintSel")}</div>
              <div className="row">
                <label className="fld">
                  <span>X</span>
                  <input
                    type="number"
                    value={Math.round(selImg.x)}
                    onChange={(e) => s.updateImage(photo.id, selImg.id, { x: +e.target.value })}
                  />
                </label>
                <label className="fld">
                  <span>Y</span>
                  <input
                    type="number"
                    value={Math.round(selImg.y)}
                    onChange={(e) => s.updateImage(photo.id, selImg.id, { y: +e.target.value })}
                  />
                </label>
              </div>
              <label className="fld">
                <span>
                  {t("scale")}: {Math.round(selImg.scale * 100)}%
                </span>
                <input
                  type="range"
                  min={3}
                  max={400}
                  value={Math.round(selImg.scale * 100)}
                  onChange={(e) => s.updateImage(photo.id, selImg.id, { scale: +e.target.value / 100 })}
                />
              </label>
              <div className="row">
                <button
                  title={t("rot90ccw")}
                  onClick={() =>
                    s.updateImage(photo.id, selImg.id, {
                      rotation: (((selImg.rotation + 270) % 360) as FieldImage["rotation"]),
                    })
                  }
                >
                  ⟲ 90°
                </button>
                <button
                  title={t("rot90cw")}
                  onClick={() =>
                    s.updateImage(photo.id, selImg.id, {
                      rotation: (((selImg.rotation + 90) % 360) as FieldImage["rotation"]),
                    })
                  }
                >
                  ⟳ 90°
                </button>
              </div>
              <div className="row">
                <button
                  title="⇄"
                  onClick={() => s.updateImage(photo.id, selImg.id, { flipH: !selImg.flipH })}
                >
                  {t("mirror")}
                </button>
                <button
                  title="⇅"
                  onClick={() => s.updateImage(photo.id, selImg.id, { flipV: !selImg.flipV })}
                >
                  {t("flipV")}
                </button>
              </div>
              <div className="row">
                <button onClick={() => s.fitImageToField(selImg.id)}>{t("fitToField")}</button>
                <button className="danger" onClick={() => s.deleteImage(photo.id, selImg.id)}>
                  {t("delete")}
                </button>
              </div>
            </>
          )}
          <div className="row">
            <button onClick={() => s.addImageToField()}>{t("addMoreImg")}</button>
          </div>
          <div className="row">
            <button onClick={() => s.setImageEditMode(false)}>{t("exitMode")}</button>
          </div>
        </div>
      )}

      {sel && selMarkers.length === 1 && (
        <div className="rp-block">
          <div className="rp-title">{t("markerSel")}</div>
          <label className="fld">
            <span>{t("labelShort")}</span>
            <input value={sel.label} onChange={(e) => s.updateMarkers([sel.id], { label: e.target.value })} />
          </label>
          {sel.type === "measure" && (
            <div className="row">
              <label className="fld">
                <span>{t("valueShort")}</span>
                <input value={sel.value} onChange={(e) => s.updateMarkers([sel.id], { value: e.target.value })} />
              </label>
              <label className="fld">
                <span>{t("unit")}</span>
                <select value={sel.unit} onChange={(e) => s.updateMarkers([sel.id], { unit: e.target.value })}>
                  {(sel.measure ? KIND_LIST.find((k) => k.id === sel.measure)!.units : [""]).map((u) => (
                    <option key={u} value={u}>
                      {u || "—"}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          )}
          {sel.measure === "scope" && (
            <>
              <div className="rp-sub">{t("scopeSection")}</div>
              {sel.scopeImg ? (
                <div className="scope-preview" onClick={() => s.openScopeViewer(sel.id)}>
                  <img src={sel.scopeImg} alt="scope" />
                  <span className="scope-hint">{t("openInWindow")}</span>
                </div>
              ) : (
                <div className="rp-hint">{t("noScope")}</div>
              )}
              <div className="row">
                <button
                  onClick={async () => {
                    const res = await readImageAsDataUrl();
                    if (res) s.updateMarkers([sel.id], { scopeImg: res[0] }, S("stMarkerAdded"));
                  }}
                >
                  {sel.scopeImg ? t("replace") : t("attach")}
                </button>
                {sel.scopeImg && (
                  <button
                    className="danger"
                    onClick={() => s.updateMarkers([sel.id], { scopeImg: null }, S("stDeleted"))}
                  >
                    {t("remove")}
                  </button>
                )}
              </div>
            </>
          )}
          <div className="row">
            <button
              title={t("plaqueRotate")}
              onClick={() =>
                s.updateMarkers([sel.id], { plaqueRot: sel.plaqueRot ? 0 : 90 }, S("stPlaqueRotated"))
              }
            >
              {sel.plaqueRot ? t("plaqueHoriz") : t("plaqueVert")}
            </button>
          </div>
          <label className="fld">
            <span>{t("noteTitle")}</span>
            <textarea
              rows={3}
              value={sel.note}
              placeholder={t("notePh")}
              onChange={(e) => s.updateMarkers([sel.id], { note: e.target.value })}
            />
          </label>
          <label className="fld">
            <span>
              {t("fontSize")}: {sel.fontSize}px
            </span>
            <input
              type="range"
              min={10}
              max={28}
              value={sel.fontSize}
              onChange={(e) => s.updateMarkers([sel.id], { fontSize: +e.target.value })}
            />
          </label>
          <div className="rp-sub">{t("shapeTitle")}</div>
          <ShapeFields m={sel} onPatch={(patch) => s.updateMarkers([sel.id], patch)} t={t} />
          <div className="rp-sub">{t("colorTitle")}</div>
          <div className="chip-row">
            <button onClick={() => s.updateMarkers([sel.id], { color: null })}>{t("colorByType")}</button>
            {["#f2b02c", "#ff5252", "#4aa3ff", "#33c471", "#c86bff", "#e8eaed"].map((c) => (
              <button
                key={c}
                className="color-chip"
                style={{ background: c, borderColor: sel.color === c ? "#fff" : c }}
                onClick={() => s.updateMarkers([sel.id], { color: c })}
              />
            ))}
          </div>
          <label className="fld">
            <span>{t("layerForNew")}</span>
            <select
              value={sel.layerId}
              onChange={(e) => s.updateMarkers([sel.id], { layerId: e.target.value })}
            >
              {s.project.layers.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                </option>
              ))}
            </select>
          </label>
          <div className="row">
            <button onClick={() => s.duplicateMarker(sel.id)}>{t("duplicate")}</button>
            <button className="danger" onClick={() => s.deleteMarkers([sel.id])}>
              {t("delete")}
            </button>
          </div>
        </div>
      )}

      {selMarkers.length > 1 && (
        <div className="rp-block">
          <div className="rp-title">
            {t("selectedCount")}: {selMarkers.length}
          </div>
          <label className="fld">
            <span>
              {t("sizeForAll")}: {sel.fontSize}px
            </span>
            <input
              type="range"
              min={10}
              max={28}
              value={sel.fontSize}
              onChange={(e) => s.updateMarkers(selMarkers.map((m) => m.id), { fontSize: +e.target.value })}
            />
          </label>
          <div className="row">
            <button onClick={() => s.updateMarkers(selMarkers.map((m) => m.id), { lineW: sel.lineW })}>
              {t("thickForAll")} {sel.lineW}px
            </button>
            <button className="danger" onClick={() => s.deleteMarkers(selMarkers.map((m) => m.id))}>
              {t("deleteAll")}
            </button>
          </div>
        </div>
      )}

      {photo && photo.markers.length > 0 && (
        <div className="rp-block">
          <div className="rp-title">{t("markersList")}</div>
          <div className="marker-list">
            {photo.markers.map((m) => (
              <div
                key={m.id}
                className={`marker-row ${s.selection.includes(m.id) ? "active" : ""}`}
                onClick={() => s.setSelection([m.id])}
              >
                <span className="kind-swatch" style={{ background: resolveColor(m) }} />
                <span className="marker-label">
                  {m.type === "component"
                    ? m.label
                    : m.label || kindLabel(lk, m.measure ?? "note")}
                  {m.value ? ` · ${m.value}${m.unit ? " " + m.unit : ""}` : ""}
                </span>
                <button
                  className="mini danger"
                  title={t("delete")}
                  onClick={(e) => {
                    e.stopPropagation();
                    s.deleteMarkers([m.id]);
                  }}
                >
                  ✕
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function S(k: string): string {
  return tr(useStore.getState().lang, k);
}
