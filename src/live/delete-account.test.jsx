import { afterEach, expect, test, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { LiveSettings } from './profile'

afterEach(() => { cleanup(); vi.unstubAllGlobals() })

test('account deletion requires explicit confirmation and clears the session on success', async () => {
  const fetch = vi.fn().mockResolvedValue({ ok: true, status: 204 })
  vi.stubGlobal('fetch', fetch)
  const session = { user: { email: 'player@example.test', authMethod: 'password' }, token: 'test-token', clearSession: vi.fn() }
  render(<MemoryRouter initialEntries={['/settings']}><Routes>
    <Route path="/settings" element={<LiveSettings session={session} />} />
    <Route path="/login" element={<h1>Sign in</h1>} />
  </Routes></MemoryRouter>)
  fireEvent.click(screen.getByRole('button', { name: 'Delete account' }))
  const submit = screen.getByRole('button', { name: 'Permanently delete account' })
  expect(submit).toBeDisabled()
  fireEvent.change(screen.getByLabelText('Current password'), { target: { value: 'secret123' } })
  fireEvent.change(screen.getByLabelText('Type DELETE to confirm'), { target: { value: 'DELETE' } })
  fireEvent.click(submit)
  await screen.findByRole('heading', { name: 'Sign in' })
  expect(fetch).toHaveBeenCalledWith('/api/v1/auth/me', expect.objectContaining({ method: 'DELETE', body: JSON.stringify({ confirmation: 'DELETE', password: 'secret123' }) }))
  expect(session.clearSession).toHaveBeenCalledOnce()
})
