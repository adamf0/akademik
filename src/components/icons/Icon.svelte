<script lang="ts">
  import { CENDEKIA_ICONS, type IconName } from '@/components/icons/iconPaths';

  interface Props {
    name: IconName;
    size?: number;
    className?: string;
  }

  let { name, size = 20, className = '' }: Props = $props();
  const icon = $derived(CENDEKIA_ICONS[name]);
</script>

<svg
  width={size}
  height={size}
  viewBox="0 0 24 24"
  fill="none"
  stroke="currentColor"
  stroke-width="1.75"
  stroke-linecap="square"
  stroke-linejoin="miter"
  aria-hidden="true"
  class={className}
>
  {@html icon.accentShapes}
  {@html icon.strokePaths}
</svg>
