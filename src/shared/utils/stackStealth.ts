/**
 * Normalizes framework-identifiable HTML, CSS, and client-runtime tokens
 * into generic internal markers so public responses do not advertise Astro/Svelte.
 * Client bundle CSS/JS and SSR HTML must use the exact same token mapping so
 * scoped CSS rules and island hydration remain 100% intact.
 */
export function obfuscateHtmlStackMarkers(html: string): string {
  if (!html) return html;
  return html
    .replaceAll('data-astro-cid-', 'data-c-')
    .replaceAll('data-astro-template', 'data-ui-tpl')
    .replaceAll('astro-static-slot', 'ui-static-slot')
    .replaceAll('astro-slot', 'ui-slot')
    .replaceAll('astro-island', 'ui-island')
    .replaceAll('astro:hydrate', 'ui:hydrate')
    .replaceAll('astro:unmount', 'ui:unmount')
    .replaceAll('astro:after-swap', 'ui:after-swap')
    .replaceAll('astro:end', 'ui:end')
    .replaceAll('astro:load', 'ui:load')
    .replaceAll('astro:visible', 'ui:visible')
    .replaceAll('astro:idle', 'ui:idle')
    .replaceAll('astro:media', 'ui:media')
    .replaceAll('astro:only', 'ui:only')
    .replace(/`astro:\$\{/g, '`ui:${')
    .replace(/\bself\.Astro\b/g, 'self.__UI__')
    .replace(/\bAstro\[([a-zA-Z_$][\w$]*)\]/g, '__UI__[$1]');
}

export function obfuscateClientCssMarkers(css: string): string {
  if (!css) return css;
  return css.replaceAll('data-astro-cid-', 'data-c-');
}

export function obfuscateClientJsMarkers(code: string): string {
  if (!code) return code;
  return code
    .replaceAll('astro-static-slot', 'ui-static-slot')
    .replaceAll('astro-slot', 'ui-slot')
    .replaceAll('astro:unmount', 'ui:unmount')
    .replaceAll('.__svelte', '.__ui_rt')
    .replaceAll('https://svelte.dev/e/', 'err://ui/')
    .replaceAll('svelte-trusted-html', 'ui-trusted-html')
    .replaceAll('svelte_boundary_', 'ui_boundary_');
}
