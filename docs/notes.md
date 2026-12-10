# Рабочие заметки и команды

## Обновление среза данных Open Genes
```powershell
cd D:\Projects\OpenLongevityPortfolio
node scripts/fetch-open-genes.mjs
```

## Локальный предпросмотр
Можно открыть `index.html` напрямую в браузере или поднять локальный сервер:
```powershell
cd D:\Projects\OpenLongevityPortfolio
npx --yes serve . -l 4173
```
(или через встроенный однострочник Python/Node: `python -m http.server 4173`)

## Проверка перед коммитом
```powershell
node --check scripts/fetch-open-genes.mjs
node --check app.js
git status
```

## Деплой на GitHub Pages (после `gh auth login`)
```powershell
gh auth login
gh repo create open-longevity-portfolio --public --source=. --remote=origin --push
# Затем в Settings -> Pages выбрать ветку main и папку / (root)
```
