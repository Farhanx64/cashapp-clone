const http = require('node:http')
const { timingSafeEqual } = require('node:crypto')
const createUnavatar = require('@unavatar/core')
const token = process.env.AVATAR_RESOLVER_TOKEN
if (!token) throw new Error('AVATAR_RESOLVER_TOKEN is required')
const resolver = createUnavatar({ constants: { REQUEST_TIMEOUT: 20000 } })
const cache = new Map()
let busy = false
const authorized = value => {
 const a = Buffer.from(value || ''), b = Buffer.from(`Bearer ${token}`)
 return a.length === b.length && timingSafeEqual(a, b)
}
const server = http.createServer(async (req, res) => {
 const send = (status, body, headers = {}) => { res.writeHead(status, {'Cache-Control':'no-store', ...headers}); res.end(body) }
 if (!authorized(req.headers.authorization)) return send(401, 'Unauthorized')
 const match = /^\/avatar\/([a-z0-9]{1,20})$/.exec(req.url)
 if (req.method !== 'GET' || !match) return send(404, 'Not found')
 const tag = match[1], cached = cache.get(tag)
 if (cached && cached.expires > Date.now()) return send(200, cached.bytes, {'Content-Type':cached.type})
 if (busy) return send(503, 'Resolver busy', {'Retry-After':'3'})
 busy = true
 try {
   const result = await resolver.cashapp(tag)
   if (!result || result.type !== 'url') return send(404, 'Avatar unavailable')
   const url = new URL(result.data)
   if (url.protocol !== 'https:' || url.hostname !== 'franklin-assets.s3.amazonaws.com' || url.port || url.username || url.password) return send(502, 'Unsupported image source')
   const image = await fetch(url, {redirect:'error', signal:AbortSignal.timeout(8000)})
   const type = image.headers.get('content-type') || ''
   if (!image.ok || !/^image\/(jpeg|png|webp|gif|avif)(;|$)/i.test(type)) { await image.body?.cancel(); return send(502, 'Invalid image') }
   const chunks=[]; let size=0
   for await (const chunk of image.body) { size+=chunk.length; if(size>2*1024*1024) throw Error('Image too large'); chunks.push(chunk) }
   const bytes=Buffer.concat(chunks)
   if (cache.size>=100) cache.delete(cache.keys().next().value)
   cache.set(tag,{bytes,type,expires:Date.now()+86400000})
   send(200,bytes,{'Content-Type':type})
 } catch (err) { console.error('Avatar lookup failed:',err.message); send(502,'Lookup failed') }
 finally { busy=false }
})
server.listen(Number(process.env.PORT || 8790),process.env.HOST || '127.0.0.1',()=>console.log('Avatar resolver listening'))
