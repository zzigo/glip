# glip-api

Sign-in for glip.zztt.org. Same Logto tenant as syno, same PostgreSQL database `syno`,
so one account and the same SCO grant work on both sites. Each site keeps its own
host-only cookie (`glip_session` here, `syno_session` on syno.zztt.org).

Caddy on glip.zztt.org sends `/auth/*` here, and asks `/auth/check?pod=sco` before
serving `/private/samples/timpani/` from `/opt/syno/timpani-bank`.

Logto application **glip**, Traditional Web, App ID `vp0hksj694xq988whjls6`.
Redirects `https://glip.zztt.org/auth/callback`, `http://localhost:5174/auth/callback`
and `http://127.0.0.1:5174/auth/callback`. Sign-out returns to `/status`.
The App secret stays in the console and in `.env` (mode 600, never committed).

## Routes

| Route | What |
|-------|------|
| `GET /auth/sign-in?return=/status` | redirects to Logto (PKCE + state) |
| `GET /auth/callback` | creates or updates the shared user, sets `glip_session` |
| `POST /auth/sign-out` | ends this site's session and the Logto session |
| `GET /auth/me` | `{user, pods}` for the status page |
| `GET /auth/check?pod=sco` | 200 / 401 / 403, for Caddy `forward_auth` |

## Environment

`.env` next to `package.json` (mode 600, never committed). `DATABASE_URL` and
`SYNO_SYSOP_SUB` are the same as syno-api. The Logto client is the Traditional Web
app **glip**, not **syno**. If a value contains `#`, quote it: Node's `--env-file`
treats an unquoted `#` as a comment.

```
PORT=4392
PUBLIC_ORIGIN=https://glip.zztt.org
LOGTO_ISSUER_URL=https://logto.zztt.org/oidc
LOGTO_GLIP_CLIENT_ID=…
LOGTO_GLIP_CLIENT_SECRET=…
DATABASE_URL=postgres://syno:…@127.0.0.1:5432/syno
SYNO_SYSOP_SUB=…
```

Locally, Vite on port 5174 proxies `/auth` to `127.0.0.1:4392`. Local timpani still
come from `/local-timpani/` without a session.

Production Caddy, in `glip.zztt.org`, before the frontend catch-all:

```
handle /auth/* {
	reverse_proxy 127.0.0.1:4392
}
handle_path /private/samples/timpani/* {
	forward_auth 127.0.0.1:4392 {
		uri /auth/check?pod=sco
	}
	header Cache-Control "private, max-age=3600"
	root * /opt/syno/timpani-bank
	file_server
}
```

Deployed files: `/opt/glip-api` (PM2 `glip-auth`, port 4392, `.env` mode 600).
The Rust search API keeps the systemd name `glip-api`.
