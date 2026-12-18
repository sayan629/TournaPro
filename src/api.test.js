import { expect, test } from 'vitest'
import { resolveMediaUrl } from './api'

test('resolves backend media paths against the deployed API origin', () => {
  const base = 'https://api.example.test/api/v1'
  expect(resolveMediaUrl('/api/v1/users/123/avatar', base)).toBe('https://api.example.test/api/v1/users/123/avatar')
  expect(resolveMediaUrl('https://res.cloudinary.com/demo/image.png', base)).toBe('https://res.cloudinary.com/demo/image.png')
  expect(resolveMediaUrl('/api/v1/users/123/avatar', '/api/v1')).toBe('/api/v1/users/123/avatar')
  expect(resolveMediaUrl('blob:preview', base)).toBe('blob:preview')
})
