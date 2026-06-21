# Деплой KantHUB на зарубежный VPS (Ubuntu 22.04+)

Стабильный прод без туннелей: Node-сервер раздаёт Mini App на порту 8787,
Caddy фронтит его по HTTPS на 443 и сам выпускает сертификат. Бот ходит к
Telegram напрямую (с зарубежного VPS это работает без прокси).

## 0. Что нужно
- Зарубежный VPS (1 vCPU / 1 ГБ ОЗУ хватит), Ubuntu 22.04/24.04.
- Домен (или поддомен), A-запись которого указывает на IP VPS.
  Пример: `kanthub.example.com → 203.0.113.10`.

## 1. Node.js 20 LTS
```bash
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt-get install -y nodejs git
node -v   # v20.x
```

## 2. Код и сборка
```bash
sudo useradd -r -m -d /opt/kanthub kanthub
sudo mkdir -p /opt/kanthub && sudo chown kanthub:kanthub /opt/kanthub
sudo -u kanthub -H bash
cd /opt/kanthub
git clone <repo_url> .          # или загрузи проект сюда (scp/rsync)
npm ci                          # ставит и dev-зависимости (нужны для сборки)
npm run build                   # собирает фронтенд в dist/
exit
```
> Если без git — скопируй папку проекта в `/opt/kanthub` (без `node_modules`), затем `npm ci && npm run build`.

## 3. Переменные окружения
```bash
sudo -u kanthub cp /opt/kanthub/.env.example /opt/kanthub/.env.local
sudo -u kanthub nano /opt/kanthub/.env.local
```
Заполни минимум:
- `TELEGRAM_BOT_TOKEN` — токен бота.
- `PUBLIC_URL=https://kanthub.example.com` — твой домен.
- `SUBSCRIPTION_OWNER_IDS` — твой Telegram-id (узнать: напиши боту `/id`).
- Подписку (`TRIBUTE_*`), Kwork и т.д. — по желанию.
`TELEGRAM_PROXY` оставь пустым (зарубежный VPS и так видит Telegram).

## 4. Автозапуск сервера (systemd)
```bash
sudo cp /opt/kanthub/deploy/kanthub.service /etc/systemd/system/kanthub.service
# Проверь путь к npx:  which npx   (обычно /usr/bin/npx)
sudo systemctl daemon-reload
sudo systemctl enable --now kanthub
sudo systemctl status kanthub        # должно быть active (running)
sudo journalctl -u kanthub -f        # логи (увидишь [orders] всего=… и старт бота)
```

## 5. HTTPS через Caddy (как служба с автозапуском)
Ставим Caddy из официального репозитория — он сразу регистрируется как systemd-служба
(автостарт при загрузке, авто-продление сертификата):
```bash
sudo apt install -y debian-keyring debian-archive-keyring apt-transport-https curl
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | sudo gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' | sudo tee /etc/apt/sources.list.d/caddy-stable.list
sudo apt update && sudo apt install -y caddy
```
Прописываем домен и перезагружаем конфиг:
```bash
sudo cp /opt/kanthub/Caddyfile /etc/caddy/Caddyfile
sudo nano /etc/caddy/Caddyfile        # замени kanthub.example.com на свой домен
sudo systemctl reload caddy
sudo systemctl status caddy           # active (running)
```
Caddy сам выпустит TLS-сертификат при первом запросе к домену (нужно, чтобы A-запись уже указывала на VPS и были открыты порты 80/443).

## 6. Проверка
- Открой `https://kanthub.example.com/api/status` в браузере — должен вернуться JSON `{ ok: true, ... }`.
- Напиши боту `/start` — придёт баннер с кнопками; «Личный кабинет» откроет Mini App.

## Обновление версии
```bash
cd /opt/kanthub
sudo -u kanthub git pull
sudo -u kanthub npm ci
sudo -u kanthub npm run build
sudo systemctl restart kanthub
```

## Частые вопросы
- **Mini App не открывается** → проверь, что `PUBLIC_URL` точно совпадает с доменом в Caddy и есть валидный HTTPS (`curl -I https://домен`).
- **Бот молчит** → `journalctl -u kanthub -f`; проверь `TELEGRAM_BOT_TOKEN`.
- **Kwork/FL не парсятся** → это нормально, если хосты недоступны с VPS; Telegram-источники работают независимо.
