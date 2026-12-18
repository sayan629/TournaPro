import { useConfirm } from '../premium/confirmContext'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Button, Card, Feedback, Input } from '../components'
import { request } from '../api'
import { Resource } from './resource'
import { useResource } from './useResource'

export function JoinTournament({ session }) {
  const google = session.user.authMethod === 'google'
  const [code, setCode] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const navigate = useNavigate()
  const accessible = useResource(google ? '/tournament-access/mine' : null, session.token)
  async function join(event) {
    event.preventDefault()
    setBusy(true); setError('')
    try {
      const result = await request('/tournament-access/redeem', { method: 'POST', token: session.token, body: { code } })
      accessible.reload()
      navigate('/tournaments/' + result.slug)
    } catch (error) { setError(error.message) }
    finally { setBusy(false) }
  }
  return <Card><h2>Join Tournament</h2><p>Enter the four-digit code shared by your organizer.</p>
    {google ? <><form className="account-form" onSubmit={join}><Input id="tournament-access-code" label="Tournament code" value={code} onChange={e => setCode(e.target.value.replace(/\D/g, '').slice(0, 4))} inputMode="numeric" pattern="[0-9]{4}" maxLength={4} required placeholder="0000" /><Button disabled={busy || code.length !== 4}>Join tournament</Button>{error && <Feedback error>{error}</Feedback>}</form>
      <h3>Accessible tournaments</h3><Resource result={accessible}>{data => data.items.length ? <ul className="detail-participants">{data.items.map(event => <li key={event._id}><Link to={'/tournaments/' + event.slug}>{event.name}</Link> · {event.sport}</li>)}</ul> : <p>No redeemed tournaments yet.</p>}</Resource></> : <p>Google sign-in is required to redeem a code. <Link to="/settings">Link your Google account</Link> or <Link to="/login">sign in with Google</Link>.</p>}
  </Card>
}

export function TournamentCode({ event, token }) {
  const confirm = useConfirm()
  const base = '/tournaments/' + event._id + '/access-code'
  const result = useResource(base, token)
  const [message, setMessage] = useState(''), [error, setError] = useState(''), [busy, setBusy] = useState(false)
  async function change(action) {
    if (!await confirm(action === 'revoke' ? 'Revoke the code and its access grants?' : 'Generate a new code? Existing code grants will be revoked.')) return
    setBusy(true); setError(''); setMessage('')
    try { await request(base, { method: 'POST', token, body: { action } }); result.reload(); setMessage('Tournament code updated.') }
    catch (error) { setError(error.message) }
    finally { setBusy(false) }
  }
  return <Card><h2>Tournament access code</h2><p>Share this tournament-wide code with players. Private tournament access is tied to verified Google accounts.</p>
    <Resource result={result}>{data => <><p>Status: {data.status}</p>{data.code && <div className="account-actions"><strong className="access-code" style={{ fontSize: '2rem', letterSpacing: '.2em' }}>{data.code}</strong><Button secondary onClick={async () => { try { await navigator.clipboard.writeText(data.code); setMessage('Code copied.') } catch { setMessage('Select and copy the code displayed above.') } }}>Copy code</Button><Button secondary disabled={busy} onClick={() => change('revoke')}>Revoke code</Button></div>}
      {['upcoming','registration_open','registration_closed','ongoing'].includes(event.status) && <Button disabled={busy} onClick={() => change('regenerate')}>{data.code ? 'Regenerate code' : 'Generate code'}</Button>}</>}</Resource>
    {error && <Feedback error>{error}</Feedback>}{message && <Feedback>{message}</Feedback>}
  </Card>
}
