import { test, expect, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup } from '@testing-library/react'
import App from './App'
afterEach(cleanup)
test('workspace navigation opens planned routes', () => { render(<App/>); fireEvent.click(screen.getByRole('link',{name:'Tournaments'})); expect(screen.getByRole('heading',{name:'Tournaments',level:1})).toBeInTheDocument() })
test('unknown route offers a return path', () => { window.history.pushState({},'', '/missing'); render(<App/>); expect(screen.getByRole('heading',{name:'Page not found',level:1})).toBeInTheDocument(); expect(screen.getByRole('link',{name:'Return to workspace'})).toHaveAttribute('href','/') })
test('mobile navigation exposes expanded state', () => { render(<App/>); const button=screen.getByRole('button',{name:'Menu'}); fireEvent.click(button); expect(button).toHaveAttribute('aria-expanded','true') })

