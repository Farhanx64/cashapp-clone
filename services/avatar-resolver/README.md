# Avatar resolver

Requires Node 24 and Chrome/Chromium. Install with `npm ci` (or set `PUPPETEER_SKIP_DOWNLOAD=true` when Chrome is already installed).

Set `AVATAR_RESOLVER_TOKEN` to a random secret and `PUPPETEER_EXECUTABLE_PATH` to the Chrome binary, then run `npm start`. Defaults to 127.0.0.1:8790; use HOST=0.0.0.0 on a container host.

GET /avatar/ninja with Authorization: Bearer <token> returns image bytes. The service caches successful lookups for 24 hours, caps images at 2 MiB, and accepts one upstream lookup at a time. Keep the token in the host and Worker secret stores.

A local Cloudflare Tunnel is only a temporary test: the computer and both processes must remain running. Test a permanent host before switching production traffic, since Cash App may reject its network.
