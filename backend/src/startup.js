import { once } from 'node:events'
import { createApp } from './app.js'
import { readAuthConfig, readConfig } from './config.js'
import { openDatabase } from './database.js'
import { createAuth } from './auth.js'
import { authModels, mongoAuthStore } from './auth-models.js'
import { teamModels } from './competition/team-models.js'
import { createTeamRoutes } from './competition/teams.js'
import { tournamentModel } from './competition/tournament-model.js'
import { createTournamentRoutes } from './competition/tournaments.js'

async function createRoutes(database, config) {
  const auth = await createAuth({ config: config.auth, store: await mongoAuthStore(database) })
  const models = { ...authModels(database), ...await teamModels(database), Tournament: await tournamentModel(database) }
  return api => {
    api.use('/auth', auth.router)
    api.use('/tournaments', createTournamentRoutes({ Tournament: models.Tournament, authenticate: auth.authenticate }))
    api.use('/teams', createTeamRoutes({ connection: database, models, authenticate: auth.authenticate }))
  }
}

export async function startServer(config, { connect = openDatabase, routes = createRoutes, log = entry => console.log(JSON.stringify(entry)) } = {}) {
  const database = await connect(config.mongoUri)
  database.on('error', error => log({ event: 'database_error', type: error.name }))
  try {
    const mountRoutes = await routes(database, config)
    const app = createApp({ config, databaseReady: () => database.readyState === 1, mountRoutes, log })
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
    const config = { ...readConfig(), auth: readAuthConfig() }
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
