import { once } from 'node:events'
import { createApp } from './app.js'
import { readConfig } from './config.js'
import { openDatabase } from './database.js'

export async function startServer(config, { connect = openDatabase, log = entry => console.log(JSON.stringify(entry)) } = {}) {
  const database = await connect(config.mongoUri)
  database.on('error', error => log({ event: 'database_error', type: error.name }))
  try {
    const app = createApp({ config, databaseReady: () => database.readyState === 1, log })
    const server = app.listen(config.port, config.host)
    await once(server, 'listening')
    return {
      server,
      async close() {
        try {
          await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()))
        } finally {
          await database.close()
        }
      },
    }
  } catch (error) {
    await database.close()
    throw error
  }
}

export async function main() {
  try {
    const config = readConfig()
    const running = await startServer(config)
    console.log(JSON.stringify({ event: 'server_started', host: config.host, port: config.port }))
    let stopping = false
    async function stop() {
      if (stopping) return
      stopping = true
      const deadline = setTimeout(() => running.server.closeAllConnections(), 10_000)
      deadline.unref()
      try { await running.close() }
      catch { process.exitCode = 1 }
      finally { clearTimeout(deadline) }
    }
    process.once('SIGINT', stop)
    process.once('SIGTERM', stop)
  } catch (error) {
    console.error(JSON.stringify({ event: 'startup_failed', type: error.name,
      detail: 'Check environment configuration, database availability, and listen address.' }))
    process.exitCode = 1
  }
}
