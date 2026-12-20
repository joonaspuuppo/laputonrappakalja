# Rappakalja

A web app for playing the board game Rappakalja without pens and paper slips. Players still use the physical cards; the board is optional. The full design is in [docs/SPEC.md](docs/SPEC.md).

## Stack

- **client/**: React + Vite front end, in TypeScript
- **server/**: Node + Express + Socket.IO. Rooms are kept in memory.
- **shared/**: protocol types and the scoring rules, used by both sides

## Development

Requires Node 22 or newer.

```sh
npm install
npm run dev        # server on :3001, client on http://localhost:5173
npm test           # unit and integration tests
npm run typecheck
npm run build      # builds dist/client and dist/server.js
npm start          # runs the production build on :3001 (or $PORT)
```

To try it with several players locally, open the app in a few browser windows (use private windows or different browsers, since each browser stores one player identity per room).

## Deployment

The app runs on Fly.io as a single always-on machine (see `fly.toml`). Pushing to the `production` branch runs the tests and deploys automatically through GitHub Actions (`.github/workflows/ci.yml`).

```sh
git push origin master:production   # deploy what's on master
```

### One-time setup

1. Create the Fly app (change the name in `fly.toml` if `laputonrappakalja` is taken):
   ```sh
   fly auth login
   fly apps create laputonrappakalja
   ```
2. Create a deploy token and store it as a GitHub secret:
   ```sh
   fly tokens create deploy -a laputonrappakalja      # copy the token it prints
   gh secret set FLY_API_TOKEN                 # paste the token
   ```
3. Push to `production`. The first deploy creates the machine.

Deploying restarts the server and clears any games in progress, so deploy when nobody is playing.
