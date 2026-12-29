import { useState } from "react";
import { useStore } from "../store";
import { FIELD_FORMATS, PX_PER_CM } from "../types";
import { useT } from "../i18n";

function Section({
  title,
  children,
  defaultOpen = true,
  badge,
}: {
  title: string;
  children: React.ReactNode;
  defaultOpen?: boolean;
  badge?: string;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="section">
      <button className="section-head" onClick={() => setOpen(!open)}>
        <span className="section-arrow">{open ? "▾" : "▸"}</span>
        {title}
        {badge && <span className="badge">{badge}</span>}
      </button>
      {open && <div className="section-body">{children}</div>}
    </div>
  );
}

export default function LeftPanel() {
  const s = useStore();
  const t = useT();
  const p = s.project;
  const [newLayer, setNewLayer] = useState("");
  const [renaming, setRenaming] = useState<string | null>(null);
  const [renameVal, setRenameVal] = useState("");
  const [layerRenaming, setLayerRenaming] = useState<string | null>(null);
  const [layerRenameVal, setLayerRenameVal] = useState("");

  const active = p.photos.find((x) => x.id === p.activePhotoId);

  const fieldWcm = Math.round((p.fieldW / PX_PER_CM) * 10) / 10;
  const fieldHcm = Math.round((p.fieldH / PX_PER_CM) * 10) / 10;
  const matchedFormat = FIELD_FORMATS.find(
    (f) => Math.abs(f.w - fieldWcm) < 0.05 && Math.abs(f.h - fieldHcm) < 0.05,
  );
  const fieldFormatId = matchedFormat?.id ?? "custom";

  return (
    <div className="leftpanel">
      <Section title={t("project")}>
        {s.crashSave && (
          <div className="crash-banner">
            {t("crashFound")}
            <div className="row">
              <button onClick={() => s.restoreCrash()}>{t("restore")}</button>
              <button className="ghost" onClick={() => s.discardCrash()}>
                {t("discard")}
              </button>
            </div>
          </div>
        )}
        <label className="fld">
          <span>{t("projectName")}</span>
          <input value={p.name} onChange={(e) => s.setProjectField({ name: e.target.value })} />
        </label>
        <label className="fld">
          <span>{t("projectNote")}</span>
          <textarea
            rows={3}
            value={p.note}
            placeholder={t("projectNotePh")}
            onChange={(e) => s.setProjectField({ note: e.target.value })}
          />
        </label>
        <div className="rp-sub">{t("fieldTitle")}</div>
        <div className="rp-hint">{t("fieldHint")}</div>
        <select
          value={fieldFormatId}
          onChange={(e) => {
            const f = FIELD_FORMATS.find((x) => x.id === e.target.value);
            if (f) s.setFieldSize(f.w * PX_PER_CM, f.h * PX_PER_CM);
          }}
        >
          {FIELD_FORMATS.map((f) => (
            <option key={f.id} value={f.id}>
              {f.label}
            </option>
          ))}
          <option value="custom">{t("fieldCustom")}</option>
        </select>
        <div className="row">
          <label className="fld">
            <span>{t("fieldW")}</span>
            <input
              type="number"
              step="0.1"
              min="1"
              value={fieldWcm}
              onChange={(e) => {
                const v = +e.target.value;
                if (v >= 1) s.setFieldSize(v * PX_PER_CM, p.fieldH);
              }}
            />
          </label>
          <label className="fld">
            <span>{t("fieldH")}</span>
            <input
              type="number"
              step="0.1"
              min="1"
              value={fieldHcm}
              onChange={(e) => {
                const v = +e.target.value;
                if (v >= 1) s.setFieldSize(p.fieldW, v * PX_PER_CM);
              }}
            />
          </label>
        </div>
        <div className="field-info">
          {Math.round(p.fieldW)}×{Math.round(p.fieldH)} {t("fieldDpi")}
        </div>
      </Section>

      <Section title={t("photos")} badge={p.photos.length ? String(p.photos.length) : undefined}>
        <button className="wide" onClick={() => s.addPhotoViaDialog()}>
          {t("addPhoto")}
        </button>
        <div className="photo-list">
          {p.photos.map((ph) => (
            <div
              key={ph.id}
              className={`photo-item ${ph.id === p.activePhotoId ? "active" : ""}`}
              onClick={() => s.setActivePhoto(ph.id)}
            >
              <span className="side-badge">{ph.side}</span>
              {renaming === ph.id ? (
                <input
                  autoFocus
                  value={renameVal}
                  onChange={(e) => setRenameVal(e.target.value)}
                  onClick={(e) => e.stopPropagation()}
                  onBlur={() => {
                    s.updatePhoto(ph.id, { title: renameVal || ph.title });
                    setRenaming(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") (e.target as HTMLInputElement).blur();
                    if (e.key === "Escape") setRenaming(null);
                  }}
                />
              ) : (
                <span className="photo-title" title={ph.title}>
                  {ph.title}
                </span>
              )}
              <span className="photo-count">{ph.markers.length}</span>
              <button
                className="mini"
                title={t("rename")}
                onClick={(e) => {
                  e.stopPropagation();
                  setRenaming(ph.id);
                  setRenameVal(ph.title);
                }}
              >
                ✎
              </button>
              <button
                className="mini danger"
                title={t("deletePhoto")}
                onClick={(e) => {
                  e.stopPropagation();
                  s.removePhoto(ph.id);
                }}
              >
                ✕
              </button>
            </div>
          ))}
          {!p.photos.length && <div className="empty-hint">{t("photosHint")}</div>}
        </div>
        {active && (
          <div className="row photo-ops">
            <select
              value={active.side}
              title={t("side")}
              onChange={(e) => s.updatePhoto(active.id, { side: e.target.value })}
            >
              {["A", "B", "C", "D", "E", "F"].map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
            <span className="field-info" title={t("fieldTitle")}>
              {Math.round(active.fieldW)}×{Math.round(active.fieldH)} px
            </span>
          </div>
        )}
      </Section>

      <Section title={t("layers")} badge={String(p.layers.length)}>
        <div className="rp-hint">{t("layersHint")}</div>
        <div className="layer-list">
          {p.layers.map((l) => {
            const hidden = active?.hiddenLayers.includes(l.id);
            return (
              <div key={l.id} className="layer-item">
                <button
                  className="mini"
                  title={hidden ? t("showLayer") : t("hideLayer")}
                  onClick={() => s.togglePhotoLayer(l.id)}
                >
                  {hidden ? "🌑" : "👁"}
                </button>
                <button
                  className="mini"
                  title={l.locked ? t("unlock") : t("lock")}
                  onClick={() => s.updateLayer(l.id, { locked: !l.locked })}
                >
                  {l.locked ? "🔒" : "🔓"}
                </button>
                {layerRenaming === l.id ? (
                  <input
                    autoFocus
                    className="layer-rename"
                    value={layerRenameVal}
                    onChange={(e) => setLayerRenameVal(e.target.value)}
                    onBlur={() => {
                      s.updateLayer(l.id, { name: layerRenameVal || l.name });
                      setLayerRenaming(null);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") (e.target as HTMLInputElement).blur();
                      if (e.key === "Escape") setLayerRenaming(null);
                    }}
                  />
                ) : (
                  <span
                    className={`layer-name ${l.id === s.tool.layerId ? "tool-layer" : ""}`}
                    title={t("layerForNew")}
                    onClick={() => s.setTool({ layerId: l.id })}
                  >
                    {l.name}
                  </span>
                )}
                <button
                  className="mini"
                  title={t("renameLayer")}
                  onClick={() => {
                    setLayerRenaming(l.id);
                    setLayerRenameVal(l.name);
                  }}
                >
                  ✎
                </button>
                <button className="mini danger" title={t("deleteLayer")} onClick={() => s.deleteLayer(l.id)}>
                  ✕
                </button>
              </div>
            );
          })}
        </div>
        <div className="row">
          <input
            placeholder={t("newLayerPh")}
            value={newLayer}
            onChange={(e) => setNewLayer(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && newLayer.trim()) {
                s.addLayer(newLayer.trim());
                setNewLayer("");
              }
            }}
          />
          <button
            title={t("newLayer")}
            onClick={() => {
              if (newLayer.trim()) {
                s.addLayer(newLayer.trim());
                setNewLayer("");
              }
            }}
          >
            +
          </button>
        </div>
      </Section>

      <Section title={t("materials")} badge={p.materials.length ? String(p.materials.length) : undefined}>
        <button className="wide" onClick={() => s.addMaterial()}>
          {t("addMaterial")}
        </button>
        <div className="photo-list">
          {p.materials.map((m) => (
            <div key={m.id} className="photo-item" onDoubleClick={() => s.openMaterialDoc(m.id)}>
              <span className="side-badge">{m.name.split(".").pop()?.slice(0, 3).toUpperCase()}</span>
              <span className="photo-title" title={m.name}>
                {m.name}
              </span>
              <span className="photo-count">
                {m.size > 1048576
                  ? `${(m.size / 1048576).toFixed(1)} МБ`
                  : `${Math.round(m.size / 1024)} КБ`}
              </span>
              <button
                className="mini"
                title={t("openDoc")}
                onClick={(e) => {
                  e.stopPropagation();
                  s.openMaterialDoc(m.id);
                }}
              >
                ↗
              </button>
              <button
                className="mini danger"
                title={t("removeDoc")}
                onClick={(e) => {
                  e.stopPropagation();
                  s.removeMaterial(m.id);
                }}
              >
                ✕
              </button>
            </div>
          ))}
          {!p.materials.length && <div className="empty-hint">{t("materialsHint")}</div>}
        </div>
      </Section>

      <Section title={t("notes")} defaultOpen={false}>
        {active ? (
          <label className="fld">
            <span>
              {t("photoNote")} «{active.title}»
            </span>
            <textarea
              rows={4}
              value={active.note}
              placeholder={t("photoNotePh")}
              onChange={(e) => s.updatePhoto(active.id, { note: e.target.value })}
            />
          </label>
        ) : (
          <div className="empty-hint">{t("addPhotoHint")}</div>
        )}
      </Section>
    </div>
  );
}
