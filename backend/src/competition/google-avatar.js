import { fail } from './validation.js'
import { maxImageBytes } from './media-store.js'

export function googleAvatarUrl(value) {
  try {
    const url = new URL(value)
    return url.protocol === 'https:' && !url.username && !url.password && !url.port &&
      /^lh[3-6]\.googleusercontent\.com$/.test(url.hostname) ? url.href : null
  } catch { return null }
}

export function avatarForUser(user) {
  return googleAvatarUrl(user.avatarUrl) ? '/api/v1/users/' + user._id + '/avatar' : user.avatarUrl
}

export async function readGoogleAvatar(value, request = fetch) {
  const url = googleAvatarUrl(value)
  if (!url) fail(404, 'NOT_FOUND', 'Image not found.')
  try {
    const response = await request(url, { signal: AbortSignal.timeout(8000), redirect: 'error' })
    const type = (response.headers.get('content-type') || '').split(';')[0]
    if (!response.ok || !['image/jpeg', 'image/png', 'image/webp'].includes(type) || Number(response.headers.get('content-length') || 0) > maxImageBytes) throw new Error()
    const reader = response.body.getReader(), parts = []
    let total = 0
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      total += value.length
      if (total > maxImageBytes) { await reader.cancel(); throw new Error() }
      parts.push(Buffer.from(value))
    }
    if (!total) throw new Error()
    return { type, bytes: Buffer.concat(parts) }
  } catch { fail(502, 'IMAGE_UNAVAILABLE', 'Profile image could not be retrieved.') }
}
