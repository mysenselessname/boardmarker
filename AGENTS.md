# AGENTS.md — BoardMarker

Офлайн-приложение для разметки фото плат замерами. Tauri 2: бэкенд Rust,
фронтенд React + TypeScript (Vite, zustand), canvas 2D.

## Команды разработки

```bash
npm install            # зависимости
npm run tauri dev      # запуск в режиме разработки (HMR)
npx tsc --noEmit       # проверка типов — ОБЯЗАТЕЛЬНО перед каждым коммитом
npm run tauri build    # релизная сборка Linux (deb/AppImage)
```

Кросс-сборка установщика Windows (см. README.md «Сборка релиза»):

```bash
CARGO="$HOME/.cargo/bin/cargo" XWIN_ARCH=x86_64 \
PATH="/usr/lib/llvm-21/bin:$HOME/.cargo-shim:$HOME/.cargo/bin:$PATH" \
npx tauri build --bundles nsis --target x86_64-pc-windows-msvc
```

## Где что лежит

- `src/types.ts` — модель данных (BMProject, Photo, FieldImage, Marker)
- `src/store.ts` — zustand-стор, undo/redo, миграция старых форматов проектов
- `src/i18n.ts` — словари RU/EN; при добавлении строк добавлять ключи в ОБА словаря
- `src/lib/render.ts` — отрисовка поля/пометок (общая для холста и экспорта)
- `src/lib/exportPng.ts`, `src/lib/exportPdf.ts` — экспорт отчётов
- `src/lib/saveBundle.ts` — сборка папки проекта (project.json + images/ + docs/)
- `src-tauri/src/lib.rs` — все invoke-команды (диалоги, файлы, открытие ссылок)
- Формат проекта: папка `имя.boardmarker/` с `project.json`, `images/`, `docs/`

Версия хранится в 5 местах — синхронизировать при релизе:
`package.json`, `src-tauri/tauri.conf.json`, `src-tauri/Cargo.toml`,
`src/types.ts` (appVersion), `src/i18n.ts` (aboutVersion, ru и en).

## Релизный план (SemVer)

Версия `MAJOR.MINOR.PATCH`:

- **PATCH** (1.1.0 → 1.1.1) — исправление ошибок, мелкие правки UI без
  изменения данных проектов
- **MINOR** (1.1.0 → 1.2.0) — новые функции, новые типы замеров, расширение
  формата проекта (обратно совместимо: старые проекты открываются)
- **MAJOR** (1.x → 2.0.0) — ломающие изменения формата проектов или
  кардинальная смена интерфейса

**Механика релиза — тег.** На каждый релиз создаётся отдельный тег `vX.Y.Z`
(ветки — только для долгих экспериментов, не для релизов). Тег запускает
CI/CD (`.github/workflows/release.yml`), который собирает установщики
Windows (NSIS) и Linux (deb) и публикует GitHub Release с артефактами.

### Чек-лист релиза

1. Убедиться, что `npx tsc --noEmit` чист и всё протестировано в `tauri dev`
2. Поднять версию во всех 5 местах (см. выше)
3. Обновить `src/i18n.ts` → aboutVersion (ru/en)
4. При новых функциях — обновить README.md и описания в словарях i18n
5. Коммит: `vX.Y.Z: краткое описание` (плюс теги-ченджлог в теле коммита)
6. `git tag vX.Y.Z && git push && git push origin vX.Y.Z`
7. CI соберёт релиз: проверить https://github.com/mysenselessname/boardmarker/actions
8. Проверить релиз: артефакты установлены, описание заполнено
9. Экстренный хотфикс: ветка не создаётся — fix в main, PATCH-версия, новый тег

## CI/CD

- `.github/workflows/ci.yml` — на каждый push/PR в main: `tsc --noEmit` +
  `cargo check`
- `.github/workflows/release.yml` — на push тега `v*`: сборка tauri-action на
  windows-latest и ubuntu-latest, публикация GitHub Release с артефактами

## Правила кода

- Никаких сетевых запросов и телеметрии — приложение строго офлайн
- Новые строки UI — всегда через `i18n.ts` (ключи ru + en)
- Действия пользователя — через `commit()` (история undo) или прямой `set`
  (view-состояние без истории)
- Состояние проектов в памяти: `src` изображений всегда data-URL;
  относительные пути `images/…` только на диске
