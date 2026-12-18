import { afterEach, expect, test, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import LiveApp from './LiveApp'
import { Avatar } from '../account/Avatar'
import { sessionKey } from '../api'

afterEach(() => {
  cleanup()
  sessionStorage.clear()
  vi.unstubAllGlobals()
})

test('authenticated competition navigation retains the same account sidebar', async () => {
  sessionStorage.setItem(sessionKey, 'test-session')
  const user = { id: '123', fullName: 'Test Player', role: 'player', avatarUrl: '/api/v1/users/123/avatar', authMethod: 'google' }
  vi.stubGlobal('fetch', vi.fn(async url => ({ ok: true, status: 200, json: async () => ({ data: String(url).endsWith('/auth/me') ? { user } : { items: [], total: 0, limit: 20, page: 1 } }) })))
  window.history.replaceState({}, '', '/dashboard')
  render(<LiveApp />)
  await screen.findByRole('heading', { name: 'Welcome, Test Player' })
  const sidebar = screen.getByRole('navigation', { name: 'Account navigation' })
  const toggle = screen.getByRole('button', { name: 'Hide sidebar' })
  expect(toggle).toHaveAttribute('aria-expanded', 'true')
  fireEvent.click(toggle)
  expect(screen.getByRole('button', { name: 'Show sidebar' })).toHaveAttribute('aria-expanded', 'false')
  expect(document.querySelector('.account-workspace')).toHaveClass('sidebar-collapsed')
  expect(sessionStorage.getItem('tournapro.sidebarCollapsed')).toBe('true')
  fireEvent.click(screen.getByRole('button', { name: 'Show sidebar' }))
  expect(document.querySelector('.account-workspace')).not.toHaveClass('sidebar-collapsed')
  expect(within(screen.getByRole('button', { name: 'Profile menu' })).getByRole('img', { name: 'Test Player profile photo' })).toHaveAttribute('src', user.avatarUrl)
  expect(screen.queryByText('SIGNED IN')).toBeNull()
  for (const [link, heading] of [['Announcements','Announcements'],['Fixtures','Fixtures'],['Match centre','Match centre'],['Explore tournaments','Explore tournaments']]) {
    fireEvent.click(within(sidebar).getByRole('link', { name: link }))
    await screen.findByRole('heading', { name: heading, level: 1 })
    expect(screen.getByRole('navigation', { name: 'Account navigation' })).toBe(sidebar)
    expect(within(sidebar).getByRole('link', { name: link })).toHaveAttribute('aria-current', 'page')
  }
  fireEvent.click(within(sidebar).getByRole('link', { name: 'Dashboard' }))
  await waitFor(() => expect(screen.getByRole('heading', { name: 'Welcome, Test Player' })).toBeInTheDocument())
})

test('avatar uses initials after an image error and retries a changed source', () => {
  const { rerender } = render(<Avatar name="Test Player" src="/broken-photo" />)
  fireEvent.error(screen.getByRole('img', { name: 'Test Player profile photo' }))
  expect(screen.getByRole('img', { name: 'Test Player initials' })).toHaveTextContent('TP')
  rerender(<Avatar name="Test Player" src="/new-photo" />)
  expect(screen.getByRole('img', { name: 'Test Player profile photo' })).toHaveAttribute('src', '/new-photo')
})
