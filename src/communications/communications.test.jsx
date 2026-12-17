import { afterEach, expect, test } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import App from '../App'

afterEach(cleanup)

test('notifications are scoped to the demo account and can be marked read', () => {
  window.history.replaceState({}, '', '/login')
  render(<App />)
  fireEvent.change(screen.getByLabelText('Email address'), { target: { value: 'player@example.com' } })
  fireEvent.change(screen.getByLabelText('Password', { exact: true }), { target: { value: 'demo-password' } })
  fireEvent.click(screen.getByRole('button', { name: 'Sign in', exact: true }))
  fireEvent.click(screen.getByRole('link', { name: 'Notifications', exact: true }))
  expect(screen.getByRole('link', { name: 'Northern Knights invited you' })).toBeInTheDocument()
  expect(screen.queryByRole('link', { name: 'Registration awaiting review' })).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'Mark all as read' }))
  fireEvent.click(screen.getByRole('button', { name: 'Unread only' }))
  expect(screen.getByRole('heading', { name: 'You’re all caught up' })).toBeInTheDocument()
})

test('guests can open a published announcement but cannot publish one', () => {
  window.history.replaceState({}, '', '/announcements')
  render(<App />)
  expect(screen.queryByRole('button', { name: 'Publish announcement' })).toBeNull()
  fireEvent.click(screen.getByRole('link', { name: 'Rosters lock before opening day' }))
  expect(screen.getByRole('heading', { name: 'Rosters lock before opening day', level: 1 })).toBeInTheDocument()
})
