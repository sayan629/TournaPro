import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createNoticeWriter } from '../src/realtime/notifications.js'

test('notifications persist only in scope and deduplicate the owner, applicant and pair partner', async () => {
  const session = {}
  const writes = []
  const scope = []
  const models = {
    Tournament: { findById: () => ({ session: actual => {
      assert.equal(actual, session)
      return { lean: async () => ({ owner: 'owner' }) }
    } }) },
    TournamentRegistration: { find: filter => {
      scope.push(filter)
      return { session: () => ({ lean: async () => [{ applicant: 'owner', participantUsers: ['owner', 'partner'] }] }) }
    } },
    Notification: { async insertMany(items, options) { assert.equal(options.session, session); writes.push(...items) } },
  }
  const notify = createNoticeWriter(models)
  assert.deepEqual(await notify({ type: 'match.score', tournament: 'cup' }, session), [])
  assert.deepEqual(await notify({ type: 'registration.changed', tournament: 'cup', registration: 'entry' }, session), ['owner', 'partner'])
  assert.deepEqual(scope, [{ _id: 'entry', tournament: 'cup' }])
  assert.deepEqual(writes.map(item => item.recipient), ['owner', 'partner'])
  await notify({ type: 'fixtures.published', tournament: 'cup' }, session)
  assert.deepEqual(scope[1], { tournament: 'cup', status: 'approved' })
})
