import { afterEach, test, expect } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import App from '../App'

afterEach(cleanup)
function open(path) {
  window.history.replaceState({}, '', path)
  render(<App />)
}
function fill(label, value) {
  fireEvent.change(screen.getByLabelText(label, { exact: true }), { target: { value } })
}
test('registration validates email and confirmation, then opens a team manager session', () => {
  open('/register')
  fill('Full name', 'Taylor Lee')
  fill('Email address', 'invalid')
  fill('Account type', 'manager')
  fill('Password', 'demo-password')
  fill('Confirm password', 'wrong')
  fireEvent.click(screen.getByRole('button', { name: 'Create account' }))
  expect(screen.getByText('Enter a valid email address.')).toBeInTheDocument()
  expect(screen.getByText('Passwords must match.')).toBeInTheDocument()
  fill('Email address', 'taylor@example.com')
  fill('Confirm password', 'demo-password')
  fireEvent.click(screen.getByRole('button', { name: 'Create account' }))
  expect(screen.getByRole('heading', { name: 'Team Manager dashboard' })).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'My teams' })).toBeInTheDocument()
  expect(screen.queryByRole('link', { name: 'Administration' })).toBeNull()
})
test('guest profile access redirects to sign in', () => {
  open('/profile')
  expect(screen.getByRole('heading', { name: 'Sign in to TournaPro' })).toBeInTheDocument()
})
test('recovery preview explicitly confirms that no email was sent', () => {
  open('/forgot-password')
  fill('Email address', 'taylor@example.com')
  fireEvent.click(screen.getByRole('button', { name: 'Send reset link' }))
  expect(screen.getByRole('status')).toHaveTextContent('No email was sent')
  fireEvent.click(screen.getByRole('link', { name: 'Open demo reset form' }))
  expect(screen.getByRole('heading', { name: 'Choose a new password' })).toBeInTheDocument()
})

