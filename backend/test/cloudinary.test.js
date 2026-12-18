import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Writable } from 'node:stream'
import { once } from 'node:events'
import { createCloudinaryMedia, mediaProvider } from '../src/competition/cloudinary-media.js'
import { createMediaRoutes } from '../src/competition/media.js'
import { createApp } from '../src/app.js'

const pixel = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAFUlEQVR4nGOUj9vyn4GBgYEJRIAwACCjAjQeRD+sAAAAAElFTkSuQmCC', 'base64')

test('Cloudinary adapter requests unique authenticated assets and safely deletes by public ID', async () => {
  const destroyed = []
  let options
  const sdk = { config() {}, uploader: {
    upload_stream(input, callback) {
      options = input
      return new Writable({ write(_data, _encoding, done) { done() },
        final(done) { callback(null, { public_id: input.public_id, secure_url: 'https://res.cloudinary.com/example/image/upload/test.png' }); done() } })
    },
    async destroy(id, settings) { destroyed.push([id, settings.type]); return { result: 'ok' } },
  } }
  const cloud = createCloudinaryMedia({}, sdk)
  const image = await cloud.put(pixel, { privateImage: true })
  assert.equal(image.deliveryType, 'authenticated')
  assert.equal(options.overwrite, false)
  assert.match(image.publicId, /^tournapro\/[a-f0-9-]+$/)
  await cloud.remove(image)
  assert.deepEqual(destroyed, [[image.publicId, 'authenticated']])
  const legacy = { read: async value => value }
  const provider = mediaProvider({ local: legacy, cloud, selected: 'cloudinary' })
  assert.equal(await provider.read('old-local-key.png'), 'old-local-key.png')
  await assert.rejects(cloud.put(Buffer.from('not a png')), /PNG/)
})

test('avatar HTTP uploads reject another user and replace only the previous owned asset', async t => {
  const owner = 'a'.repeat(24), other = 'b'.repeat(24)
  const resource = { _id: owner, avatarKey: 'legacy.png' }
  const removed = []
  const models = { User: {
    findOne: () => ({ lean: async () => resource }),
    async findOneAndUpdate(_filter, update) {
      const previous = { ...resource }
      Object.assign(resource, update.$set)
      for (const key of Object.keys(update.$unset)) delete resource[key]
      return previous
    },
  } }
  const storage = { async put() { return { provider: 'cloudinary', publicId: 'tournapro/new',
    secureUrl: 'https://res.cloudinary.com/example/image/upload/new.png', deliveryType: 'upload' } },
    async remove(image) { removed.push(image) } }
  const routes = createMediaRoutes({ models, database: { transaction: work => work({}) }, storage,
    authenticate(req, res, next) { req.auth = { user: { _id: req.get('X-Test-User') } }; next() } })
  const app = createApp({ config: {}, databaseReady: () => true, log: () => {}, mountRoutes: api => api.use(routes) })
  const server = app.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => new Promise(resolve => server.close(resolve)))
  const url = 'http://127.0.0.1:' + server.address().port + '/api/v1/users/' + owner + '/avatar'
  const upload = user => fetch(url, { method: 'PUT', headers: { 'Content-Type': 'image/png', 'X-Test-User': user }, body: pixel })
  assert.equal((await upload(other)).status, 403)
  assert.equal((await upload(owner)).status, 200)
  assert.equal(resource.avatarMedia.publicId, 'tournapro/new')
  assert.equal(resource.avatarKey, undefined)
  assert.deepEqual(removed, ['legacy.png'])
})
