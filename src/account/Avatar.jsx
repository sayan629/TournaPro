import { useState } from 'react'

export function Avatar({ src, name = 'Player', className = '' }) {
  const [failedSource, setFailedSource] = useState(null)
  const initials = name.trim().split(/\s+/).slice(0, 2).map(part => part[0]).join('').toUpperCase() || 'TP'
  const classes = `avatar ${className}`.trim()
  if (src && failedSource !== src) {
    return <img className={classes} alt={`${name} profile photo`} src={src} referrerPolicy="no-referrer" onError={() => setFailedSource(src)} />
  }
  return <span className={classes} aria-label={`${name} initials`} role="img">{initials}</span>
}
