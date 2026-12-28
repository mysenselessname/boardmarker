import { useState } from "react";
import { useStore } from "../store";
import { FIELD_FORMATS, PX_PER_CM } from "../types";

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
  const p = s.project;
  const [newLayer, setNewLayer] = useState("");
  const [newGroup, setNewGroup] = useState("");
  const [renaming, setRenaming] = useState<string | null>(null);
  const [renameVal, setRenameVal] = useState("");
  const [layerRenaming, setLayerRenaming] = useState<string | null>(null);
  const [layerRenameVal, setLayerRenameVal] = useState("");

  const active = p.photos.find((x) => x.id === p.activePhotoId);

  const fieldWcm = Math.round((p.fieldW / PX_PER_CM) * 10) / 10;
  const fieldHcm = Math.round((p.fieldH / PX_PER_CM) * 10) / 10;
  const matchedFormat = FIELD_FORMATS.find(
    (f) =>
      Math.abs(f.w - fieldWcm) < 0.05 &&
      Math.abs(f.h - fieldHcm) < 0.05,
  );
  const fieldFormatId = matchedFormat?.id ?? "custom";

  return (
    <div className="leftpanel">
      <Section title="Проект">
        {s.crashSave && (
          <div className="crash-banner">
            Найдено аварийное автосохранение
            <div className="row">
              <button onClick={() => s.restoreCrash()}>Восстановить</button>
              <button className="ghost" onClick={() => s.discardCrash()}>
                Удалить
              </button>
            </div>
          </div>
        )}
        <label className="fld">
          <span>Название проекта</span>
          <input
            value={p.name}
            onChange={(e) => s.setProjectField({ name: e.target.value })}
          />
        </label>
        <label className="fld">
          <span>Общая заметка</span>
          <textarea
            rows={3}
            value={p.note}
            placeholder="Общая заметка проекта"
            onChange={(e) => s.setProjectField({ note: e.target.value })}
          />
        </label>
        <div className="rp-sub">Рабочее поле документа</div>
        <div className="rp-hint">
          Единый размер для всех фото и слоёв. Экспорт PNG и PDF точно этого размера.
        </div>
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
          <option value="custom">Свои размеры…</option>
        </select>
        <div className="row">
          <label className="fld">
            <span>Ширина, см</span>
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
            <span>Высота, см</span>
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
          {Math.round(p.fieldW)}×{Math.round(p.fieldH)} px · 150 dpi
        </div>
      </Section>

      <Section title="Фото" badge={p.photos.length ? String(p.photos.length) : undefined}>
        <button className="wide" onClick={() => s.addPhotoViaDialog()}>
          + Добавить фото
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
                title="Переименовать"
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
                title="Удалить фото"
                onClick={(e) => {
                  e.stopPropagation();
                  s.removePhoto(ph.id);
                }}
              >
                ✕
              </button>
            </div>
          ))}
          {!p.photos.length && (
            <div className="empty-hint">Перетащите изображение на холст или нажмите «Добавить фото». У каждой платы две стороны: A и B.</div>
          )}
        </div>
        {active && (
          <div className="row photo-ops">
            <select
              value={active.side}
              title="Сторона платы"
              onChange={(e) => s.updatePhoto(active.id, { side: e.target.value })}
            >
              {["A", "B", "C", "D", "E", "F"].map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
            <span className="field-info" title="Размер рабочего поля">
              {Math.round(active.fieldW)}×{Math.round(active.fieldH)} px
            </span>
          </div>
        )}
      </Section>

      <Section title="Слои" badge={String(p.layers.length)}>
        <div className="rp-hint">
          Клик по названию — слой для новых пометок. ✎ — переименовать. 👁 — скрыть на этом фото.
        </div>
        <div className="layer-list">
          {p.layers.map((l) => {
            const hidden = active?.hiddenLayers.includes(l.id);
            return (
              <div key={l.id} className="layer-item">
                <button
                  className="mini"
                  title={hidden ? "Показать слой на этом фото" : "Скрыть слой на этом фото"}
                  onClick={() => s.togglePhotoLayer(l.id)}
                >
                  {hidden ? "🌑" : "👁"}
                </button>
                <button
                  className="mini"
                  title={l.locked ? "Разблокировать" : "Заблокировать редактирование"}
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
                    title="Слой для новых пометок — клик выбирает"
                    onClick={() => s.setTool({ layerId: l.id })}
                  >
                    {l.name}
                  </span>
                )}
                <button
                  className="mini"
                  title="Переименовать слой"
                  onClick={() => {
                    setLayerRenaming(l.id);
                    setLayerRenameVal(l.name);
                  }}
                >
                  ✎
                </button>
                <button className="mini danger" title="Удалить слой" onClick={() => s.deleteLayer(l.id)}>
                  ✕
                </button>
              </div>
            );
          })}
        </div>
        <div className="row">
          <input
            placeholder="Название нового слоя"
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
            title="Создать слой"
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

      <Section title="Группы" badge={p.groups.length ? String(p.groups.length) : undefined}>
        <div className="group-list">
          {p.groups.map((g) => (
            <div key={g.id} className="group-item">
              <span className="group-color" style={{ background: g.color || "#5b6470" }} />
              <span className="group-name">{g.name}</span>
              <span className="photo-count">
                {(active?.markers.filter((m) => m.groups.includes(g.id)).length) ?? 0}
              </span>
              {s.selection.length > 0 && (
                <button
                  className="mini"
                  title="Добавить/убрать выбранные пометки"
                  onClick={() => s.toggleMarkerGroup(s.selection, g.id)}
                >
                  {s.selection.every((id) =>
                    active?.markers.find((m) => m.id === id)?.groups.includes(g.id),
                  )
                    ? "−"
                    : "+"}
                </button>
              )}
              <button
                className="mini"
                title="Цвет группы"
                onClick={() => {
                  const colors = ["#f2b02c", "#ff5252", "#4aa3ff", "#33c471", "#c86bff"];
                  const i = g.color ? colors.indexOf(g.color) : -1;
                  s.updateGroup(g.id, { color: colors[(i + 1) % colors.length] });
                }}
              >
                ◐
              </button>
              <button className="mini danger" title="Удалить группу" onClick={() => s.deleteGroup(g.id)}>
                ✕
              </button>
            </div>
          ))}
          {!p.groups.length && <div className="empty-hint">Группируйте пометки по узлу или задаче. Одна пометка может входить в несколько групп.</div>}
        </div>
        <div className="row">
          <input
            placeholder="Название группы"
            value={newGroup}
            onChange={(e) => setNewGroup(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && newGroup.trim()) {
                s.addGroup(newGroup.trim());
                setNewGroup("");
              }
            }}
          />
          <button
            onClick={() => {
              if (newGroup.trim()) {
                s.addGroup(newGroup.trim());
                setNewGroup("");
              }
            }}
          >
            +
          </button>
        </div>
      </Section>

      <Section title="Материалы" badge={p.materials.length ? String(p.materials.length) : undefined}>
        <button className="wide" onClick={() => s.addMaterial()}>
          + Добавить датащит / документ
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
                title="Открыть (двойной клик)"
                onClick={(e) => {
                  e.stopPropagation();
                  s.openMaterialDoc(m.id);
                }}
              >
                ↗
              </button>
              <button
                className="mini danger"
                title="Удалить"
                onClick={(e) => {
                  e.stopPropagation();
                  s.removeMaterial(m.id);
                }}
              >
                ✕
              </button>
            </div>
          ))}
          {!p.materials.length && (
            <div className="empty-hint">
              Датащиты микросхем платы хранятся внутри проекта и открываются системным
              просмотрщиком. Двойной клик — открыть.
            </div>
          )}
        </div>
      </Section>

      <Section title="Заметки" defaultOpen={false}>
        {active ? (
          <label className="fld">
            <span>Заметка изображения «{active.title}»</span>
            <textarea
              rows={4}
              value={active.note}
              placeholder="Заметка текущего изображения"
              onChange={(e) => s.updatePhoto(active.id, { note: e.target.value })}
            />
          </label>
        ) : (
          <div className="empty-hint">Добавьте фото.</div>
        )}
      </Section>
    </div>
  );
}
