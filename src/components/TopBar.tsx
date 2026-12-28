import { useStore } from "../store";
import { KIND_LIST } from "../types";

export default function TopBar() {
  const s = useStore();
  const t = s.tool;

  return (
    <div className="topbar">
      <div className="brand">
        <span className="brand-dot" />
        BoardMarker
        {s.dirty && <span className="dirty-dot" title="Есть несохранённые изменения" />}
      </div>

      <div className="tb-group">
        <button title="Новый проект (Ctrl+N)" onClick={() => s.newProject()}>
          Новый
        </button>
        <button title="Открыть папку проекта (Ctrl+O)" onClick={() => s.openProject()}>
          Открыть
        </button>
        <button title="Сохранить в папку проекта (Ctrl+S)" onClick={() => s.saveProject()}>
          Сохранить
        </button>
        <button title="Сохранить в новую папку…" onClick={() => s.saveProjectAs()}>
          Сохранить как…
        </button>
      </div>

      <div className="tb-sep" />

      <button
        className={s.imageEditMode ? "active img-edit" : "img-edit"}
        title="Редактор изображений: перемещение, масштаб, поворот, добавление. В обычном режиме картинки зафиксированы (Esc — выход)"
        onClick={() => s.setImageEditMode(!s.imageEditMode)}
      >
        🖼 {s.imageEditMode ? "Редактор вкл" : "Редактор"}
      </button>

      <div className="tb-group kinds">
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

      <div className="tb-flex" />

      <div className="tb-group">
        <button
          title="Отменить (Ctrl+Z)"
          disabled={!s.past.length}
          onClick={() => s.undo()}
        >
          ↶
        </button>
        <button
          title="Повторить (Ctrl+Y)"
          disabled={!s.future.length}
          onClick={() => s.redo()}
        >
          ↷
        </button>
        <button
          title={s.hideMarkers ? "Показать пометки" : "Скрыть пометки"}
          className={s.hideMarkers ? "active" : ""}
          onClick={() => s.setHideMarkers(!s.hideMarkers)}
        >
          👁
        </button>
        <button
          title={s.showRuler ? "Скрыть линейку" : "Показать линейку"}
          className={s.showRuler ? "active" : ""}
          onClick={() => s.setShowRuler(!s.showRuler)}
        >
          📏
        </button>
        <button
          title="Экспорт PNG"
          onClick={() => s.exportPng(2, true)}
          disabled={!s.project.photos.length}
        >
          PNG
        </button>
        <button
          title="Экспорт PDF: все фото + осциллограммы на отдельных листах"
          onClick={() => s.exportPdf()}
          disabled={!s.project.photos.length}
        >
          PDF
        </button>
        <button title="Сменить тему" onClick={() => s.setTheme(s.theme === "dark" ? "light" : "dark")}>
          {s.theme === "dark" ? "☾" : "☀"}
        </button>
        <button title="О программе" onClick={() => s.setShowAbout(true)}>
          ⓘ
        </button>
      </div>
    </div>
  );
}
