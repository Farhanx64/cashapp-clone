import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mayLookup, noteLookup, DAILY_LIMIT, FAIL_TTL } from '../src/avatarCache.js'

const mem = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) } }

test('failed tag is skipped until the TTL passes', () => {
  const s = mem(), t = Date.UTC(2026, 0, 1)
  noteLookup('ghost', false, s, t)
  assert.equal(mayLookup('ghost', s, t + 1000), false)
  assert.equal(mayLookup('ghost', s, t + FAIL_TTL + 1), true)
})

test('loaded tag is always allowed, new tags stop at the daily limit', () => {
  const s = mem(), t = Date.UTC(2026, 0, 1)
  for (let i = 0; i < DAILY_LIMIT; i++) noteLookup('t' + i, true, s, t)
  assert.equal(mayLookup('t0', s, t), true)
  assert.equal(mayLookup('fresh', s, t), false)
  assert.equal(mayLookup('fresh', s, t + 86400000), true) // next day resets
})
