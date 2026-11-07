// Adapted from microlinkhq/unavatar's MIT-licensed Cash App provider.
// https://github.com/microlinkhq/unavatar/blob/master/src/providers/cashapp.js
// License: licenses/unavatar-MIT.txt
export function extractAvatar(source) {
  const marker = source.indexOf('var profile =')
  if (marker < 0) return null
  const start = source.indexOf('{', marker)
  if (start < 0) return null
  let depth = 0, quoted = false, escaped = false
  for (let i = start; i < source.length; i++) {
    const c = source[i]
    if (quoted) {
      if (escaped) escaped = false
      else if (c === '\\') escaped = true
      else if (c === '"') quoted = false
    } else if (c === '"') quoted = true
    else if (c === '{') depth++
    else if (c === '}' && --depth === 0) {
      try {
        const value = JSON.parse(source.slice(start, i + 1)).avatar?.image_url
        const url = new URL(value)
        // Only fetch the known public avatar CDN, never arbitrary profile URLs.
        return url.protocol === 'https:' && url.hostname === 'franklin-assets.s3.amazonaws.com' && !url.port && !url.username && !url.password ? url.href : null
      } catch { return null }
    }
  }
  return null
}
