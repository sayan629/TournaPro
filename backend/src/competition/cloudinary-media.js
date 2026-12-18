import { randomUUID } from 'node:crypto'
import { v2 as cloudinary } from 'cloudinary'
import { validatePng, maxImageBytes } from './media-store.js'
import { fail } from './validation.js'

export function createCloudinaryMedia(config, client = cloudinary, request = fetch) {
  client.config({ cloud_name: config.cloudName, api_key: config.apiKey, api_secret: config.apiSecret, secure: true })

  async function remove(image) {
    if (!image || !image.publicId?.startsWith('tournapro/')) return
    const result = await client.uploader.destroy(image.publicId, {
      resource_type: 'image', type: image.deliveryType, invalidate: true,
    })
    if (!['ok', 'not found'].includes(result.result)) fail(502, 'STORAGE_ERROR', 'Image deletion did not complete.')
  }

  return {
    async put(bytes, { privateImage = false } = {}) {
      validatePng(bytes)
      const publicId = 'tournapro/' + randomUUID()
      const deliveryType = privateImage ? 'authenticated' : 'upload'
      try {
        const result = await new Promise((resolve, reject) => {
          const stream = client.uploader.upload_stream({
            public_id: publicId, resource_type: 'image', type: deliveryType,
            format: 'png', overwrite: false, timeout: 20_000,
          }, (error, result) => error ? reject(error) : resolve(result))
          stream.on('error', reject)
          stream.end(bytes)
        })
        const url = new URL(result.secure_url)
        if (result.public_id !== publicId || url.protocol !== 'https:' || url.hostname !== 'res.cloudinary.com') {
          throw new Error('Unexpected Cloudinary upload response')
        }
        return { provider: 'cloudinary', publicId, secureUrl: url.href, deliveryType }
      } catch {
        // The generated identifier belongs only to this request, even on a transport failure.
        await remove({ publicId, deliveryType }).catch(() => {})
        fail(502, 'STORAGE_ERROR', 'Image upload did not complete.')
      }
    },

    async read(image) {
      if (image.deliveryType === 'upload') return { redirect: image.secureUrl }
      const url = client.url(image.publicId, { type: 'authenticated', resource_type: 'image', secure: true, sign_url: true, format: 'png' })
      try {
        const response = await request(url, { signal: AbortSignal.timeout(15_000), redirect: 'error' })
        if (!response.ok || !response.headers.get('content-type')?.startsWith('image/png')) throw new Error()
        const size = Number(response.headers.get('content-length') || 0)
        if (size > maxImageBytes) throw new Error()
        const reader = response.body.getReader(), parts = []
        let total = 0
        while (true) {
          const { value, done } = await reader.read()
          if (done) break
          total += value.length
          if (total > maxImageBytes) { await reader.cancel(); throw new Error() }
          parts.push(Buffer.from(value))
        }
        return Buffer.concat(parts)
      } catch {
        fail(502, 'STORAGE_ERROR', 'Image retrieval did not complete.')
      }
    },
    remove,
  }
}

export function mediaProvider({ cloud, local, selected }) {
  return {
    canUpload: selected === 'cloudinary' ? Boolean(cloud) : selected === 'local' && Boolean(local),
    async put(bytes, options) {
      if (selected === 'cloudinary' && cloud) return cloud.put(bytes, options)
      if (selected === 'local' && local) return local.put(bytes)
      fail(503, 'STORAGE_UNAVAILABLE', 'Image storage is not configured.')
    },
    async read(image) {
      if (typeof image === 'string' && local) return local.read(image)
      if (image?.provider === 'cloudinary' && cloud) return cloud.read(image)
      fail(503, 'STORAGE_UNAVAILABLE', 'Image storage is not configured.')
    },
    async remove(image) {
      if (!image) return
      if (typeof image === 'string' && local) return local.remove(image)
      if (image?.provider === 'cloudinary' && cloud) return cloud.remove(image)
    },
  }
}
