---
title: Match-Up Screenshot Server
sdk: docker
app_port: 7860
pinned: false
---

# Match-Up screenshot server

Reads MLBB screenshots for the Match-Up app: ML ID verification (`/verifyMlId`),
season stats (`/readStats`) and favourite heroes (`/readFavoriteHeroes`).
Every endpoint needs a signed-in app user (Firebase ID token in `Authorization: Bearer ...`).

## Settings

| Name | Where | Value |
|---|---|---|
| `FIREBASE_SERVICE_ACCOUNT` | Space secret | The whole service account key JSON |
| `FIREBASE_DATABASE_URL` | optional | Defaults to the match-up database |
| `PORT` | optional | Defaults to 3000 locally, 7860 in Docker |

Locally, a key file at `server/serviceAccountKey.json` works instead of the secret.

`GET /` returns `{ ok: true, ready: true }` once the key is loaded.
