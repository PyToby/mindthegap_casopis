import { defineConfig } from 'astro/config';
import node from '@astrojs/node';
import cloudflare from '@astrojs/cloudflare';

const isCloudflare = process.env.DEPLOY_TARGET === 'cloudflare';

export default defineConfig({
  site: 'https://www.mindthegapcasopis.cz',
  output: 'server',
  // The site does not use astro:assets image transforms, so passthrough avoids
  // an extra Cloudflare Images binding.
  adapter: isCloudflare ? cloudflare({ imageService: 'passthrough' }) : node({ mode: 'standalone' }),
  // Sessions live in PostgreSQL (see src/lib/auth.ts), so Astro's optional
  // Cloudflare KV session bindings are not needed.
  session: false,
  // Origin is checked in src/middleware.ts against the Host header. Astro's built-in
  // check uses the request URL, which the Node adapter falls back to localhost.
  security: { checkOrigin: false },
  ...(isCloudflare ? {} : { server: { host: true, port: 4321 } }),
  vite: {
    define: {
      // Build-time switch so runtime code can pick the Node or Cloudflare path.
      __IS_CLOUDFLARE__: JSON.stringify(isCloudflare),
    },
  },
});
