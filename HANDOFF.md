# Монтаж — передача проекта

Веб-редактор видео по мотивам Tracket Motion (com.tracket.app, build 259) + Android-обёртка.

## Где что
- Живой сайт: https://sabakkakerek07-cloud.github.io/text-motion-studio/montazh/
- Репозиторий: github.com/sabakkakerek07-cloud/text-motion-studio (папки `montazh/` — сайт, `android/` — APK-проект). Последний коммит: 3232463.
- `editor/` — исходники. `index.html` собирается из `head_v5.html` + `part_*.js` скриптом `scripts/build.sh` (порядок частей внутри скрипта). Тяжёлые файлы (ffmpeg/*.wasm, ort-wasm-simd-threaded.wasm) — в репозитории `montazh/`.
- `android/` — WebView-обёртка: `pack.sh` кладёт редактор в assets/www, сборка `gradle assembleRelease` (compileSdk 35, minSdk 29, AGP 8.7.3). Редактор открывается с https://appassets.androidplatform.net (WebViewAssetLoader). `web/android-bridge.js` — сохранение роликов в Фильмы/Montazh и кнопка «Назад».
- `scripts/` — проверки в Playwright (Chrome, swiftshader). Нужен локальный сервер на 8765 в папке editor и тестовое видео 1080×1920 60fps.

## Правила проекта (от владельца)
- Максимально как в APK: интерфейс, таймлайн, дизайн, логика. Без сервера, аккаунтов, рекламы, оплаты, аналитики.
- Не добавлять новых анимаций/переходов/эффектов/фильтров.
- Есть: трекинг, слои, скорость, проекты/экспорт, стабилизация, маркеры, Text Motion (свой движок text-animation.js, шаблоны).
- Работать самостоятельно, вопросов не задавать. Ответы короткие, на русском. Факты — только проверенные.

## Последние изменения (20.12.2026)
- Планшет в горизонтали (Redmi Pad 2: 11", 16:10, 2560×1600): инструменты колонкой слева, панель справа, таймлайн виден.
- «Готово» — галочка #shDone (на планшете в шапке панели, на телефоне в строке управления).
- Панель следует за выбором (followable/sheetFollow в part_ui.js, обёртки в конце part_tail.js).
- Text Motion: автопросмотр анимации при изменении (txmPreview в part_txm.js) + кнопка «Посмотреть анимацию».
- APK 1.0 (com.tracket.montazh) — на реальном устройстве НЕ проверен.

## Ключ подписи
montazh.jks передаётся отдельно (не в этом архиве). Без него обновления APK не встанут поверх.
