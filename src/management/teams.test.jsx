import { afterEach, expect, test } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import App from '../App'

afterEach(cleanup)

function signIn(email, role) {
  fireEvent.change(screen.getByLabelText('Email address'), { target: { value: email } })
  fireEvent.change(screen.getByLabelText('Password', { exact: true }), { target: { value: 'demo-password' } })
  fireEvent.change(screen.getByLabelText('Demo role'), { target: { value: role } })
  fireEvent.click(screen.getByRole('button', { name: 'Sign in', exact: true }))
}

test('team managers can create a team, edit it and manage the roster', () => {
  window.history.replaceState({}, '', '/login')
  render(<App />)
  signIn('manager@example.com', 'manager')
  fireEvent.click(screen.getByRole('link', { name: 'My teams' }))
  fireEvent.click(screen.getByRole('link', { name: 'Create team' }))
  fireEvent.change(screen.getByLabelText('Team name'), { target: { value: 'Harbour Eleven' } })
  fireEvent.change(screen.getByLabelText('Home city / region'), { target: { value: 'Mumbai' } })
  fireEvent.click(screen.getByRole('button', { name: 'Save team' }))
  expect(screen.getByRole('heading', { name: 'Harbour Eleven', level: 1 })).toBeInTheDocument()
  fireEvent.click(screen.getByRole('link', { name: 'Edit team' }))
  fireEvent.change(screen.getByLabelText('Team name'), { target: { value: 'Harbour Cricket' } })
  fireEvent.click(screen.getByRole('button', { name: 'Save team' }))
  fireEvent.change(screen.getByLabelText('Player name'), { target: { value: 'Taylor' } })
  fireEvent.change(screen.getByLabelText('Player email'), { target: { value: 'taylor@example.com' } })
  fireEvent.click(screen.getByRole('button', { name: 'Add player or invite' }))
  expect(screen.getByRole('heading', { name: 'Squad roster (1)' })).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Remove Taylor' }))
  expect(screen.getByRole('heading', { name: 'Squad roster (0)' })).toBeInTheDocument()
})

test('players can accept a demo invitation and request membership', () => {
  window.history.replaceState({}, '', '/login')
  render(<App />)
  signIn('player@example.com', 'player')
  fireEvent.click(screen.getByRole('link', { name: 'My teams' }))
  fireEvent.click(screen.getByRole('button', { name: 'Accept invitation' }))
  expect(screen.getByRole('heading', { name: 'Northern Knights' })).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Request to join Apex Strikers FC' }))
  expect(screen.getByRole('button', { name: 'Pending response from Apex Strikers FC' })).toBeDisabled()
  expect(screen.queryByRole('link', { name: 'Create team' })).toBeNull()
})
