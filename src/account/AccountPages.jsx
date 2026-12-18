import { useState } from 'react'
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom'
import { Badge, Button, Card, Feedback, Input } from '../components'
import { roles } from './roles'

export function AccountLayout({ user, signOut, live }) {
  const navigate = useNavigate()
  const [menu, setMenu] = useState(false)
  return (
    <div className="account-theme account-workspace">
      <a className="skip" href="#main">Skip to content</a>
      <div className="account-mobile">
        <Link to="/">TournaPro</Link>
        <Button secondary aria-expanded={menu} aria-controls="account-nav" onClick={() => setMenu(!menu)}>Menu</Button>
      </div>
      <aside id="account-nav" className={menu ? 'account-sidebar is-open' : 'account-sidebar'}>
        <Link className="account-brand" to="/"><img src="/logo.png" alt="" width="48" height="32" /> TournaPro</Link>
        <nav aria-label="Account navigation">
          <NavLink onClick={() => setMenu(false)} to="/dashboard">Dashboard</NavLink>
          <NavLink onClick={() => setMenu(false)} end to="/profile">My profile</NavLink>
          <NavLink onClick={() => setMenu(false)} to="/settings">Settings</NavLink>
          <NavLink onClick={() => setMenu(false)} to="/teams">My teams</NavLink>
          <NavLink onClick={() => setMenu(false)} to="/registrations">My registrations</NavLink>
          <NavLink onClick={() => setMenu(false)} to="/notifications">Notifications</NavLink>
          {live && <NavLink onClick={() => setMenu(false)} to="/reports">My reports</NavLink>}
          <Link to="/announcements">Announcements</Link>
          <Link to="/fixtures">Fixtures</Link>
          <Link to="/matches">Match centre</Link>
          {user.role === 'organizer' && <NavLink onClick={() => setMenu(false)} to="/organizer">Organizer</NavLink>}
          {user.role === 'admin' && <NavLink onClick={() => setMenu(false)} to="/admin">Administration</NavLink>}
          <Link to="/tournaments">Explore tournaments</Link>
        </nav>
        <div className="account-sidebar-footer">
          <strong>{user.name}</strong>
          <p>{roles[user.role]}</p>
          <Button secondary onClick={async () => { try { await signOut() } finally { navigate('/login') } }}>Sign out</Button>
        </div>
      </aside>
      <div className="account-content">
        <header><span>{roles[user.role]}</span><Badge>{live ? "SIGNED IN" : "DEMO SESSION"}</Badge></header>
        <main id="main" tabIndex={-1}><Outlet /></main>
      </div>
    </div>
  )
}

export function Dashboard({ user }) {
  return (
    <div className="account-page">
      <h1>{roles[user.role]} dashboard</h1>
      <Card><h2>Welcome, {user.name}</h2><p>Manage your demo profile and preferences.</p>
        <Link className="button" to="/profile">View profile</Link>
      </Card>
    </div>
  )
}

export function Profile({ user }) {
  return (
    <div className="account-page">
      <h1>My profile</h1>
      <Card className="profile-summary">
        {user.avatar ? <img className="avatar" alt="" src={user.avatar} /> : <span className="avatar" aria-hidden="true">{user.name.slice(0, 2).toUpperCase()}</span>}
        <div><Badge>{roles[user.role]}</Badge><h2>{user.name}</h2><p>{user.location || 'Location not set'}</p></div>
        <Link className="button" to="/profile/edit">Edit profile</Link>
      </Card>
      {user.id && <Card><h2>Account ID</h2><p>{user.id}</p></Card>}
      <Card><h2>About</h2><p>{user.bio || 'You haven’t added a bio yet.'}</p></Card>
    </div>
  )
}

export function EditProfile({ user, update }) {
  const [error, setError] = useState('')
  const [avatar, setAvatar] = useState(user.avatar)
  const [loading, setLoading] = useState(false)
  const navigate = useNavigate()

  function chooseAvatar(event) {
    const file = event.target.files[0]
    if (!file) return
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 2_000_000) {
      setError('Choose a PNG, JPEG, or WebP image under 2 MB.')
      return
    }
    const reader = new FileReader()
    setLoading(true)
    setError('')
    reader.onload = () => { setAvatar(reader.result); setLoading(false) }
    reader.onerror = () => { setError('Could not read the image. Try another file.'); setLoading(false) }
    reader.readAsDataURL(file)
  }

  return (
    <div className="account-page">
      <h1>Edit profile</h1>
      <Card>
        <form className="account-form" onSubmit={event => {
          event.preventDefault()
          const data = new FormData(event.currentTarget)
          const name = data.get('name').trim()
          if (!name) { setError('Enter your full name.'); event.currentTarget.elements.name.focus(); return }
          update({ name, location: data.get('location').trim(), bio: data.get('bio').trim(), avatar })
          navigate('/profile')
        }}>
          {avatar && <img className="avatar" alt="Avatar preview" src={avatar} />}
          <Input id="avatar" label="Profile photo" type="file" accept="image/png,image/jpeg,image/webp" disabled={loading} onChange={chooseAvatar} />
          {avatar && <Button type="button" secondary onClick={() => setAvatar(undefined)}>Remove photo</Button>}
          <Input id="profile-name" name="name" label="Full name" defaultValue={user.name} maxLength={80} required />
          <Input id="profile-location" name="location" label="Location" defaultValue={user.location} maxLength={100} />
          <label className="field">Bio<textarea name="bio" rows={4} maxLength={300} defaultValue={user.bio} /></label>
          {error && <Feedback error>{error}</Feedback>}
          <div className="account-actions"><Button disabled={loading} type="submit">Save profile</Button><Link to="/profile">Cancel</Link></div>
        </form>
      </Card>
    </div>
  )
}

export function Settings({ user, update }) {
  return (
    <div className="account-page">
      <h1>Account settings</h1>
      <Card>
        <h2>Account details</h2><p>{user.email}</p><p>{roles[user.role]}</p>
        <Link to="/forgot-password">Preview password reset</Link>
      </Card>
      <Card>
        <h2>Preferences</h2>
        <form className="account-form" onSubmit={event => {
          event.preventDefault()
          update({ updates: new FormData(event.currentTarget).has('updates') }, 'Preferences saved for this demo session.')
        }}>
          <label className="account-checkbox"><input defaultChecked={user.updates} name="updates" type="checkbox" /> Show tournament updates</label>
          <Button type="submit">Save preferences</Button>
        </form>
      </Card>
    </div>
  )
}
