import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseAmount, addMoney, subMoney, nextPin } from '../src/money.js'

test('quick-pick amounts add correctly to the starting balance', () => {
  for (const [a, want] of [[1, 189.44], [10, 198.44], [20, 208.44], [50, 238.44], [100, 288.44]]) {
    assert.equal(addMoney(188.44, parseAmount(a)), want)
  }
})

test('custom amounts with cents add exactly (no float drift)', () => {
  assert.equal(addMoney(0.1, 0.2), 0.3)
  assert.equal(addMoney(188.44, 0.01), 188.45)
  assert.equal(addMoney(188.44, 11.56), 200)
  assert.equal(addMoney(0.07, 0.07), 0.14) // 0.07 + 0.07 is 0.14000000000000001 in plain floats
})

test('1000 adds of $0.10 land on exactly $100 more', () => {
  let b = 188.44
  for (let i = 0; i < 1000; i++) b = addMoney(b, parseAmount('0.10'))
  assert.equal(b, 288.44)
})

test('add then spend the same amount returns the original balance', () => {
  let b = 188.44
  for (const a of ['0.01', '9.99', '33.33', '1234.56', '0.5']) {
    const amt = parseAmount(a)
    assert.equal(subMoney(addMoney(b, amt), amt), b)
  }
})

test('parseAmount accepts valid input', () => {
  assert.equal(parseAmount('25'), 25)
  assert.equal(parseAmount('25.5'), 25.5)
  assert.equal(parseAmount('25.50'), 25.5)
  assert.equal(parseAmount(' 7.25 '), 7.25)
  assert.equal(parseAmount(50), 50)
})

test('parseAmount rejects invalid input', () => {
  for (const bad of ['', '0', '0.00', '-5', '1.234', 'abc', '1e3', '.5', '5.', '1,000', null, undefined, '99999999999999999']) {
    assert.equal(parseAmount(bad), null, `should reject ${JSON.stringify(bad)}`)
  }
})

test('addMoney refuses totals beyond safe integer cents', () => {
  assert.equal(addMoney(90071992547409.91, 1), null)
  assert.notEqual(addMoney(188.44, 1_000_000), null)
})

test('subMoney never goes negative', () => {
  assert.equal(subMoney(10, 10), 0)
  assert.equal(subMoney(10, 10.01), null)
})

test('PIN completes exactly once, even with extra taps', () => {
  let pin = ''
  let completions = 0
  for (const k of ['1', '2', '3', '4', '5', '6', '7']) {
    const r = nextPin(pin, k)
    pin = r.pin
    if (r.done) completions++
  }
  assert.equal(pin, '1234')
  assert.equal(completions, 1)
})

test('PIN backspace works and re-completing fires again', () => {
  let r = { pin: '' }
  for (const k of ['1', '2', '3']) r = nextPin(r.pin, k)
  r = nextPin(r.pin, '⌫')
  assert.equal(r.pin, '12')
  r = nextPin(r.pin, '9'); assert.equal(r.done, false)
  r = nextPin(r.pin, '9'); assert.equal(r.done, true)
  assert.equal(r.pin, '1299')
})
