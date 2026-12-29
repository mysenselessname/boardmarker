import { useStore } from "../store";
import { useT } from "../i18n";

export default function StatusBar() {
  const s = useStore();
  const t = useT();
  const json = JSON.stringify(s.project);
  const sizeKb = Math.round((json.length / 1024) * 10) / 10;

  return (
    <div className="statusbar">
      <span className="sb-file" title={s.filePath ?? ""}>
        {s.filePath ? s.filePath.split(/[\\/]/).pop() : "—"}{s.dirty ? " •" : ""}
      </span>
      <span className="sb-item">
        {sizeKb} KB
      </span>
      <span className="sb-item">
        {Math.round(s.zoom * 100)}% {t("sbZoom")}
      </span>
      <span className="sb-item">
        {s.markerCount} {t("sbMarkers")}
      </span>
      <span className="sb-flex" />
      <span className="sb-status">{s.status}</span>
    </div>
  );
}
