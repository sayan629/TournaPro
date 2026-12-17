import { once } from 'node:events'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import mongoose from 'mongoose'
import { createApp } from '../src/app.js'
import { createTeamRoutes } from '../src/competition/teams.js'
import { teamModels } from '../src/competition/team-models.js'

test('team creation and updates enforce roles and owner permissions', async t => {
  const owner = 'a'.repeat(24), teamId = 'b'.repeat(24), outsider = 'c'.repeat(24)
  const user = { _id: owner, role: 'team_manager' }
  let team
  const model = {
    Team: {
      create: async ([data]) => [team = { ...data, _id: teamId, save: async () => team }],
      findOneAndUpdate: async () => team,
    },
    TeamMembership: { create: async () => [], exists: () => ({ session: async () => false }) },
  }
  const routes = createTeamRoutes({
    connection: { transaction: work => work({}) }, models: model,
    authenticate: (req, _res, next) => { req.auth = { user }; next() },
  })
  const app = createApp({ config: {}, databaseReady: () => true, log: () => {}, mountRoutes: api => api.use('/teams', routes) })
  const server = app.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => new Promise(resolve => server.close(resolve)))
  const call = (method, path, body) => fetch('http://127.0.0.1:' + server.address().port + '/api/v1/teams' + path,
    { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  const created = await call('POST', '', { name: 'Knights', sport: 'Cricket' })
  assert.equal(created.status, 201)
  assert.equal((await created.json()).data.owner, owner)
  assert.equal((await call('PATCH', '/' + teamId, { name: 'Kings' })).status, 200)
  user._id = outsider
  assert.equal((await call('PATCH', '/' + teamId, { name: 'Wrong' })).status, 403)
  user.role = 'player'
  assert.equal((await call('POST', '', { name: 'Wrong', sport: 'Cricket' })).status, 403)
})

test('Mongoose indexes make team membership and pending invitations unique', async () => {
  const connection = mongoose.createConnection()
  const { Team, TeamMembership, TeamInvitation } = await teamModels({
    models: {}, model(name, schema) {
      const model = connection.model(name, schema)
      model.createIndexes = async () => {}
      return model
    },
  })
  assert.ok(Team.schema.indexes().some(([key, options]) => key.nameKey === 1 && options.unique))
  assert.ok(TeamMembership.schema.indexes().some(([key, options]) => key.team === 1 && key.user === 1 && options.unique))
  assert.ok(TeamInvitation.schema.indexes().some(([, options]) => options.unique && options.partialFilterExpression.status === 'pending'))
  await connection.destroy()
})

test('team invitation decisions prevent unauthorized acceptance and duplicate membership', async t => {
  const owner = 'a'.repeat(24), teamId = 'b'.repeat(24), invited = 'c'.repeat(24), outsider = 'd'.repeat(24)
  const team = { _id: teamId, owner }
  const members = new Set()
  let current, sequence = 0
  const records = new Map()
  const model = {
    Team: { findOneAndUpdate: async () => team },
    User: { exists: () => ({ session: async () => true }) },
    TeamMembership: {
      exists: ({ user }) => ({ session: async () => members.has(user) }),
      create: async ([fields]) => { members.add(fields.user); return [fields] },
    },
    TeamInvitation: {
      async create([data]) {
        if ([...records.values()].some(item => item.user === data.user && item.status === 'pending')) {
          throw Object.assign(new Error('duplicate pending'), { code: 11000 })
        }
        const itemId = String(++sequence).padStart(24, '0')
        const item = { ...data, _id: itemId, status: 'pending', save: async () => item }
        records.set(itemId, item)
        return [item]
      },
      findOne: ({ _id }) => ({ session: async () => records.get(_id) }),
      async updateMany(filter, change) {
        for (const item of records.values()) if (item.user === filter.user && item.status === filter.status) item.status = change.status
      },
    },
  }
  const routes = createTeamRoutes({ connection: { transaction: work => work({}) }, models: model,
    authenticate: (req, _res, next) => { req.auth = { user: { _id: current, role: 'player' } }; next() } })
  const server = createApp({ config: {}, databaseReady: () => true, log: () => {},
    mountRoutes: api => api.use('/teams', routes) }).listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => new Promise(resolve => server.close(resolve)))
  const call = (path, body) => fetch('http://127.0.0.1:' + server.address().port + '/api/v1/teams/' + teamId + path,
    { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  current = owner
  const invitation = await call('/invitations', { userId: invited })
  assert.equal(invitation.status, 201)
  const { data: item } = await invitation.json()
  assert.equal((await call('/invitations', { userId: invited })).status, 409)
  current = outsider
  assert.equal((await call('/membership/' + item._id + '/decision', { status: 'accepted' })).status, 403)
  current = invited
  assert.equal((await call('/membership/' + item._id + '/decision', { status: 'accepted' })).status, 200)
  assert.equal((await call('/requests', {})).status, 409)
  current = outsider
  const request = await call('/requests', {})
  assert.equal(request.status, 201)
  const { data: pending } = await request.json()
  current = owner
  assert.equal((await call('/membership/' + pending._id + '/decision', { status: 'rejected' })).status, 200)
  assert.equal(records.get(pending._id).status, 'rejected')
})
