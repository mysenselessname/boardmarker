import fs from "fs";
import path from "path";
import puppeteer from "puppeteer";

const ROOT = "/home/lenovo/Загрузки/234.boardmarker";
const OUT = path.resolve("docs/screenshots");

const project = JSON.parse(fs.readFileSync(path.join(ROOT, "project.json"), "utf8"));
project.name = "Ремонт материнской платы";
project.note = "Замеры после замены контроллера заряда. Плата не стартует, ищу цепь 3.3V.";

function walk(v) {
  if (Array.isArray(v)) return v.forEach(walk);
  if (v && typeof v === "object") {
    for (const k of Object.keys(v)) {
      if (["src", "scopeImg", "data"].includes(k) && typeof v[k] === "string" && v[k].startsWith("images/")) {
        const data = fs.readFileSync(path.join(ROOT, v[k]));
        const ext = path.extname(v[k]).slice(1).toLowerCase();
        const mime = ext === "jpg" ? "image/jpeg" : `image/${ext}`;
        v[k] = `data:${mime};base64,${data.toString("base64")}`;
      } else walk(v[k]);
    }
  }
}
walk(project);

const demo = [
  { label: "VCC_CPU", value: "1.05", unit: "V" },
  { label: "", value: "12.4", unit: "kΩ" },
  { label: "PGOOD", value: "3.3", unit: "V" },
  { label: "", value: "0.8", unit: "Ω" },
];
project.photos[0].markers.forEach((m, i) => {
  const d = demo[i % demo.length];
  m.label = d.label;
  m.value = d.value;
  m.unit = d.unit;
});

const browser = await puppeteer.launch({
  headless: true,
  args: ["--no-sandbox", "--disable-dev-shm-usage"],
});
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 940, deviceScaleFactor: 1.5 });
await page.goto("http://localhost:1420", { waitUntil: "networkidle0" });

const setProject = (p) =>
  page.evaluate((proj) => {
    const st = window.__bmStore;
    st.setState({ project: proj, crashSave: null });
  }, p);

await setProject(project);
await new Promise((r) => setTimeout(r, 3000));

await page.evaluate(() => window.__bmStore.getState().setTheme("dark"));
await new Promise((r) => setTimeout(r, 800));
await page.screenshot({ path: path.join(OUT, "app-dark.png") });
console.log("app-dark.png");

await page.evaluate(() => window.__bmStore.getState().setTheme("light"));
await new Promise((r) => setTimeout(r, 800));
await page.screenshot({ path: path.join(OUT, "app-light.png") });
console.log("app-light.png");

await page.evaluate(() => window.__bmStore.getState().setTheme("dark"));
await new Promise((r) => setTimeout(r, 400));
await page.evaluate(() => window.__bmStore.getState().setShowAbout(true));
await new Promise((r) => setTimeout(r, 600));
await page.screenshot({ path: path.join(OUT, "about.png") });
console.log("about.png");

await page.evaluate(() => {
  const st = window.__bmStore.getState();
  const scope = st.project.photos[0].markers.find((m) => m.scopeImg);
  if (scope) st.openScopeViewer(scope.id);
});
await new Promise((r) => setTimeout(r, 800));
await page.screenshot({ path: path.join(OUT, "scope-viewer.png") });
console.log("scope-viewer.png");

await browser.close();
console.log("done");
