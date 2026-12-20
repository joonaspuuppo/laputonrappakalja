import path from "node:path"
import { fileURLToPath } from "node:url"
import { createApp } from "./app"

const port = Number(process.env.PORT ?? 3001)
// In production the bundle lives at dist/server.js and the client at dist/client.
const clientDir = path.join(path.dirname(fileURLToPath(import.meta.url)), "client")

const { httpServer, stop } = createApp({ clientDir })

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
