// Pure money helpers. All math is done in integer cents to avoid float drift.

export const toCents = (n) => Math.round(Number(n) * 100)
export const fromCents = (c) => c / 100

// Parse a user-entered amount. Returns a positive dollar number with <= 2 decimals, or null.
export function parseAmount(value) {
  const s = String(value ?? '').trim()
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return null
  const c = toCents(s)
  if (!Number.isSafeInteger(c) || c <= 0) return null
  return fromCents(c)
}

// balance + amount, or null if the result would not be a safe integer of cents.
export function addMoney(balance, amount) {
  const c = toCents(balance) + toCents(amount)
  return Number.isSafeInteger(c) ? fromCents(c) : null
}

// balance - amount, or null if it would go negative.
export function subMoney(balance, amount) {
  const c = toCents(balance) - toCents(amount)
  return c >= 0 ? fromCents(c) : null
}

// PIN keypad step. `done` is true only on the key press that completes the 4th digit.
export function nextPin(pin, key) {
  if (key === '⌫') return { pin: pin.slice(0, -1), done: false }
  if (pin.length >= 4 || !/^\d$/.test(key)) return { pin, done: false }
  const np = pin + key
  return { pin: np, done: np.length === 4 }
}
