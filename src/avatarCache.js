// Browser-side guard for $Cashtag photo lookups: remember results and cap new lookups per day,
// so one visitor never repeats a lookup. The hard per-IP limit lives in the Worker.
const KEY = 'cc_avatar_lookups'
export const DAILY_LIMIT = 15
export const FAIL_TTL = 24 * 3600 * 1000

const read = (store) => { try { return JSON.parse(store.getItem(KEY)) || {} } catch { return {} } }
const write = (store, data) => { try { store.setItem(KEY, JSON.stringify(data)) } catch {} }
const today = (now) => new Date(now).toISOString().slice(0, 10)

// true when this browser may load the photo for `tag`
export function mayLookup(tag, store = globalThis.localStorage, now = Date.now()) {
  if (!store) return true
  const d = read(store), r = d.tags?.[tag]
  if (r?.ok) return true // already loaded once; the browser/edge cache serves it
  if (r && now - r.ts < FAIL_TTL) return false // failed recently: don't ask again
  const used = d.day === today(now) ? d.used || 0 : 0
  return used < DAILY_LIMIT
}

// record a lookup result; counts toward today's budget only for new lookups
export function noteLookup(tag, ok, store = globalThis.localStorage, now = Date.now()) {
  if (!store) return
  const d = read(store), tags = d.tags || {}
  const isNew = !tags[tag]?.ok
  const day = today(now), used = (d.day === day ? d.used || 0 : 0) + (isNew ? 1 : 0)
  tags[tag] = { ok, ts: now }
  write(store, { day, used, tags })
}
