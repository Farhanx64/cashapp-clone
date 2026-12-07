import { DurableObject } from 'cloudflare:workers'
import { extractAvatar } from './cashapp-avatar.js'

export const LOOKUP_LIMIT = 10 // uncached lookups per IP
export const LOOKUP_WINDOW = 60_000 // per minute

// One instance per IP: an exact fixed-window counter.
export class IpLimiter extends DurableObject {
  async take() {
    const now = Date.now()
    let w = (await this.ctx.storage.get('w')) || { start: now, n: 0 }
    if (now - w.start >= LOOKUP_WINDOW) w = { start: now, n: 0 }
    if (w.n >= LOOKUP_LIMIT) return false
    w.n++
    await this.ctx.storage.put('w', w)
    return true
  }
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url)
    if (!url.pathname.startsWith('/api/avatar/')) return env.ASSETS.fetch(request)
    if (request.method !== 'GET') return new Response('Method not allowed', { status: 405 })
    const tag = url.pathname.slice('/api/avatar/'.length).toLowerCase()
    if (!/^[a-z0-9_]{1,30}$/.test(tag)) return new Response('Invalid tag', { status: 400 })
    const key = new Request(`${url.origin}/api/avatar/${tag}?source=${env.AVATAR_RESOLVER_URL ? 'node-v1' : 'direct-v2'}`)
    const cached = await caches.default.match(key)
    if (cached) return cached
    // Per-IP limit on uncached lookups (cache hits above are free and never counted).
    if (env.IP_LIMITER) {
      const ip = request.headers.get('CF-Connecting-IP') || 'unknown'
      const stub = env.IP_LIMITER.get(env.IP_LIMITER.idFromName(ip))
      if (!(await stub.take())) return new Response('Too many lookups', { status: 429, headers: { 'Cache-Control': 'no-store', 'Retry-After': '60' } })
    }
    if (env.AVATAR_RESOLVER_URL && env.AVATAR_RESOLVER_TOKEN) {
      try {
        const upstream = await fetch(`${env.AVATAR_RESOLVER_URL}/avatar/${tag}`, {
          headers: { Authorization: `Bearer ${env.AVATAR_RESOLVER_TOKEN}` },
          redirect: 'manual', signal: AbortSignal.timeout(35000),
        })
        const type = upstream.headers.get('content-type') || ''
        if (upstream.ok && /^image\/(png|jpeg|webp|gif|avif)(;|$)/i.test(type)) {
          const response = new Response(upstream.body, { headers: {
            'Content-Type': type, 'Cache-Control': 'public, max-age=86400',
            'X-Content-Type-Options': 'nosniff',
          } })
          ctx.waitUntil(caches.default.put(key, response.clone()))
          return response
        }
        await upstream.body?.cancel()
        return new Response('Avatar unavailable', { status: upstream.status === 404 ? 404 : 503, headers: { 'Cache-Control': 'no-store' } })
      } catch {
        return new Response('Resolver unavailable', { status: 503, headers: { 'Cache-Control': 'no-store' } })
      }
    }
    let stage = 'profile'
    let response
    try {
      const profile = await publicFetch(`https://cash.app/$${tag}`, {
        signal: AbortSignal.timeout(8000), redirect: 'error', headers: { Accept: 'text/html' },
      })
      if (!profile.ok) {
        await profile.body?.cancel()
        return new Response('Profile unavailable', { status: profile.status === 404 ? 404 : 503, headers: { 'Cache-Control': 'no-store', 'X-Avatar-Upstream-Status': String(profile.status), 'X-Avatar-Challenge': profile.headers.get('cf-mitigated') === 'challenge' ? 'yes' : 'no' } })
      }
      const avatar = extractAvatar(await profile.text())
      if (!avatar) return new Response('Avatar unavailable', { status: 404, headers: { 'Cache-Control': 'public, max-age=60' } })
      stage = 'image'
      const upstream = await publicFetch(avatar, {
        redirect: 'error',
        signal: AbortSignal.timeout(8000), headers: { Accept: 'image/*' },
      })
      const type = upstream.headers.get('content-type') || ''
      if (upstream.ok && /^image\/(png|jpeg|webp|gif|avif)(;|$)/i.test(type)) {
        response = new Response(upstream.body, { headers: {
          'Content-Type': type, 'Cache-Control': 'public, max-age=86400',
          'X-Content-Type-Options': 'nosniff',
        } })
      } else {
        await upstream.body?.cancel()
        response = new Response('Avatar unavailable', { status: 404, headers: { 'Cache-Control': 'public, max-age=60' } })
      }
    } catch {
      response = new Response('Avatar unavailable', { status: 503, headers: { 'Cache-Control': 'public, max-age=60', 'X-Avatar-Stage': stage } })
    }
    ctx.waitUntil(caches.default.put(key, response.clone()))
    return response
  },
}

async function publicFetch(url, options) {
  for (let i = 0; i < 4; i++) {
    const response = await fetch(url, { ...options, redirect: 'manual' })
    if (![301, 302, 303, 307, 308].includes(response.status)) return response
    const next = new URL(response.headers.get('location'), url)
    await response.body?.cancel()
    if (next.protocol !== 'https:' || !['cash.app', 'franklin-assets.s3.amazonaws.com'].includes(next.hostname) || next.port || next.username || next.password) throw new Error('Unsupported redirect')
    url = next.href
  }
  throw new Error('Too many redirects')
}
