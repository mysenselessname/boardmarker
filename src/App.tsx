import { useEffect } from "react";
import { useStore } from "./store";
import { KIND_LIST } from "./types";
import TopBar from "./components/TopBar";
import LeftPanel from "./components/LeftPanel";
import RightPanel from "./components/RightPanel";
import BoardCanvas from "./components/BoardCanvas";
import StatusBar from "./components/StatusBar";
import { onImageDrop, openUrl } from "./lib/tauri";
import { useT } from "./i18n";

function ScopeViewer() {
  const id = useStore((s) => s.scopeViewerId);
  const t = useT();
  const photo = useStore((s) => s.project.photos.find((p) => p.id === s.project.activePhotoId));
  const m = photo?.markers.find((x) => x.id === id);
  if (!m || !m.scopeImg) return null;
  return (
    <div
      className="scope-viewer"
      onClick={() => useStore.getState().closeScopeViewer()}
      onKeyDown={(e) => {
        if (e.key === "Escape") useStore.getState().closeScopeViewer();
      }}
    >
      <div className="scope-viewer-body" onClick={(e) => e.stopPropagation()}>
        <div className="scope-viewer-head">
          <span>{m.label || t("scopeViewerHead")}</span>
          <button onClick={() => useStore.getState().closeScopeViewer()}>✕</button>
        </div>
        <img src={m.scopeImg} alt="scope" />
        {m.note && <div className="scope-viewer-note">{m.note}</div>}
      </div>
    </div>
  );
}

function About() {
  const show = useStore((s) => s.showAbout);
  const lang = useStore((s) => s.lang);
  const t = useT();
  if (!show) return null;
  const link = "https://github.com/mysenselessname";
  const tg = "https://t.me/mysenselessname";
  return (
    <div className="scope-viewer" onClick={() => useStore.getState().setShowAbout(false)}>
      <div className="scope-viewer-body about-body" onClick={(e) => e.stopPropagation()}>
        <div className="about-head">
          <span className="brand-dot" />
          BoardMarker
        </div>
        <div className="about-version">{t("aboutVersion")}</div>
        <div className="about-lang">
          <span>{t("language")}:</span>
          <div className="lang-toggle">
            <button
              className={lang === "ru" ? "active" : ""}
              onClick={() => useStore.getState().setLang("ru")}
            >
              Русский
            </button>
            <button
              className={lang === "en" ? "active" : ""}
              onClick={() => useStore.getState().setLang("en")}
            >
              English
            </button>
          </div>
        </div>
        <div className="about-text">{t("aboutText1")}</div>
        <div className="about-text">{t("aboutText2")}</div>
        <div className="about-contact">
          <span className="about-contact-label">{t("aboutSupport")}</span>
          <div className="about-links">
            <button
              className="about-link"
              title="GitHub"
              onClick={() => {
                openUrl(link).catch(() => {});
              }}
            >
              <span className="about-ico">✦</span> GitHub — mysenselessname
            </button>
            <button
              className="about-link"
              title="Telegram"
              onClick={() => {
                openUrl(tg).catch(() => {});
              }}
            >
              <span className="about-ico">✆</span> Telegram — @mysenselessname
            </button>
          </div>
        </div>
        <div className="about-lic">{t("aboutLic")}</div>
        <div className="about-close">
          <button onClick={() => useStore.getState().setShowAbout(false)}>{t("aboutClose")}</button>
        </div>
      </div>
    </div>
  );
}

export default function App() {
  const theme = useStore((s) => s.theme);
  const lang = useStore((s) => s.lang);

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    document.documentElement.setAttribute("lang", lang);
  }, [theme, lang]);

  useEffect(() => {
    let un: (() => void) | null = null;
    let dead = false;
    onImageDrop((paths) => {
      for (const p of paths) useStore.getState().addPhotoFromPath(p);
    }).then((f) => {
      if (dead) f();
      else un = f;
    });
    return () => {
      dead = true;
      un?.();
    };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      const typing =
        target &&
        (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable);
      const ctrl = e.ctrlKey || e.metaKey;
      if (ctrl && e.key.toLowerCase() === "s") {
        e.preventDefault();
        useStore.getState().saveProject();
        return;
      }
      if (ctrl && e.key.toLowerCase() === "o") {
        e.preventDefault();
        useStore.getState().openProject();
        return;
      }
      if (ctrl && e.key.toLowerCase() === "n") {
        e.preventDefault();
        useStore.getState().newProject();
        return;
      }
      if (ctrl && e.key.toLowerCase() === "z" && !typing) {
        e.preventDefault();
        if (e.shiftKey) useStore.getState().redo();
        else useStore.getState().undo();
        return;
      }
      if (ctrl && e.key.toLowerCase() === "y" && !typing) {
        e.preventDefault();
        useStore.getState().redo();
        return;
      }
      if ((e.key === "Delete" || e.key === "Backspace") && !typing) {
        const st = useStore.getState();
        if (st.selection.length) {
          e.preventDefault();
          st.deleteMarkers(st.selection);
        } else if (st.imageEditMode && st.selectedImgId) {
          e.preventDefault();
          const photo = st.project.photos.find((p) => p.id === st.project.activePhotoId);
          if (photo) st.deleteImage(photo.id, st.selectedImgId);
        }
      }
      if (!typing) {
        const arrows: Record<string, [number, number]> = {
          ArrowLeft: [-1, 0],
          ArrowRight: [1, 0],
          ArrowUp: [0, -1],
          ArrowDown: [0, 1],
        };
        if (arrows[e.key]) {
          const st = useStore.getState();
          if (st.selection.length || (st.imageEditMode && st.selectedImgId)) {
            e.preventDefault();
            const [dx, dy] = arrows[e.key];
            const k = e.shiftKey ? 10 : 1;
            st.nudge(dx * k, dy * k);
          }
        }
        if (/^[1-9]$/.test(e.key)) {
          const kind = KIND_LIST[+e.key - 1];
          if (kind) useStore.getState().setTool({ measureKind: kind.id });
        }
      }
      if (e.key === "Escape" && !typing) {
        const st = useStore.getState();
        st.setSelection([]);
        st.setSelectedImg(null);
        if (st.imageEditMode) st.setImageEditMode(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (useStore.getState().dirty) {
        e.preventDefault();
      }
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, []);

  return (
    <div className="app">
      <TopBar />
      <div className="main">
        <LeftPanel />
        <BoardCanvas />
        <RightPanel />
      </div>
      <StatusBar />
      <ScopeViewer />
      <About />
    </div>
  );
}
