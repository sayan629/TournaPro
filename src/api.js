export const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || '/api/v1').replace(/\/$/, '')
// Media endpoints returned by the API are rooted at the backend host.
export function resolveMediaUrl(value, apiBase = API_BASE_URL) {
  if (!value || !value.startsWith('/api/v1/') || !/^https?:\/\//i.test(apiBase)) return value
  return new URL(value, apiBase).href
}

export const demoMode = import.meta.env.DEV && (import.meta.env.MODE === 'test' || import.meta.env.VITE_DEMO_MODE === 'true')
export const sessionKey = 'tournapro.accessToken'

export class ApiError extends Error {
  constructor(message, status, code) {
    super(message)
    this.status = status
    this.code = code
  }
}

export async function apiRequest(path, { body, token, ...options } = {}) {
  const response = await fetch(`${API_BASE_URL}/${path.replace(/^\//, '')}`, {
    ...options,
    headers: {
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: 'Bearer ' + token } : {}),
      ...options.headers,
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  })
  const data = response.status === 204 ? null : await response.json().catch(() => null)
  if (!response.ok) {
    if ((response.status === 401 || data?.error?.code === 'INACTIVE_ACCOUNT') && token && sessionStorage.getItem(sessionKey) === token) {
      sessionStorage.removeItem(sessionKey)
      window.dispatchEvent(new Event('tournapro:expired'))
    }
    const details = Array.isArray(data?.error?.details) ? data.error.details.map(item => item.message).filter(Boolean).join(' ') : ''
    throw new ApiError(details || data?.error?.message || `Request failed (${response.status})`, response.status, data?.error?.code)
  }
  if (response.status !== 204 && !data) throw new Error('The server returned an invalid response.')
  return data
}

export async function request(path, options) {
  return (await apiRequest(path, options))?.data
}
