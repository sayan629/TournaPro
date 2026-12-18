export function workspaceLinks(role, live) {
  return [
    ['/dashboard', 'Dashboard'], ['/profile', 'My profile'], ['/settings', 'Settings'],
    ['/teams', 'My teams'], ['/registrations', 'My registrations'], ['/notifications', 'Notifications'],
    ...(live ? [['/reports', 'My reports']] : []), ['/announcements', 'Announcements'],
    ['/fixtures', 'Fixtures'], ['/matches', 'Match centre'],
    ...(role === 'organizer' ? [['/organizer', 'Organizer']] : []),
    ...(role === 'admin' ? [['/admin', 'Administration']] : []), ['/tournaments', 'Explore tournaments'],
  ]
}
