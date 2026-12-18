import { useEffect, useState } from 'react'
import { GoogleSignIn } from '../account/GoogleSignIn'
import { Link, useNavigate } from 'react-router-dom'
import { Button, Card, Feedback, Input } from '../components'
import { request, resolveMediaUrl } from '../api'
import { accountView } from '../account/session'
import { uploadImage, validateImage } from './media'

export function ImagePicker({ file, setFile, current, error, setError }) {
  const [preview, setPreview] = useState('')
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview) }, [preview])
  return <>{(file ? preview : current) && <img className="avatar" src={file ? preview : resolveMediaUrl(current)} alt="Image preview" />}
    <Input id="media-file" label="Choose PNG (1 MiB maximum)" type="file" accept="image/png" onChange={e => {
      const next = e.target.files[0]
      if (!next) return
      try { validateImage(next); setPreview(URL.createObjectURL(next)); setFile(next); setError('') } catch (error) { setError(error.message); setFile(null); setPreview('') }
    }} />{error && <Feedback error>{error}</Feedback>}</>
}

export function LiveProfileEdit({ session }) {
  const { user, token, setUser } = session
  const [file, setFile] = useState(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [progress, setProgress] = useState(null)
  const [busy, setBusy] = useState(false)
  async function submit(event) {
    event.preventDefault()
    const fields = new FormData(event.currentTarget)
    setBusy(true); setError(''); setNotice('')
    try {
      const result = await request('/auth/me', { method: 'PATCH', token, body: { fullName: fields.get('name'), location: fields.get('location'), bio: fields.get('bio') } })
      setUser(accountView(result.user))
      if (file) {
        let image
        try { image = await uploadImage('/users/' + user.id + '/avatar', file, token, setProgress) }
        catch (error) { throw new Error('Profile fields saved. Image upload failed: ' + error.message) }
        setUser(current => ({ ...current, avatar: image.url, avatarUrl: image.url }))
        setFile(null)
      }
      setNotice('Profile saved.')
    } catch (error) { setError(error.message) }
    finally { setBusy(false); setProgress(null) }
  }
  return <div className="account-page"><h1>Edit profile</h1><Card><form className="account-form" onSubmit={submit}>
      <ImagePicker file={file} setFile={setFile} current={user.avatar} setError={setError} />
      <Input id="profile-name" name="name" label="Full name" defaultValue={user.name} minLength={2} maxLength={100} required />
      <Input id="profile-location" name="location" label="Location" defaultValue={user.location} maxLength={100} />
      <label className="field">Bio<textarea name="bio" rows={4} maxLength={300} defaultValue={user.bio} /></label>
      {progress !== null && <progress max="100" value={progress} aria-label="Upload progress" />}
      {error && <Feedback error>{error}</Feedback>}{notice && <Feedback>{notice}</Feedback>}
      <div className="account-actions"><Button disabled={busy}>Save profile</Button><Link to="/profile">Back to profile</Link></div></form></Card></div>
}

export function LiveSettings({ session }) {
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  async function save(event) {
    event.preventDefault()
    const updates = new FormData(event.currentTarget).has('updates')
    setBusy(true); setError(''); setNotice('')
    try {
      const data = await request('/auth/me', { method: 'PATCH', token: session.token, body: { updates } })
      session.setUser(accountView(data.user)); setNotice('Preferences saved.')
    } catch (error) { setError(error.message) }
    finally { setBusy(false) }
  }
  return <div className="account-page"><h1>Account settings</h1><Card><h2>Account details</h2><p>{session.user.email}</p>{session.user.authMethod === 'google' ? <p>Signed in with Google</p> : <GoogleSignIn linking />}<Link to="/forgot-password">Request password reset</Link></Card><Card><form className="account-form" onSubmit={save}><label className="account-checkbox"><input type="checkbox" name="updates" defaultChecked={session.user.updates} /> Show tournament updates</label><Button disabled={busy}>Save preferences</Button>{notice && <Feedback>{notice}</Feedback>}{error && <Feedback error>{error}</Feedback>}</form></Card><DeleteAccount session={session} /></div>
}

function DeleteAccount({ session }) {
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const [confirmation, setConfirmation] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const google = session.user.authMethod === 'google'
  async function remove(event) {
    event.preventDefault()
    if (confirmation !== 'DELETE') return
    const password = new FormData(event.currentTarget).get('password')
    setBusy(true); setError('')
    try {
      await request('/auth/me', { method: 'DELETE', token: session.token, body: { confirmation, ...(google ? {} : { password }) } })
      session.clearSession()
      navigate('/login', { replace: true, state: { accountDeleted: true } })
    } catch (error) { setError(error.message) }
    finally { setBusy(false) }
  }
  function cancel() { setOpen(false); setConfirmation(''); setError('') }
  return <Card><h2>Delete account</h2>
    <p>Permanently remove your account and profile. Tournament records may retain anonymized references. This cannot be undone.</p>
    {!open ? <Button type="button" secondary onClick={() => setOpen(true)}>Delete account</Button> :
      <form className="account-form" onSubmit={remove}>
        {google ? <p>Use a recent Google sign-in to confirm deletion. If needed, sign out and sign in again.</p> :
          <Input id="delete-password" name="password" label="Current password" type="password" autoComplete="current-password" required />}
        <label className="field">Type DELETE to confirm<input value={confirmation} onChange={event => setConfirmation(event.target.value)} autoComplete="off" /></label>
        {error && <Feedback error>{error}</Feedback>}
        <div className="account-actions"><Button disabled={busy || confirmation !== 'DELETE'}>Permanently delete account</Button>
          <Button type="button" secondary disabled={busy} onClick={cancel}>Cancel</Button></div>
      </form>}
  </Card>
}
