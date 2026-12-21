<script lang="ts">
  import { onMount } from 'svelte';
  import type { ClassicEditor } from 'ckeditor5';
  import 'ckeditor5/ckeditor5.css';

  interface Props {
    value?: string;
    id?: string;
    ariaLabelledBy?: string;
    placeholder?: string;
    disabled?: boolean;
  }

  let {
    value = $bindable(''),
    id = 'lesson-summary-editor',
    ariaLabelledBy,
    placeholder = 'Tulis ringkasan materi, poin penting, daftar langkah, atau referensi tambahan...',
    disabled = false,
  }: Props = $props();

  let hostEl = $state<HTMLDivElement | null>(null);
  let editorInstance: ClassicEditor | null = null;
  let editorReady = $state(false);
  let lastEmittedValue = '';
  let loadingEditor = $state(true);
  let editorFailed = $state(false);
  let retryAttempt = $state(0);

  async function importCkEditorModulesWithRetry(maxAttempts = 3) {
    let lastError: unknown;
    for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
      try {
        const [ck, idLocaleModule] = await Promise.all([
          import('ckeditor5'),
          import('ckeditor5/translations/id.js').catch(() => null),
        ]);
        return { ck, idLocale: idLocaleModule?.default ?? null };
      } catch (err) {
        lastError = err;
        if (attempt < maxAttempts) {
          await new Promise((resolve) => setTimeout(resolve, 450 * attempt));
        }
      }
    }
    throw lastError;
  }

  async function createEditorInstance(el: HTMLDivElement, maxAttempts: number) {
    const { ck, idLocale } = await importCkEditorModulesWithRetry(maxAttempts);
    return ck.ClassicEditor.create(el, {
      licenseKey: 'GPL',
      language: idLocale ? 'id' : 'en',
      translations: idLocale ? [idLocale] : [],
      initialData: value || '',
      placeholder,
      plugins: [
        ck.Essentials,
        ck.Paragraph,
        ck.Autoformat,
        ck.Bold,
        ck.Italic,
        ck.Underline,
        ck.Strikethrough,
        ck.Code,
        ck.Heading,
        ck.List,
        ck.Link,
        ck.BlockQuote,
        ck.CodeBlock,
        ck.HorizontalLine,
        ck.Table,
        ck.TableToolbar,
        ck.RemoveFormat,
      ],
      toolbar: {
        items: [
          'heading',
          '|',
          'bold',
          'italic',
          'underline',
          'strikethrough',
          'code',
          '|',
          'bulletedList',
          'numberedList',
          'blockQuote',
          'codeBlock',
          '|',
          'link',
          'insertTable',
          'horizontalLine',
          '|',
          'removeFormat',
          'undo',
          'redo',
        ],
        shouldNotGroupWhenFull: false,
      },
      heading: {
        options: [
          { model: 'paragraph', title: 'Paragraf', class: 'ck-heading_paragraph' },
          { model: 'heading3', view: 'h3', title: 'Subjudul', class: 'ck-heading_heading3' },
          { model: 'heading4', view: 'h4', title: 'Subjudul Kecil', class: 'ck-heading_heading4' },
        ],
      },
      link: {
        defaultProtocol: 'https://',
        addTargetToExternalLinks: true,
        decorators: {
          openInNewTab: {
            mode: 'automatic',
            callback: (url: string | null) => Boolean(url && /^https?:\/\//i.test(url)),
            attributes: {
              target: '_blank',
              rel: 'noopener noreferrer nofollow',
            },
          },
        },
      },
      table: {
        contentToolbar: ['tableColumn', 'tableRow', 'mergeTableCells'],
      },
    });
  }

  function attachEditorInstance(instance: ClassicEditor) {
    editorInstance = instance;
    lastEmittedValue = instance.getData();
    editorReady = true;
    if (disabled) {
      instance.enableReadOnlyMode('form-disabled');
    }
    instance.model.document.on('change:data', () => {
      const nextHtml = instance.getData();
      lastEmittedValue = nextHtml;
      value = nextHtml;
    });
  }

  let isMounted = true;

  async function initEditor(maxAttempts: number) {
    if (!hostEl || typeof window === 'undefined') return;
    loadingEditor = true;
    editorFailed = false;
    editorReady = false;

    try {
      const instance = await createEditorInstance(hostEl, maxAttempts);
      if (!isMounted) {
        await instance.destroy();
        return;
      }
      attachEditorInstance(instance);
      loadingEditor = false;
    } catch (err) {
      console.error('[LessonRichTextEditor] CKEditor init failed:', err);
      if (isMounted) {
        editorFailed = true;
        loadingEditor = false;
      }
    }
  }

  onMount(() => {
    isMounted = true;
    void initEditor(3);

    return () => {
      isMounted = false;
      editorReady = false;
      const toDestroy = editorInstance;
      editorInstance = null;
      if (toDestroy) {
        void toDestroy.destroy().catch(() => {});
      }
    };
  });

  async function retryLoadEditor() {
    retryAttempt += 1;
    editorFailed = false;
    loadingEditor = true;
    await new Promise((resolve) => requestAnimationFrame(() => resolve(undefined)));
    await initEditor(2);
  }

  $effect(() => {
    const incoming = value ?? '';
    if (!editorReady || !editorInstance) return;
    if (incoming !== lastEmittedValue && editorInstance.getData() !== incoming) {
      lastEmittedValue = incoming;
      editorInstance.setData(incoming);
    }
  });

  $effect(() => {
    if (!editorReady || !editorInstance) return;
    if (disabled) {
      editorInstance.enableReadOnlyMode('form-disabled');
    } else {
      editorInstance.disableReadOnlyMode('form-disabled');
    }
  });
</script>

<div class="ck-wrapper" aria-labelledby={ariaLabelledBy}>
  {#if editorFailed}
    <div class="ck-fallback-notice" role="status">
      <span>Editor CKEditor gagal dimuat sementara. Anda tetap dapat mengetik di bawah atau muat ulang editor.</span>
      <button type="button" class="btn btn-secondary btn-sm" onclick={retryLoadEditor}>
        Muat Ulang CKEditor {retryAttempt > 0 ? `(${retryAttempt})` : ''}
      </button>
    </div>
    <textarea
      {id}
      class="textarea"
      rows="5"
      {placeholder}
      {disabled}
      bind:value
    ></textarea>
  {:else}
    {#if loadingEditor}
      <div class="ck-loading-shell" role="status" aria-live="polite">
        Memuat editor CKEditor...
      </div>
    {/if}
    <div {id} class="ck-host" class:ck-host--hidden={loadingEditor} bind:this={hostEl}></div>
  {/if}
</div>

<style>
  .ck-wrapper {
    width: 100%;
    min-width: 0;
  }

  .ck-fallback-notice {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.6rem;
    padding: 0.65rem 0.85rem;
    margin-block-end: 0.5rem;
    border: 1px solid #ebd0ac;
    border-radius: var(--radius-md);
    background-color: var(--status-pending-bg);
    color: var(--status-pending);
    font-size: var(--text-xs);
    font-weight: 600;
  }

  .ck-loading-shell {
    min-height: 170px;
    padding: 1rem;
    border: 1px solid var(--border-strong);
    border-radius: var(--radius-md);
    background-color: var(--surface-white);
    color: var(--ink-secondary);
    font-size: var(--text-sm);
    display: flex;
    align-items: center;
  }

  .ck-host--hidden {
    display: none;
  }

  .ck-wrapper :global(.ck-editor) {
    --ck-border-radius: var(--radius-md);
    --ck-color-base-border: var(--border-strong);
    --ck-color-focus-border: var(--surface-teal);
    --ck-color-toolbar-border: var(--border-hairline);
    --ck-color-toolbar-background: var(--surface-parchment);
    --ck-color-base-background: var(--surface-white);
    --ck-color-text: var(--ink-primary);
    --ck-focus-ring: 1px solid var(--surface-teal);
    --ck-focus-outer-shadow: 0 0 0 3px rgba(15, 61, 62, 0.14);
    font-family: var(--font-body);
  }

  .ck-wrapper :global(.ck-editor__editable_inline) {
    min-height: 170px;
    max-height: 420px;
    padding-inline: 1rem;
    font-size: var(--text-sm);
    line-height: 1.65;
    color: var(--ink-primary);
  }

  .ck-wrapper :global(.ck-content h3) {
    font-family: var(--font-display);
    font-size: 1.15rem;
    margin-block: 0.9rem 0.4rem;
    color: var(--ink-primary);
  }

  .ck-wrapper :global(.ck-content h4) {
    font-family: var(--font-body);
    font-size: 1rem;
    font-weight: 700;
    margin-block: 0.75rem 0.35rem;
    color: var(--ink-primary);
  }

  .ck-wrapper :global(.ck-content blockquote) {
    border-inline-start: 3px solid var(--surface-teal);
    background-color: var(--surface-canvas);
    padding: 0.6rem 0.9rem;
    margin-block: 0.75rem;
    font-style: normal;
    color: var(--ink-secondary);
  }

  .ck-wrapper :global(.ck-content code) {
    font-family: var(--font-mono);
    font-size: 0.85em;
    background-color: var(--surface-parchment);
    padding: 0.1rem 0.35rem;
    border-radius: var(--radius-sm);
  }

  .ck-wrapper :global(.ck-content pre) {
    font-family: var(--font-mono);
    font-size: 0.82rem;
    background-color: var(--surface-teal-deep);
    color: var(--ink-on-teal);
    padding: 0.85rem 1rem;
    border-radius: var(--radius-md);
    overflow-x: auto;
  }

  .ck-wrapper :global(.ck-content pre code) {
    background: transparent;
    color: inherit;
    padding: 0;
  }

  .ck-wrapper :global(.ck-content a) {
    color: var(--accent-terracotta);
    text-decoration: underline;
    text-underline-offset: 3px;
  }
</style>
