import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { request } from '../api'
import { Button, Card, Feedback } from '../components'

export function GoogleSignIn({ linking = false, registrationRole }) {
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  async function start() {
    setBusy(true)
    setError('')
    try {
      const { url, proof } = await request('/auth/google/start' + (registrationRole ? '?role=' + encodeURIComponent(registrationRole) : ''))
      sessionStorage.setItem('tournapro.googleProof', proof)
      sessionStorage.setItem('tournapro.googleLink', linking ? 'true' : 'false')
      window.location.assign(url)
    } catch (error) { setError(error.message); setBusy(false) }
  }
  return <div className="account-form"><Button type="button" disabled={busy} onClick={start}>{linking ? 'Link Google account' : 'Continue with Google'}</Button>{error && <Feedback error>{error}</Feedback>}</div>
}

export function GoogleCallback({ session }) {
  const [error, setError] = useState(() => {
    const params = new URLSearchParams(window.location.search)
    return params.get('error') || !params.get('code') || !params.get('state') || !sessionStorage.getItem('tournapro.googleProof')
      ? 'Google sign-in expired or was cancelled. Please try again.' : ''
  })
  const started = useRef(false)
  const navigate = useNavigate()
  useEffect(() => {
    if (started.current) return
    started.current = true
    const params = new URLSearchParams(window.location.search)
    const linking = sessionStorage.getItem('tournapro.googleLink') === 'true'
    const proof = sessionStorage.getItem('tournapro.googleProof')
    sessionStorage.removeItem('tournapro.googleProof')
    sessionStorage.removeItem('tournapro.googleLink')
    window.history.replaceState(null, '', '/auth/google/callback')
    if (params.get('error') || !params.get('code') || !params.get('state') || !proof) return
    session.completeGoogle({ code: params.get('code'), state: params.get('state'), proof }, linking)
      .then(() => navigate('/dashboard', { replace: true }))
      .catch(error => setError(error.message))
  }, [session, navigate])
  return <div className="account-theme auth-screen"><main className="auth-main"><Card className="auth-card"><h1>Google sign-in</h1>{error ? <><Feedback error>{error}</Feedback><p>Existing accounts can sign in with their password and link Google in Settings.</p><Link to="/login">Return to sign in</Link></> : <p role="status">Completing secure Google sign-in…</p>}</Card></main></div>
}
