import test from 'node:test'
import assert from 'node:assert/strict'
import { startupDiagnostic } from '../src/startup-diagnostics.js'

test('startup diagnostics identify known configuration and connection problems without leaking secrets', () => {
  assert.match(startupDiagnostic(new Error('Cloudinary credentials are required'), 'configuration'), /Cloudinary/)
  assert.match(startupDiagnostic({ name: 'MongoServerSelectionError', message: 'secret-uri' }, 'server initialization'), /Atlas/)
  assert.match(startupDiagnostic({ code: 18, message: 'secret-password' }, 'server initialization'), /authentication/)
  assert.doesNotMatch(startupDiagnostic(new Error('secret-password'), 'configuration'), /secret-password/)
  assert.doesNotMatch(startupDiagnostic(new Error('secret-uri'), 'server initialization'), /secret-uri/)
})
