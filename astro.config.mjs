import 'dotenv/config';
import { defineConfig } from 'astro/config';
import node from '@astrojs/node';
import svelte from '@astrojs/svelte';

const allowedDomains = [
  { hostname: 'akademik.fishiden.com', protocol: 'https' },
  { hostname: 'akademicendekia.com', protocol: 'https' },
  { hostname: 'akademicendekia.com', protocol: 'http' },
  { hostname: 'www.akademicendekia.com', protocol: 'https' },
  { hostname: 'localhost', protocol: 'http' },
  { hostname: '127.0.0.1', protocol: 'http' },
];

const configuredAppUrl = process.env.APP_URL?.trim();
if (configuredAppUrl) {
  try {
    const parsed = new URL(configuredAppUrl);
    const protocol = parsed.protocol.replace(':', '');
    if (
      !allowedDomains.some(
        (d) => d.hostname === parsed.hostname && d.protocol === protocol
      )
    ) {
      allowedDomains.push({ hostname: parsed.hostname, protocol });
    }
  } catch {
    // Ignore malformed APP_URL during config load
  }
}

export default defineConfig({
  output: 'server',
  adapter: node({
    mode: 'standalone',
  }),
  integrations: [svelte()],
  vite: {
    optimizeDeps: {
      include: ['ckeditor5', 'ckeditor5/translations/id.js', 'dompurify'],
    },
  },
  security: {
    checkOrigin: true,
    allowedDomains,
  },
  server: {
    host: '127.0.0.1',
    port: 4321,
  },
});
