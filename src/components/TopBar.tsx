import { useStore } from "../store";
import { KIND_LIST } from "../types";
import { kindLabel, kindShortLabel, useT } from "../i18n";

export default function TopBar() {
  const s = useStore();
  const t = useT();
  const lk = s.lang;

  return (
    <div className="topbar">
      <div className="brand">
        <span className="brand-dot" />
        BoardMarker
        {s.dirty && <span className="dirty-dot" title="…" />}
      </div>

      <div className="tb-group">
        <button title={`${t("newProject")} (Ctrl+N)`} onClick={() => s.newProject()}>
          {t("newProject")}
        </button>
        <button title={t("openFolder")} onClick={() => s.openProject()}>
          {t("open")}
        </button>
        <button title={t("saveFolder")} onClick={() => s.saveProject()}>
          {t("save")}
        </button>
        <button title={t("saveAsNew")} onClick={() => s.saveProjectAs()}>
          {t("saveAs")}
        </button>
      </div>

      <div className="tb-sep" />

      <button
        className={s.imageEditMode ? "active img-edit" : "img-edit"}
        title={t("imgEditorHint")}
        onClick={() => s.setImageEditMode(!s.imageEditMode)}
      >
        🖼 {s.imageEditMode ? t("imgEditorOn") : t("imgEditor")}
      </button>

      <div className="tb-group kinds">
        {KIND_LIST.map((k, i) => (
          <button
            key={k.id}
            title={`${kindLabel(lk, k.id)} (${t("keyHint")} ${i + 1})`}
            className={s.tool.measureKind === k.id ? "active kind" : "kind"}
            style={
              s.tool.measureKind === k.id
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

      <div className="tb-flex" />

      <div className="tb-group">
        <button title={t("undo")} disabled={!s.past.length} onClick={() => s.undo()}>
          ↶
        </button>
        <button title={t("redo")} disabled={!s.future.length} onClick={() => s.redo()}>
          ↷
        </button>
        <button
          title={s.hideMarkers ? t("showMarkers") : t("hideMarkers")}
          className={s.hideMarkers ? "active" : ""}
          onClick={() => s.setHideMarkers(!s.hideMarkers)}
        >
          👁
        </button>
        <button
          title={s.showRuler ? t("rulerOff") : t("ruler")}
          className={s.showRuler ? "active" : ""}
          onClick={() => s.setShowRuler(!s.showRuler)}
        >
          📏
        </button>
        <button
          title={t("exportPng")}
          onClick={() => s.exportPng(2, true)}
          disabled={!s.project.photos.length}
        >
          PNG
        </button>
        <button
          title={t("exportPdf")}
          onClick={() => s.exportPdf()}
          disabled={!s.project.photos.length}
        >
          PDF
        </button>
        <button title={t("theme")} onClick={() => s.setTheme(s.theme === "dark" ? "light" : "dark")}>
          {s.theme === "dark" ? "☾" : "☀"}
        </button>
        <button title={t("about")} onClick={() => s.setShowAbout(true)}>
          ⓘ
        </button>
      </div>
    </div>
  );
}
