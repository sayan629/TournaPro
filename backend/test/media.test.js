import assert from 'node:assert/strict'
import { test } from 'node:test'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createLocalMedia, validatePng } from '../src/competition/media-store.js'
import { readConfig } from '../src/config.js'

test('local storage accepts a PNG and rejects oversized dimensions or incomplete data', async t => {
  const pixel = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAFUlEQVR4nGOUj9vyn4GBgYEJRIAwACCjAjQeRD+sAAAAAElFTkSuQmCC', 'base64')
  const root = await mkdtemp(join(tmpdir(), 'tournapro-media-'))
  t.after(() => rm(root, { recursive: true }))
  const storage = createLocalMedia(root)
  const key = await storage.put(pixel)
  assert.deepEqual(await storage.read(key), pixel)
  await storage.remove(key)
  await assert.rejects(storage.read(key), /Image not found/)
  assert.throws(() => validatePng(pixel.subarray(0, 36)), /PNG/)
  const invalid = Buffer.from(pixel)
  invalid.writeUInt32BE(2049, 16)
  assert.throws(() => validatePng(invalid), /dimensions/)
})

test('local media stays disabled with Atlas or a non-loopback listener', () => {
  assert.equal(readConfig({ LOCAL_MEDIA: 'true' }).localMedia, true)
  assert.equal(readConfig({ LOCAL_MEDIA: 'true', MONGODB_URI: 'mongodb+srv://example.mongodb.net/test' }).localMedia, false)
  assert.equal(readConfig({ LOCAL_MEDIA: 'true', HOST: '0.0.0.0' }).localMedia, false)
})

test('PNG validation rejects a corrupt chunk checksum', () => {
  const pixel = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAFUlEQVR4nGOUj9vyn4GBgYEJRIAwACCjAjQeRD+sAAAAAElFTkSuQmCC', 'base64')
  pixel[45] ^= 1
  assert.throws(() => validatePng(pixel), /malformed/)
})
