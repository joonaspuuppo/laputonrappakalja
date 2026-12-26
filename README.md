# Rappakalja

A web app for playing the board game Rappakalja without pens and paper slips. Players use the physical cards or an optional built-in word list; the board is optional. The full design is in [docs/SPEC.md](docs/SPEC.md).

## Stack

- **client/**: React + Vite front end, in TypeScript
- **server/**: Node + Express + Socket.IO. Rooms are kept in memory.
- **shared/**: protocol types and the scoring rules, used by both sides

The word list in [server/words.json](server/words.json) is selected and adapted from [Wikisanakirja](https://fi.wiktionary.org) and licensed under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).

## Development

Requires Node 22 or newer.

```sh
npm install
npm run dev        # server on :3001, client on http://localhost:5173
npm run dev:lan    # same, but reachable from phones on the same Wi-Fi
npm test           # unit and integration tests
npm run typecheck
npm run build      # builds dist/client and dist/server.js
npm start          # runs the production build on :3001 (or $PORT)
```

### Debug tools (development only)

`npm run dev` shows a 🐞 button in the bottom-left corner. It opens a debug menu where you can:

- **Load a scenario:** a room with 5 simulated players in a predefined state, such as mid-round, the scoring screen, round end, a winner or game over. Scenarios are defined in [server/debug/scenarios.ts](server/debug/scenarios.ts) and built by playing real game actions, so they stay valid when the rules change.
- **Play as another player:** switch this tab to any player in the room, or press "Tab" to open that player in a new browser tab.
- **Replay the points animation** for the latest round.

In development, every browser tab is its own player, because identities are kept in sessionStorage instead of localStorage. Open a few tabs to play a whole table on one machine.

None of this reaches production. The menu is left out of the production build, and the server only accepts debug events when started with `--debug` (only `npm run dev` passes it) and `NODE_ENV` isn't `production`.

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
