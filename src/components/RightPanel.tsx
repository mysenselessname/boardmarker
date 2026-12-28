import { useStore } from "../store";
import { FieldImage, KINDS, KIND_LIST, Marker, ShapeType } from "../types";
import { resolveColor } from "../lib/render";
import { readImageAsDataUrl } from "../lib/tauri";

const SHAPES: [ShapeType, string][] = [
  ["point", "Точка"],
  ["circle", "Круг"],
  ["rect", "Квадрат"],
];

function ShapeFields({
  m,
  onPatch,
}: {
  m: Pick<Marker, "shape" | "d" | "w" | "h" | "angle" | "lineW" | "filled" | "rounded">;
  onPatch: (patch: Partial<Marker>) => void;
}) {
  return (
    <>
      <div className="chip-row">
        {SHAPES.map(([sh, label]) => (
          <button
            key={sh}
            className={m.shape === sh ? "active" : ""}
            onClick={() => onPatch({ shape: sh })}
          >
            {label}
          </button>
        ))}
      </div>
      {m.shape === "point" && (
        <label className="fld">
          <span>Диаметр: {m.d}px</span>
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
              <span>Ширина</span>
              <input
                type="number"
                min={4}
                value={Math.round(m.w)}
                onChange={(e) => onPatch({ w: Math.max(4, +e.target.value) })}
              />
            </label>
            <label className="fld">
              <span>Высота</span>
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
                <span>Угол, °</span>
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
                <span>Скруглённые</span>
              </label>
            </div>
          )}
          <label className="fld">
            <span>Толщина линии: {m.lineW}px</span>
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
            <span>Заливка</span>
          </label>
        </>
      )}
      {m.shape === "line" && (
        <label className="fld">
          <span>Толщина линии: {m.lineW}px</span>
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
  const t = s.tool;
  const photo = s.project.photos.find((p) => p.id === s.project.activePhotoId);
  const selImg = photo?.images.find((i) => i.id === s.selectedImgId) ?? null;
  const selMarkers = photo?.markers.filter((m) => s.selection.includes(m.id)) ?? [];
  const sel = selMarkers[0];

  const toolPatch = (patch: Partial<Marker>) =>
    s.setTool(patch as Record<string, unknown> as Parameters<typeof s.setTool>[0]);

  return (
    <div className="rightpanel">
      <div className="rp-block">
        <div className="rp-title">Новая пометка</div>
        <div className="rp-hint">ПКМ по свободному месту на поле ставит пометку выбранного типа</div>
        <div className="chip-row">
          {KIND_LIST.map((k, i) => (
            <button
              key={k.id}
              title={`${k.label} (клавиша ${i + 1})`}
              className={t.measureKind === k.id ? "active kind" : "kind"}
              style={
                t.measureKind === k.id
                  ? { borderColor: k.color, background: `${k.color}26` }
                  : { borderColor: k.color }
              }
              onClick={() => s.setTool({ measureKind: k.id })}
            >
              <span className="kind-swatch" style={{ background: k.color }} />
              {k.short}
              <span className="chip-key">{i + 1}</span>
            </button>
          ))}
        </div>
        <label className="fld">
          <span>Подпись (необязательно)</span>
          <input
            value={t.label}
            placeholder={t.measureKind === "scope" ? "OSC1" : KINDS[t.measureKind].label}
            onChange={(e) => s.setTool({ label: e.target.value })}
          />
        </label>
        <div className="row">
          <label className="fld">
            <span>Показание прибора</span>
            <input
              value={t.value}
              placeholder="0.00"
              onChange={(e) => s.setTool({ value: e.target.value })}
            />
          </label>
          <label className="fld">
            <span>Единица</span>
            <select value={t.unit} onChange={(e) => s.setTool({ unit: e.target.value })}>
              {KINDS[t.measureKind].units.map((u) => (
                <option key={u} value={u}>
                  {u || "—"}
                </option>
              ))}
            </select>
          </label>
        </div>
        {t.measureKind === "scope" && (
          <div className="rp-hint">
            Осциллограмма: поставьте пометку ПКМ, затем прикрепите снимок с осциллографа
            в редакторе пометки (двойной клик по плашке открывает снимок).
          </div>
        )}
        <label className="fld">
          <span>Размер подписи: {t.fontSize}px</span>
          <input
            type="range"
            min={10}
            max={28}
            value={t.fontSize}
            onChange={(e) => s.setTool({ fontSize: +e.target.value })}
          />
        </label>
        <div className="rp-sub">Форма выделения</div>
        <ShapeFields m={t} onPatch={toolPatch} />
        <label className="fld">
          <span>Слой для новых пометок</span>
          <select
            value={t.layerId ?? s.project.layers[0]?.id ?? ""}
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
          <div className="rp-title">Редактор изображений</div>
          {!selImg && (
            <div className="rp-hint">
              Кликните по изображению на поле, чтобы редактировать: тяните — перемещение,
              угловой маркер — масштаб. Стрелки клавиатуры двигают на 1 px (Shift — 10 px).
              Delete удаляет. В обычном режиме изображения зафиксированы.
            </div>
          )}
          {selImg && (
            <>
              <div className="rp-hint">
                Тяните изображение мышью, квадратный маркер в углу — масштаб. Esc — выйти из режима.
              </div>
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
                <span>Масштаб: {Math.round(selImg.scale * 100)}%</span>
                <input
                  type="range"
                  min={3}
                  max={400}
                  value={Math.round(selImg.scale * 100)}
                  onChange={(e) =>
                    s.updateImage(photo.id, selImg.id, { scale: +e.target.value / 100 })
                  }
                />
              </label>
              <div className="row">
                <button
                  title="Повернуть на 90° против часовой"
                  onClick={() =>
                    s.updateImage(photo.id, selImg.id, {
                      rotation: (((selImg.rotation + 270) % 360) as FieldImage["rotation"]),
                    })
                  }
                >
                  ⟲ 90°
                </button>
                <button
                  title="Повернуть на 90° по часовой"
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
                  title="Отразить по горизонтали"
                  onClick={() => s.updateImage(photo.id, selImg.id, { flipH: !selImg.flipH })}
                >
                  ⇄ Зеркально
                </button>
                <button
                  title="Отразить по вертикали"
                  onClick={() => s.updateImage(photo.id, selImg.id, { flipV: !selImg.flipV })}
                >
                  ⇅ Верт.
                </button>
              </div>
              <div className="row">
                <button onClick={() => s.fitImageToField(selImg.id)}>Вписать в поле</button>
                <button className="danger" onClick={() => s.deleteImage(photo.id, selImg.id)}>
                  Удалить
                </button>
              </div>
            </>
          )}
          <div className="row">
            <button onClick={() => s.addImageToField()}>＋ Ещё изображение в поле</button>
          </div>
          <div className="row">
            <button onClick={() => s.setImageEditMode(false)}>Выйти из режима (Esc)</button>
          </div>
        </div>
      )}

      {sel && selMarkers.length === 1 && (
        <div className="rp-block">
          <div className="rp-title">Редактирование пометки</div>
          <label className="fld">
            <span>Подпись</span>
            <input value={sel.label} onChange={(e) => s.updateMarkers([sel.id], { label: e.target.value })} />
          </label>
          {sel.type === "measure" && (
            <div className="row">
              <label className="fld">
                <span>Значение</span>
                <input value={sel.value} onChange={(e) => s.updateMarkers([sel.id], { value: e.target.value })} />
              </label>
              <label className="fld">
                <span>Единица</span>
                <select value={sel.unit} onChange={(e) => s.updateMarkers([sel.id], { unit: e.target.value })}>
                  {(sel.measure ? KINDS[sel.measure].units : [""]).map((u) => (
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
              <div className="rp-sub">Снимок осциллографа</div>
              {sel.scopeImg ? (
                <div className="scope-preview" onClick={() => s.openScopeViewer(sel.id)}>
                  <img src={sel.scopeImg} alt="осциллограмма" />
                  <span className="scope-hint">клик — открыть в окне</span>
                </div>
              ) : (
                <div className="rp-hint">Снимок не прикреплён</div>
              )}
              <div className="row">
                <button
                  onClick={async () => {
                    const res = await readImageAsDataUrl();
                    if (res) s.updateMarkers([sel.id], { scopeImg: res[0] }, "Снимок прикреплён");
                  }}
                >
                  {sel.scopeImg ? "Заменить снимок" : "Прикрепить снимок"}
                </button>
                {sel.scopeImg && (
                  <button
                    className="danger"
                    onClick={() => s.updateMarkers([sel.id], { scopeImg: null }, "Снимок удалён")}
                  >
                    Убрать
                  </button>
                )}
              </div>
            </>
          )}
          <div className="row">
            <button
              title="Повернуть плашку с подписью"
              onClick={() =>
                s.updateMarkers([sel.id], { plaqueRot: sel.plaqueRot ? 0 : 90 }, "Плашка повёрнута")
              }
            >
              {sel.plaqueRot ? "↕ Плашка гориз." : "↕ Плашка вертик."}
            </button>
          </div>
          <label className="fld">
            <span>Подробная заметка</span>
            <textarea
              rows={3}
              value={sel.note}
              placeholder="Текст заметки отображается внутри сноски под основной подписью"
              onChange={(e) => s.updateMarkers([sel.id], { note: e.target.value })}
            />
          </label>
          <label className="fld">
            <span>Размер подписи: {sel.fontSize}px</span>
            <input
              type="range"
              min={10}
              max={28}
              value={sel.fontSize}
              onChange={(e) => s.updateMarkers([sel.id], { fontSize: +e.target.value })}
            />
          </label>
          <div className="rp-sub">Форма выделения</div>
          <ShapeFields m={sel} onPatch={(patch) => s.updateMarkers([sel.id], patch)} />
          <div className="rp-sub">Цвет пометки</div>
          <div className="chip-row">
            <button onClick={() => s.updateMarkers([sel.id], { color: null })}>По типу</button>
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
            <span>Слой</span>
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
          {s.project.groups.length > 0 && (
            <>
              <div className="rp-sub">Группы</div>
              <div className="chip-row">
                {s.project.groups.map((g) => (
                  <button
                    key={g.id}
                    className={sel.groups.includes(g.id) ? "active" : ""}
                    style={sel.groups.includes(g.id) && g.color ? { borderColor: g.color } : undefined}
                    onClick={() => s.toggleMarkerGroup([sel.id], g.id)}
                  >
                    {g.name}
                  </button>
                ))}
              </div>
            </>
          )}
          <div className="row">
            <button onClick={() => s.duplicateMarker(sel.id)}>Дублировать</button>
            <button className="danger" onClick={() => s.deleteMarkers([sel.id])}>
              Удалить
            </button>
          </div>
        </div>
      )}

      {selMarkers.length > 1 && (
        <div className="rp-block">
          <div className="rp-title">Выбрано пометок: {selMarkers.length}</div>
          <label className="fld">
            <span>Размер подписи всем: {sel.fontSize}px</span>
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
              Толщина {sel.lineW}px всем
            </button>
            <button className="danger" onClick={() => s.deleteMarkers(selMarkers.map((m) => m.id))}>
              Удалить все
            </button>
          </div>
        </div>
      )}

      {photo && photo.markers.length > 0 && (
        <div className="rp-block">
          <div className="rp-title">Пометки фото</div>
          <div className="marker-list">
            {photo.markers.map((m) => (
              <div
                key={m.id}
                className={`marker-row ${s.selection.includes(m.id) ? "active" : ""}`}
                onClick={() => s.setSelection([m.id])}
              >
                <span className="kind-swatch" style={{ background: resolveColor(m) }} />
                <span className="marker-label">
                  {m.type === "component" ? m.label : m.label || (m.measure ? KINDS[m.measure].label : "Заметка")}
                  {m.value ? ` · ${m.value}${m.unit ? " " + m.unit : ""}` : ""}
                </span>
                <button
                  className="mini danger"
                  title="Удалить"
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
