# BoardMarker

![BoardMarker](docs/screenshots/app-dark.jpg)

Рабочее место мастера по ремонту электроники: разметка фотографий плат замерами
(сопротивление, напряжение, ток, ёмкость, частота), осциллограммами,
датащитами. Экспорт отчётов в PNG и PDF. Работает полностью офлайн.

![Светлая тема](docs/screenshots/app-light.jpg)

## Возможности

- Рабочее поле форматов A4/A3/A5 (150 dpi) с линейкой
- Изображения: перемещение, масштаб, поворот, отражение — несколько в одном поле
- 9 типов замеров: R, V, I, C, GND, f, КЗ, осциллограммы, заметки
- Осциллограммы: снимки хранятся в проекте, отдельное окно просмотра,
  отдельные листы в PDF с привязкой к точке замера
- Слои, undo/redo, автосохранение, горячие клавиши
- Проект = папка: `project.json` + `images/` + `docs/` (датащиты)
- Интерфейс RU/EN, тёмная и светлая темы

![Окно осциллограммы](docs/screenshots/scope-viewer.jpg)

![О программе](docs/screenshots/about.jpg)

## Структура проекта

```
boardmarker/
├── src/                    фронтенд (React + TypeScript + zustand)
│   ├── components/         панели интерфейса и холст
│   ├── lib/
│   │   ├── render.ts       отрисовка поля, пометок, плашек (canvas 2D)
│   │   ├── exportPng.ts    экспорт PNG с легендой
│   │   ├── exportPdf.ts    PDF-отчёт: листы плат + листы осциллограмм
│   │   ├── saveBundle.ts   сборка папки проекта (project.json + images/ + docs/)
│   │   └── tauri.ts        обёртки invoke-команд
│   ├── store.ts            состояние + история (undo/redo) + миграция форматов
│   └── types.ts            модель данных (поле, фото, пометки, единицы)
└── src-tauri/              бэкенд (Rust, Tauri 2)
    └── src/lib.rs          диалоги, чтение/запись файлов, открытие датащитов
```

Формат проекта на диске — папка `имя.boardmarker/`:
`project.json` (разметка и настройки), `images/` (фото плат и снимки
осциллографов), `docs/` (датащиты). Старый однофайлочный формат открывается
автоматически.

## Запуск для разработки

Требования: Node.js 18+, Rust (rustup), системные библиотеки Tauri:
`build-essential libwebkit2gtk-4.1-dev libssl-dev libxdo-dev
libayatana-appindicator3-dev librsvg2-dev`

```bash
npm install
npm run tauri dev
```

## Сборка релиза

Linux (deb / AppImage):
```bash
npm run tauri build
```

Windows (NSIS-установщик, кросс-компиляция с Linux):
```bash
# зависимости: clang, lld, nsis, llvm-rc (пакет llvm-21-tools),
# rustup target add x86_64-pc-windows-msvc; cargo install cargo-xwin
# шим ~/.cargo-shim/cargo:
#   #!/bin/bash
#   case "$1" in
#     build|check|clippy|rustc|run|test|bench)
#       exec "$HOME/.cargo/bin/cargo-xwin" xwin "$@" ;;
#     *) exec "$HOME/.cargo/bin/cargo" "$@" ;;
#   esac

CARGO="$HOME/.cargo/bin/cargo" XWIN_ARCH=x86_64 \
PATH="/usr/lib/llvm-21/bin:$HOME/.cargo-shim:$HOME/.cargo/bin:$PATH" \
npx tauri build --bundles nsis --target x86_64-pc-windows-msvc
```

Установщик: `src-tauri/target/x86_64-pc-windows-msvc/release/bundle/nsis/
BoardMarker_1.0.0_x64-setup.exe`

## Лицензия компонентов

Приложение бесплатное. Собрано на открытых компонентах Tauri (MIT/Apache-2.0),
React (MIT), zustand (MIT), jsPDF (MIT).

Контакты: [Telegram — @mysenselessname](https://t.me/mysenselessname) ·
[GitHub](https://github.com/mysenselessname)
