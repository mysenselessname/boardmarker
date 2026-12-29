import { invoke } from "@tauri-apps/api/core";

export interface SaveFileEntry {
  path: string;
  dataUrl: string;
}

export async function openProjectFolder(): Promise<[string, string, boolean] | null> {
  return invoke("open_project_folder");
}

export async function saveProjectFolder(
  dir: string | null,
  json: string,
  files: SaveFileEntry[],
  defaultName: string,
): Promise<string | null> {
  return invoke("save_project_folder", { dir, json, files, defaultName });
}

export async function readImageAsDataUrl(): Promise<[string, string] | null> {
  return invoke("read_image_as_data_url");
}

export async function readImagePath(path: string): Promise<[string, string]> {
  return invoke("read_image_path", { path });
}

export async function exportPng(dataUrl: string, defaultName: string): Promise<string | null> {
  return invoke("export_png", { dataUrl, defaultName });
}

export async function exportPdf(dataUrl: string, defaultName: string): Promise<string | null> {
  return invoke("export_pdf", { dataUrl, defaultName });
}

export async function readDocumentFile(): Promise<[string, string, number] | null> {
  return invoke("read_document_file");
}

export async function openMaterial(dataUrl: string, name: string): Promise<void> {
  return invoke("open_material", { dataUrl, name });
}

export async function openUrl(url: string): Promise<void> {
  return invoke("open_url", { url });
}

export function loadImageSize(src: string): Promise<{ w: number; h: number }> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve({ w: img.naturalWidth, h: img.naturalHeight });
    img.onerror = reject;
    img.src = src;
  });
}

export function onImageDrop(cb: (paths: string[]) => void): Promise<() => void> {
  return import("@tauri-apps/api/webview")
    .then(({ getCurrentWebview }) =>
      getCurrentWebview().onDragDropEvent((event) => {
        if (event.payload.type === "drop") {
          const paths = (event.payload.paths as string[]).filter((p) =>
            /\.(png|jpe?g|webp|bmp|gif)$/i.test(p),
          );
          if (paths.length) cb(paths);
        }
      }),
    )
    .catch(() => () => {});
}
