// Profile helpers: display name + $Cashtag rules.

export const DEFAULT_PROFILE = { name: 'User', tag: 'user' }

export const cleanName = (s) => String(s ?? '').replace(/\s+/g, ' ').trim()

// strip a leading $ and spaces; cashtags are case-insensitive, stored lowercase
export const cleanTag = (s) => String(s ?? '').trim().replace(/^\$+/, '').toLowerCase()

export function nameError(s) {
  const n = cleanName(s)
  if (!n) return 'Enter a name'
  if (n.length > 30) return 'Name must be 30 characters or fewer'
  return ''
}

// Cash App style: 1–20 letters/numbers, at least one letter
export function tagError(s) {
  const t = cleanTag(s)
  if (!t) return 'Enter a $Cashtag'
  if (t.length > 20) return '$Cashtag must be 20 characters or fewer'
  if (!/^[a-z0-9]+$/.test(t)) return 'Use only letters and numbers'
  if (!/[a-z]/.test(t)) return 'Include at least one letter'
  return ''
}

export const initial = (name) => cleanName(name)[0]?.toUpperCase() || '$'

// same public avatar lookup the contact avatars use
export const cashtagAvatarUrl = (tag) => {
  const t = cleanTag(tag)
  return t ? `/api/avatar/${encodeURIComponent(t)}` : null
}
