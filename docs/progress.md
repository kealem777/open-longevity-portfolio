# Прогресс проекта

## Этап 1: Каркас проекта, стандарты и безопасность
- [x] Создать структуру на диске `D:\Projects\OpenLongevityPortfolio`
- [x] Настроить `.gitignore` (секреты, сырые дампы, служебные файлы)
- [x] Создать `docs/architecture.md`, `docs/progress.md`, `docs/notes.md` и `.agents/rules/project-standards.md`

## Этап 2: Кейс 01 — «Научные данные → Интерактивный график и фактчекинг»
- [x] Написать и выполнить `scripts/fetch-open-genes.mjs` для живого API `open-genes.com`
- [x] Сгенерировать и проверить `data/open-genes-summary.json` и `data/open-genes-summary.js`
- [x] Реализовать `index.html`, `styles.css`, `app.js` с блоками «Было → Стало», 2 интерактивными SVG-диаграммами, таблицей/поиском по 78 генам и блоком «Workflow & Фактчекинг»
- [x] Проверить синтаксис, локальную отдачу по HTTP и инициализировать чистый Git-репозиторий

## Этап 3: Следующие форматы портфолио
- [x] Кейс 02: Научная инфографика / гибридная иллюстрация (`assets/senescence-mechanism.jpg` + интерактивный SVG-слой)
- [x] Кейс 03: Интерактивный 9-слайдовый питч-дек по NIA ITP + экспорт в PDF
- [x] Кейс 04: Короткое научное видео 16:9 (1920×1080, 45 сек) в духе Electrobiopunk по *Nature* 2020 — сведённое видео с чистым мастерингом звука (`-2 dBTP`, без хрипа) и плавным slow-mo финалом (`assets/open-longevity-osk-45s.mp4`)
- [x] Редизайн палитры: нежно-голубой + белый + лёгкий золотистый + фотореалистичный 3D-фон ДНК (`assets/dna-backdrop.jpg`)
- [x] Разноцветная градиентная палитра графиков Кейса 01 и 3D-голограмма с параллаксом для инфографики Кейса 02

## Этап 4: Публикация
- [x] Создать публичный репозиторий на GitHub: https://github.com/kealem777/open-longevity-portfolio
- [x] Включить GitHub Pages (`main`, `/`): https://kealem777.github.io/open-longevity-portfolio/
