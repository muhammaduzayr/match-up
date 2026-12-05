# Match-Up screenshot server

Reads MLBB screenshots for the Match-Up app: ML ID verification (`/verifyMlId`),
season stats (`/readStats`) and favourite heroes (`/readFavoriteHeroes`).
Every endpoint needs a signed-in app user (Firebase ID token in `Authorization: Bearer ...`).

Hosted on Render (free web service) at https://matchup-server.onrender.com.
Render redeploys when the branch it watches is pushed.

## Render settings

| Setting | Value |
|---|---|
| Root Directory | `server` |
| Runtime | Node |
| Build Command | `npm ci` |
| Start Command | `npm start` |
| Environment variable `FIREBASE_SERVICE_ACCOUNT` | The whole service account key JSON |

Optional: `FIREBASE_DATABASE_URL` (defaults to the match-up database) and `PORT` (Render sets it; 3000 locally).

## Running locally

`npm start` in this folder. With no environment variable, the key is read from
`server/serviceAccountKey.json`, which git ignores.

`GET /` returns `{ ok: true, ready: true }` once the key is loaded.
Each request is logged to the terminal and to `requests.log` (also ignored by git).
