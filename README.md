# Блокове София

Приложение за телефон (PWA): пишеш „младост 1 бл 79 вх б“ → показва блока на картата → един бутон пуска Google Maps или Waze до **точните координати**.

- Данни за блоковете: OpenStreetMap. Обновяват се автоматично всеки понеделник (GitHub Actions → `data.json`).
- Адреси (улица + номер) и входовете на блоковете: официалният адресен регистър на Столична община – ГИС София, CC BY 4.0, https://urbandata.sofia.bg/dataset/address_sofia-zip (GitHub Actions → `addresses.json`, всеки понеделник).
- Карта: Esri (улична и сателитна), без API ключ.
- Хидранти: 13 460 от регистъра (FireHydrants, 20.10.2025) – слой „Хидранти“ на картата и списък с най-близките до избрания блок.
  Обновяване: `python3 scripts/kmz-to-hydrants.py FireHydrants_ДДММГГГГ_....kmz` → commit на `hydrants.json`.
- Работи и без интернет за търсенето (данните и последно гледаните карти се пазят на телефона). Навигацията в Google Maps/Waze иска интернет.

## Качване в GitHub Pages (еднократно, ~5 мин.)

1. Създай нов **публичен** репо в GitHub, напр. `blokove-sofia`.
2. Качи всички файлове от тази папка (включително скритата `.github`):
   ```bash
   cd blokove-sofia
   git init && git add . && git commit -m "Блокове София"
   git branch -M main
   git remote add origin git@github.com:<потребител>/blokove-sofia.git
   git push -u origin main
   ```
3. **Settings → Actions → General → Workflow permissions** → „Read and write permissions“ → Save.
4. **Actions** → „Обнови данните за блоковете“ → **Run workflow**. След 1–2 мин. в репото се появява `data.json`.
5. **Settings → Pages** → Source: „Deploy from a branch“ → Branch: `main` / `(root)` → Save.
6. След минута приложението е на `https://<потребител>.github.io/blokove-sofia/`.

## Инсталиране на телефона

- **iPhone:** отвори линка в **Safari** → бутон Сподели → „Добави към началния екран“.
- **Android:** отвори линка в **Chrome** → меню ⋮ → „Инсталиране на приложение“ (или „Добавяне към началния екран“).

## Корекции

Липсващ блок или грешно място: „+ Добави липсващ блок“ / „Грешно място? Премести“. Пазят се на телефона; „Сподели корекциите“ дава текст, който колегите зареждат при себе си. Най-трайното решение е блокът да се поправи и в самия OpenStreetMap (openstreetmap.org → Edit) – при следващото обновяване влиза за всички.

## Файлове

- `index.html` – приложението
- `sw.js`, `manifest.webmanifest`, `icons/` – инсталиране и офлайн работа
- `leaflet/` – библиотеката за картата (локално копие)
- `scripts/update-data.mjs`, `.github/workflows/update-data.yml` – седмичното обновяване на данните
