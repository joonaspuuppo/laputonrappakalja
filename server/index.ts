import path from "node:path"
import { fileURLToPath } from "node:url"
import { createApp } from "./app"

const port = Number(process.env.PORT ?? 3001)
// In production the bundle lives at dist/server.js and the client at dist/client.
const clientDir = path.join(path.dirname(fileURLToPath(import.meta.url)), "client")

// Dev-only debug tools: enabled by `npm run dev` (which passes --debug), never in production.
const debug = process.argv.includes("--debug")
const { httpServer, stop } = createApp({ clientDir, debug })

httpServer.listen(port, () => {
  console.log(`Rappakalja server listening on port ${port}`)
})

const shutdown = () => {
  stop()
  httpServer.close(() => process.exit(0))
  setTimeout(() => process.exit(0), 5000).unref()
}
process.on("SIGTERM", shutdown)
process.on("SIGINT", shutdown)
