export const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || '/api/v1').replace(/\/$/, '')
export async function apiRequest(path, { body, ...options } = {}) {
 const response = await fetch(`${API_BASE_URL}/${path.replace(/^\//, '')}`, { ...options, headers: { ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}), ...options.headers }, ...(body !== undefined ? { body: JSON.stringify(body) } : {}) })
 const data = response.status === 204 ? null : await response.json()
 if (!response.ok) throw new Error(data?.message || `Request failed (${response.status})`)
 return data
}
