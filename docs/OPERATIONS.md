# Operations

## Deploy

```bash
cp .env.example .env     # set every required value
docker compose up -d --build
curl -s localhost:3000/api/health      # {"status":"ok","db":"up",...}
```

Without Docker: `npm ci && npm run build && npm start` (Node 22). Run the production build; never expose `next dev`.

### Environment

| Variable                | Required | Notes                                                                                    |
| ----------------------- | -------- | ---------------------------------------------------------------------------------------- |
| `DATABASE_URL`          | yes      | PostgreSQL. The schema is created/upgraded automatically at start.                       |
| `SESSION_SECRET`        | yes      | 32+ random characters. Changing it signs everyone out.                                   |
| `DATA_ENCRYPTION_KEY`   | yes\*    | 32+ random characters. Encrypts saved bank sessions. Changing it forces re-pasting cURL. |
| `ADMIN_PASSWORD`        | yes      | Platform admin sign-in.                                                                  |
| `ALLOWED_ORIGINS`       | proxy    | Public host(s) when a reverse proxy does not forward the host header.                    |
| `LINE_POLLER`           | no       | `off` disables the bank-chat reader on this instance.                                    |
| `WEBHOOK_ALLOW_PRIVATE` | no       | Test only. Allows webhooks to call internal addresses.                                   |
| `LOG_LEVEL`             | no       | `debug`/`info`/`warn`/`error`.                                                           |

The server validates this at boot and logs problems; a production boot **fails** if `DATABASE_URL`/`SESSION_SECRET` are missing.

## Before upgrading

1. **Back up the database** (`pg_dump`). Schema changes and data migrations run automatically on first start.
2. Deploy the new image/build and restart. Watch the logs for `env` warnings.
3. Check `/api/health` and the dashboard's "ตัวตรวจเงินเข้า" card.

## Backups

Daily `pg_dump` with off-host storage; test a restore regularly. The database holds balances and the ledger, which are the
source of truth for money owed to customers.

## Money not arriving? (poller troubleshooting)

The dashboard card and the amber banner explain themselves; the "รายละเอียดสำหรับผู้ดูแลระบบ" panel shows the poller state.

1. Logs should contain `poller started` (JSON: `"message":"poller started"`). If not, check `LINE_POLLER` and `DATABASE_URL`.
2. Status says the session was refused or expired → paste a fresh cURL on the receiver (valid about a week).
3. Status says it cannot decrypt the session → `DATA_ENCRYPTION_KEY` changed; paste again.
4. Run the pasted cURL from the server itself. A non-`"code":0` answer, a timeout or a block means the server's network or IP
   is the problem, not the app.
5. Check the server clock; messages older than the look-back are ignored.
6. After an outage use **ตรวจเงินเข้าย้อนหลัง** on the receiver. It only credits what was never credited.

## Security checklist

- Serve over HTTPS (terminate TLS at the proxy) and forward `Host`/`X-Forwarded-*`.
- Keep `WEBHOOK_ALLOW_PRIVATE` unset in production.
- Rotate `ADMIN_PASSWORD` and API keys when staff leave; revoke unused keys.
- Review `/admin/audit` regularly; consider an alert on `GET /api/health` returning 503.
