# VEYNELO 7.3 в Replit

Эта конфигурация подходит для быстрого preview signaling-сервера и интерфейса. Она запускает Node.js на `0.0.0.0:3000`.

1. Импортируй исходники VEYNELO в новый Replit App.
2. Нажми Run и открой выданный HTTPS-адрес.
3. Для разговоров между внешними сетями добавь в Secrets собственные `STUN_URLS`, `TURN_URLS`, `TURN_USERNAME`/`TURN_PASSWORD` либо `TURN_SECRET`.
4. Встроенный UDP STUN в `.replit` отключён: Replit публикует веб-порт, но не заменяет VPS с открытым UDP 3478.

Для постоянного публичного сервера с собственным доменом, сохранением загруженных звуков и полным контролем над UDP/TURN используй Linux-сборку и systemd. Replit удобен как preview, но не должен считаться эквивалентом VPS для этой P2P-архитектуры.

Проверка после запуска:

```bash
curl -I https://YOUR-APP.replit.app/api/ready
curl https://YOUR-APP.replit.app/api/health
```
