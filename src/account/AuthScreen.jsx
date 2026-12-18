import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { Button, Card, Feedback, Input } from '../components'

import { roles } from './roles'
import { GoogleSignIn } from './GoogleSignIn'
import { AuthBrand } from './AuthBrand'
import './auth-neon.css'

const copy = {
  login: ['Sign in to TournaPro', 'Access your tournaments, teams, and live match controls.', 'Sign in'],
  register: ['Create your TournaPro account', 'Every tournament. One platform.', 'Create account'],
  forgot: ['Reset your password', 'Enter your account email to preview a reset request.', 'Send reset link'],
  reset: ['Choose a new password', 'Preview the password reset form.', 'Reset password'],
}

export function AuthScreen({ mode, onSignIn, onRequestReset, onReset, live = false, sessionError }) {
  const navigate = useNavigate()
  const { state, search } = useLocation()
  const [errors, setErrors] = useState({})
  const [visible, setVisible] = useState(false)
  const [sent, setSent] = useState(false)
  const [busy, setBusy] = useState(false)
  const [serverMessage, setServerMessage] = useState('')
  const [role, setRole] = useState('player')
  const [title, description, action] = copy[mode]
  const registration = mode === 'register'
  const login = mode === 'login'
  const reset = mode === 'reset'

  async function submit(event) {
    event.preventDefault()
    const form = event.currentTarget
    const fields = new FormData(form)
    const value = key => String(fields.get(key) ?? '').trim()
    const password = String(fields.get('password') ?? '')
    const problems = {}
    if (registration && !value('name')) problems.name = 'Enter your full name.'
    if (!reset && (!value('email') || form.elements.email.validity.typeMismatch)) problems.email = 'Enter a valid email address.'
    const minimum = live && login ? 1 : 6
    if (mode !== 'forgot' && Array.from(password).length < minimum) problems.password = 'Use at least ' + minimum + ' characters.'
    if (live && mode !== 'forgot' && (new TextEncoder().encode(password).length > 72 || password.includes('\0'))) problems.password = 'Use no more than 72 UTF-8 bytes and no null characters.'
    if (live && reset && !value('token')) problems.token = 'Enter your reset token.'
    if ((registration || reset) && password !== fields.get('confirm')) problems.confirm = 'Passwords must match.'
    setErrors(problems)
    const firstError = Object.keys(problems)[0]
    if (firstError) {
      form.elements.namedItem(firstError)?.focus()
      return
    }
    if (live) {
      setBusy(true)
      setServerMessage('')
      try {
        if (mode === 'forgot') {
          const result = await onRequestReset(value('email'))
          setServerMessage(result.message)
          setSent(true)
        } else if (reset) {
          const result = await onReset(value('token'), password)
          setServerMessage(result.message)
          setSent(true)
        } else {
          await onSignIn({ email: value('email'), name: value('name'), password, ...(registration && { role: role === 'manager' ? 'team_manager' : role }) }, registration)
          const slug = state?.registrationSlug
          navigate(typeof slug === 'string' && /^[a-z0-9-]+$/.test(slug) ? '/tournaments/' + slug + '/register' : '/dashboard')
        }
      } catch (error) { setServerMessage(error.message) }
      finally { setBusy(false) }
      return
    }
    if (mode === 'forgot') {
      onRequestReset()
      setSent(true)
      return
    }
    if (reset) {
      setSent(true)
      return
    }
    const email = value('email')
    if (onSignIn({ email, name: value('name') || email.split('@')[0], role }) === false) {
      setErrors({ email: 'This demo account is suspended.' })
      form.elements.email.focus()
      return
    }
    const slug = state?.registrationSlug
    navigate(typeof slug === 'string' && /^[a-z0-9-]+$/.test(slug) ?
      '/tournaments/' + slug + '/register' : '/dashboard')
  }

  function field(name, label, props = {}) {
    const message = errors[name]
    return (
      <div className="account-field">
        <Input id={name} name={name} label={label} aria-invalid={Boolean(message)}
          aria-describedby={message ? name + '-error' : undefined} required {...props} />
        {message && <p id={name + '-error'} className="field-error" role="alert">{message}</p>}
      </div>
    )
  }

  return (
    <div className={'account-theme auth-screen' + (login || registration ? ' auth-screen--neon' : '')}>
      <a className="skip" href="#main">Skip to content</a>
      {(login || registration) && <AuthBrand />}
      <main id="main" tabIndex={-1} className="auth-main">
        <Card className="auth-card">
          <div className="auth-heading">
            <Link to="/" aria-label="TournaPro workspace"><img className="animate-float" src="/logo.png" alt="" width="60" height="40" /></Link>
            <h1>{login ? 'Welcome back' : registration ? 'Create your account' : title}</h1>
            <p>{login ? description : live && mode === 'forgot' ? 'Request a password reset for your account.' : live && reset ? 'Enter your reset token and choose a new password.' : description}</p>
          </div>
          {login && state?.accountDeleted && <Feedback>Your account has been deleted.</Feedback>}
          {!live && (login || registration) && <div className="demo-note">Demo only. Use fictional account details.</div>}
          {live && registration && <div>
            <label className="field">Account type
            <select aria-describedby="account-type-help" value={role} onChange={event => setRole(event.target.value)}>
              <option value="player">Player / Participant</option>
              <option value="manager">Team Manager</option>
              <option value="organizer">Tournament Organizer</option>
            </select>
            </label>
            <small id="account-type-help">Choose how you want to use TournaPro. Administrators are assigned separately.</small>
          </div>}
          {live && (login || registration) && <><div className="auth-google"><GoogleSignIn registrationRole={registration ? (role === 'manager' ? 'team_manager' : role) : undefined} /></div><p className="auth-footer auth-divider"><span>{login ? 'Or use your email' : 'Or register with email'}</span></p></>}
          {sent ? (
            <div className="account-confirmation">
              <Feedback>{live ? serverMessage : reset ? 'Demo password reset complete.' : 'Demo reset request complete. No email was sent.'}</Feedback>
              {!reset && <Link to="/reset-password">{live ? "I have a reset token" : "Open demo reset form"}</Link>}
            </div>
          ) : (
            <form noValidate onSubmit={submit} className="account-form">
              {registration && field('name', 'Full name', { autoComplete: 'name', placeholder: 'Elena Rostova', maxLength: 80 })}
              {!reset && field('email', 'Email address', { type: 'email', autoComplete: 'email', placeholder: 'you@example.com', maxLength: 254 })}
              {!live && (registration || login) && (
                <label className="field">
                  {registration ? 'Account type' : 'Demo role'}
                  <select value={role} onChange={event => setRole(event.target.value)}>
                    {Object.entries(roles).filter(([key]) => !registration || key !== 'admin').map(([key, label]) =>
                      <option key={key} value={key}>{label}</option>
                    )}
                  </select>
                </label>
              )}
              {live && reset && field('token', 'Reset token', { defaultValue: new URLSearchParams(search).get('token') || '' })}
              {mode !== 'forgot' && (
                <div className={registration || reset ? 'password-grid' : ''}>
                  <div>
                    {login && <Link className="forgot-link" to="/forgot-password">Forgot password?</Link>}
                    <div className={login ? 'password-field' : ''}>
                      {field('password', 'Password', { type: visible ? 'text' : 'password', autoComplete: login ? 'current-password' : 'new-password', placeholder: login ? 'Your password' : 'Min. 6 characters' })}
                      {login && <button type="button" className="password-toggle animate-pop" aria-pressed={visible}
                        onClick={() => setVisible(!visible)}>{visible ? 'Hide' : 'Show'}</button>}
                    </div>
                  </div>
                  {(registration || reset) && field('confirm', 'Confirm password', { type: 'password', autoComplete: 'new-password', placeholder: 'Repeat password' })}
                </div>
              )}
              {(serverMessage || sessionError) && <Feedback error>{serverMessage || sessionError}</Feedback>}<Button type="submit" disabled={busy}>{busy ? "Please wait..." : action}</Button>
            </form>
          )}
          <p className="auth-footer">{login ? <>New to TournaPro? <Link to="/register" state={state}>Create an account</Link></>
            : registration ? <>Already have an account? <Link to="/login" state={state}>Sign in</Link></>
              : <Link to="/login">← Back to sign in</Link>}</p>
        </Card>
      </main>
    </div>
  )
}
