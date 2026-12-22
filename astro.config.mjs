import 'dotenv/config';
import fs from 'node:fs/promises';
import path from 'node:path';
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

const stealthBundleIntegration = () => ({
  name: 'cendekia-stealth-bundle',
  hooks: {
    'astro:build:setup': ({ target, updateConfig }) => {
      const stripPlugin = {
        name: 'cendekia-strip-bundle-markers',
        generateBundle(_options, bundle) {
          for (const item of Object.values(bundle)) {
            if (item.type === 'asset' && item.fileName.endsWith('.css')) {
              if (typeof item.source === 'string') {
                item.source = item.source.replaceAll('data-astro-cid-', 'data-c-');
              }
            } else if (
              target === 'client' &&
              item.type === 'chunk' &&
              item.fileName.endsWith('.js')
            ) {
              item.code = item.code
                .replaceAll('astro-static-slot', 'ui-static-slot')
                .replaceAll('astro-slot', 'ui-slot')
                .replaceAll('astro:unmount', 'ui:unmount')
                .replaceAll('.__svelte', '.__ui_rt')
                .replaceAll('https://svelte.dev/e/', 'err://ui/')
                .replaceAll('svelte-trusted-html', 'ui-trusted-html')
                .replaceAll('svelte_boundary_', 'ui_boundary_');
            }
          }
        },
      };

      if (target === 'client') {
        updateConfig({
          build: {
            rollupOptions: {
              output: {
                entryFileNames: 'assets/[hash].js',
                chunkFileNames: 'assets/[hash].js',
                assetFileNames: 'assets/[hash][extname]',
              },
            },
          },
          plugins: [stripPlugin],
        });
      } else {
        updateConfig({
          plugins: [stripPlugin],
        });
      }
    },
    'astro:build:done': async () => {
      // Also rewrite any route-level CSS emitted by Astro into dist/client/assets/
      const assetsDir = path.resolve(process.cwd(), 'dist/client/assets');
      try {
        const files = await fs.readdir(assetsDir);
        await Promise.all(
          files
            .filter((name) => name.endsWith('.css'))
            .map(async (name) => {
              const fullPath = path.join(assetsDir, name);
              const css = await fs.readFile(fullPath, 'utf8');
              if (css.includes('data-astro-cid-')) {
                await fs.writeFile(
                  fullPath,
                  css.replaceAll('data-astro-cid-', 'data-c-'),
                  'utf8'
                );
              }
            })
        );
      } catch {
        // Ignore if assetsDir does not exist
      }
    },
  },
});

export default defineConfig({
  output: 'server',
  adapter: node({
    mode: 'standalone',
  }),
  build: {
    assets: 'assets',
  },
  integrations: [
    svelte({
      compilerOptions: {
        cssHash: ({ hash, css }) => `c-${hash(css)}`,
      },
    }),
    stealthBundleIntegration(),
  ],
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
