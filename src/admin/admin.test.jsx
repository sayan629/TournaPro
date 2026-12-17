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

function confirm(reason) {
  fireEvent.change(screen.getByLabelText('Moderation reason'), { target: { value: reason } })
  fireEvent.click(screen.getByRole('button', { name: 'Confirm action', exact: true }))
}

test('moderation removes a listing from public discovery and records the reason', () => {
  window.history.replaceState({}, '', '/login')
  render(<App />)
  signIn('admin@example.com', 'admin')
  fireEvent.click(screen.getByRole('link', { name: 'Administration', exact: true }))
  fireEvent.click(screen.getByRole('link', { name: 'Tournaments', exact: true }))
  fireEvent.click(screen.getByRole('button', { name: 'Hide Winter Volleyball Open', exact: true }))
  confirm('Venue requires review')
  expect(screen.getByRole('button', { name: 'Restore Winter Volleyball Open' })).toBeInTheDocument()
  fireEvent.click(screen.getByRole('link', { name: 'Audit log', exact: true }))
  expect(screen.getByRole('cell', { name: 'Venue requires review' })).toBeInTheDocument()
  fireEvent.click(screen.getByRole('link', { name: 'Explore tournaments', exact: true }))
  fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'Winter Volleyball' } })
  expect(screen.getByRole('heading', { name: 'No tournaments match' })).toBeInTheDocument()
})

test('a suspended account cannot sign in to the demo', () => {
  window.history.replaceState({}, '', '/login')
  render(<App />)
  signIn('spectra@example.com', 'player')
  expect(screen.getByRole('alert')).toHaveTextContent('This demo account is suspended.')
})
