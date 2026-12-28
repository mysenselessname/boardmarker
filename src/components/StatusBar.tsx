import { useStore } from "../store";

export default function StatusBar() {
  const s = useStore();
  const json = JSON.stringify(s.project);
  const sizeKb = Math.round((json.length / 1024) * 10) / 10;

  return (
    <div className="statusbar">
      <span className="sb-file" title={s.filePath ?? ""}>
        {s.filePath ? s.filePath.split(/[\\/]/).pop() : "—"}{s.dirty ? " •" : ""}
      </span>
      <span className="sb-item">{sizeKb} КБ</span>
      <span className="sb-item">{Math.round(s.zoom * 100)}%</span>
      <span className="sb-item">{s.markerCount} сносок</span>
      <span className="sb-flex" />
      <span className="sb-status">{s.status}</span>
    </div>
  );
}
