import { test, expect, afterEach } from 'vitest'
import { cleanup, render, screen, fireEvent } from '@testing-library/react'
import { Input, Feedback, Modal, EmptyState, Skeleton } from './components'
afterEach(cleanup)
test('input has a visible associated label', () => { render(<Input id="name" label="Name" required/>); expect(screen.getByRole('textbox',{name:'Name'})).toBeRequired() })
test('error feedback is announced', () => { render(<Feedback error>Unable to load</Feedback>); expect(screen.getByRole('alert')).toHaveTextContent('Unable to load') })
test('modal opens and invokes close callback', () => { let closed=false; render(<Modal open title="Preview" onClose={()=>{closed=true}}>Preview content</Modal>); expect(screen.getByRole('dialog',{name:'Preview'})).toBeInTheDocument(); fireEvent.click(screen.getByRole('button',{name:'Close preview'})); expect(closed).toBe(true) })
test('empty and loading states are accessible', () => { render(<><EmptyState title="No entries">Entries will appear here.</EmptyState><Skeleton/></>); expect(screen.getByRole('heading',{name:'No entries'})).toBeInTheDocument(); expect(screen.getByRole('status',{name:'Loading content'})).toBeInTheDocument() })
