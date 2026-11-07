import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cleanName, cleanTag, nameError, tagError, initial } from '../src/profile.js'

test('cashtag is cleaned of $ and lowercased', () => {
  assert.equal(cleanTag('  $JaneDoe99 '), 'janedoe99')
  assert.equal(cleanTag('$$x'), 'x')
})

test('cashtag validation', () => {
  assert.equal(tagError('janedoe'), '')
  assert.equal(tagError('$Abc123'), '')
  assert.ok(tagError(''))
  assert.ok(tagError('$'))
  assert.ok(tagError('12345'))
  assert.ok(tagError('far han'))
  assert.ok(tagError('far-han'))
  assert.ok(tagError('a'.repeat(21)))
  assert.equal(tagError('a'.repeat(20)), '')
})

test('name validation and cleanup', () => {
  assert.equal(cleanName('  Jane   Doe '), 'Jane Doe')
  assert.equal(nameError('Jane'), '')
  assert.ok(nameError('   '))
  assert.ok(nameError('x'.repeat(31)))
})

test('initial comes from the name', () => {
  assert.equal(initial(' jane'), 'J')
  assert.equal(initial(''), '$')
})

test('default profile is User / $user', async () => {
  const { DEFAULT_PROFILE } = await import('../src/profile.js')
  assert.deepEqual(DEFAULT_PROFILE, { name: 'User', tag: 'user' })
})
