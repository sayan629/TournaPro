import { useEffect, useState } from 'react'
import { request, sessionKey } from '../api'

export function accountView(user) {
  return { ...user, name: user.fullName, role: user.role === 'team_manager' ? 'manager' : user.role, avatar: user.avatarUrl }
}

export function useSession() {
  const [token, setToken] = useState(() => sessionStorage.getItem(sessionKey))
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(Boolean(token))
  const [error, setError] = useState('')
  useEffect(() => {
    const expired = () => { setToken(null); setUser(null); setLoading(false); setError('Your session expired. Please sign in again.') }
    window.addEventListener('tournapro:expired', expired)
    return () => window.removeEventListener('tournapro:expired', expired)
  }, [])
  useEffect(() => {
    if (!token) return
    const controller = new AbortController()
    request('/auth/me', { token, signal: controller.signal }).then(({ user }) => {
      setUser(accountView(user))
      setError('')
    }).catch(error => {
      if (!controller.signal.aborted) {
        if (error.status === 403) { sessionStorage.removeItem(sessionKey); setToken(null); setUser(null) }
        setError(error.message)
      }
    }).finally(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => controller.abort()
  }, [token])

  useEffect(() => {
    if (!token) return
    try {
      const encoded = token.split('.')[1].replaceAll('-', '+').replaceAll('_', '/')
      const { exp } = JSON.parse(atob(encoded))
      if (!Number.isFinite(exp)) return
      const timer = window.setTimeout(() => {
        if (sessionStorage.getItem(sessionKey) !== token) return
        sessionStorage.removeItem(sessionKey)
        window.dispatchEvent(new Event('tournapro:expired'))
      }, Math.max(0, exp * 1000 - Date.now()))
      return () => window.clearTimeout(timer)
    } catch { /* The backend validates malformed credentials during restoration. */ }
  }, [token])

  async function signIn({ email, password, name, role }, registration) {
    if (registration) await request('/auth/register', { method: 'POST', body: { email, password, fullName: name, role } })
    const result = await request('/auth/login', { method: 'POST', body: { email, password } })
    sessionStorage.setItem(sessionKey, result.accessToken)
    setUser(accountView(result.user))
    setToken(result.accessToken)
    setError('')
  }

  async function completeGoogle(body, linking) {
    const result = await request('/auth/google/complete', { method: 'POST', body, token: linking ? token : undefined })
    sessionStorage.setItem(sessionKey, result.accessToken)
    setUser(accountView(result.user))
    setToken(result.accessToken)
    setError('')
  }

  async function signOut() {
    try { if (token) await request('/auth/logout', { method: 'POST', token }) }
    catch (error) { setError('Local session ended. Server logout failed: ' + error.message) }
    finally {
      sessionStorage.removeItem(sessionKey)
      setToken(null)
      setUser(null)
    }
  }
  function clearSession() {
    sessionStorage.removeItem(sessionKey)
    setToken(null)
    setUser(null)
    setError('')
  }
  return { token, user, loading, error, signIn, signOut, clearSession, setUser, completeGoogle }
}
