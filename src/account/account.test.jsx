import { afterEach, test, expect, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import App from '../App'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { AuthScreen } from './AuthScreen'
import { GoogleCallback } from './GoogleSignIn'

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
  expect(screen.getByRole('heading', { name: 'Welcome back' })).toBeInTheDocument()
})
test('live registration accepts six characters and rejects five', async () => {
  const onSignIn = vi.fn().mockResolvedValue(undefined)
  render(<MemoryRouter initialEntries={['/register']}><Routes><Route path="/register" element={<AuthScreen live mode="register" onSignIn={onSignIn} />} /><Route path="/dashboard" element={<h1>Dashboard</h1>} /></Routes></MemoryRouter>)
  fill('Full name', 'Taylor Lee')
  fill('Email address', 'taylor@example.test')
  expect(screen.queryByRole('option', { name: 'Platform Administrator' })).toBeNull()
  fill('Account type', 'organizer')
  fill('Password', 'Abc12')
  fill('Confirm password', 'Abc12')
  fireEvent.click(screen.getByRole('button', { name: 'Create account' }))
  expect(screen.getByText('Use at least 6 characters.')).toBeInTheDocument()
  expect(onSignIn).not.toHaveBeenCalled()
  fill('Password', 'Abc123')
  fill('Confirm password', 'Abc123')
  fireEvent.click(screen.getByRole('button', { name: 'Create account' }))
  await screen.findByRole('heading', { name: 'Dashboard' })
  expect(onSignIn).toHaveBeenCalledWith({ email: 'taylor@example.test', name: 'Taylor Lee', password: 'Abc123', role: 'organizer' }, true)
})
test('recovery preview explicitly confirms that no email was sent', () => {
  open('/forgot-password')
  fill('Email address', 'taylor@example.com')
  fireEvent.click(screen.getByRole('button', { name: 'Send reset link' }))
  expect(screen.getByRole('status')).toHaveTextContent('No email was sent')
  fireEvent.click(screen.getByRole('link', { name: 'Open demo reset form' }))
  expect(screen.getByRole('heading', { name: 'Choose a new password' })).toBeInTheDocument()
})


test('Google callback submits the saved flow proof once', async () => {
  window.history.replaceState({}, '', '/auth/google/callback?code=example-code&state=example-state')
  sessionStorage.setItem('tournapro.googleProof', 'signed-flow-proof')
  sessionStorage.setItem('tournapro.googleLink', 'true')
  const completeGoogle = vi.fn().mockResolvedValue(undefined)
  render(<MemoryRouter><GoogleCallback session={{ completeGoogle }} /></MemoryRouter>)
  await waitFor(() => expect(completeGoogle).toHaveBeenCalledWith({
    code: 'example-code', state: 'example-state', proof: 'signed-flow-proof',
  }, true))
  expect(sessionStorage.getItem('tournapro.googleProof')).toBeNull()
})

test('Google callback without a saved proof does not exchange a code', async () => {
  window.history.replaceState({}, '', '/auth/google/callback?code=example-code&state=example-state')
  const completeGoogle = vi.fn()
  render(<MemoryRouter><GoogleCallback session={{ completeGoogle }} /></MemoryRouter>)
  expect(await screen.findByText('Google sign-in expired or was cancelled. Please try again.')).toBeInTheDocument()
  expect(completeGoogle).not.toHaveBeenCalled()
})
