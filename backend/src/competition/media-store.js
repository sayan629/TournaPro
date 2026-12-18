import { randomUUID } from 'node:crypto'
import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { fail, invalid } from './validation.js'

const signature = Buffer.from('89504e470d0a1a0a', 'hex')
const crcTable = Array.from({ length: 256 }, (_, index) => {
  let crc = index
  for (let bit = 0; bit < 8; bit++) crc = crc & 1 ? 0xedb88320 ^ (crc >>> 1) : crc >>> 1
  return crc >>> 0
})

function crc32(bytes) {
  let crc = 0xffffffff
  for (const byte of bytes) crc = (crc >>> 8) ^ crcTable[(crc ^ byte) & 0xff]
  return (crc ^ 0xffffffff) >>> 0
}

export const maxImageBytes = 1024 * 1024
export function validatePng(bytes) {
  if (!Buffer.isBuffer(bytes) || bytes.length > maxImageBytes || bytes.length < 45 ||
      !bytes.subarray(0, 8).equals(signature) || bytes.readUInt32BE(8) !== 13 || bytes.toString('ascii', 12, 16) !== 'IHDR') {
    invalid('Upload a PNG image no larger than 1 MiB.')
  }
  const width = bytes.readUInt32BE(16), height = bytes.readUInt32BE(20)
  if (!width || !height || width > 2048 || height > 2048) invalid('PNG dimensions must be 1–2048 pixels per side.')
  let seenData = false
  for (let offset = 8; offset <= bytes.length - 12;) {
    const size = bytes.readUInt32BE(offset)
    const type = bytes.toString('ascii', offset + 4, offset + 8)
    const end = offset + 12 + size
    if (end > bytes.length || !/^[A-Za-z]{4}$/.test(type) ||
        crc32(bytes.subarray(offset + 4, end - 4)) !== bytes.readUInt32BE(end - 4) ||
        (type === 'IHDR' && offset !== 8)) break
    if (type === 'IDAT' && size) seenData = true
    if (type === 'IEND' && !size && end === bytes.length && seenData) return
    offset = end
  }
  invalid('The PNG file is incomplete or malformed.')
}

export function createLocalMedia(root) {
  const path = key => {
    if (!/^[a-f0-9-]{36}\.png$/.test(key)) throw new Error('Invalid storage key')
    return resolve(root, key)
  }
  return {
    async put(bytes) {
      validatePng(bytes)
      const key = randomUUID() + '.png'
      await mkdir(root, { recursive: true })
      await writeFile(path(key), bytes, { flag: 'wx', mode: 0o600 })
      return key
    },
    async read(key) {
      try { return await readFile(path(key)) }
      catch (error) {
        if (error.code === 'ENOENT') fail(404, 'NOT_FOUND', 'Image not found.')
        throw error
      }
    },
    async remove(key) {
      if (!key) return
      try { await unlink(path(key)) }
      catch (error) { if (error.code !== 'ENOENT') throw error }
    },
  }
}
