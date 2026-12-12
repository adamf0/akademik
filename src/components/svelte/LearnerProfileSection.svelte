<script lang="ts">
  import Icon from '@/components/icons/Icon.svelte';
  import type { PublicUser } from '@/modules/auth/domain/User';

  interface Props {
    initialProfile: PublicUser;
  }

  let { initialProfile }: Props = $props();

  const skipStorageKey = `cendekia_learner_profile_skipped_${initialProfile.id}`;
  let dismissed = $state(false);

  $effect(() => {
    if (!initialProfile.profileCompleted && typeof window !== 'undefined') {
      if (window.localStorage.getItem(skipStorageKey) === '1') {
        dismissed = true;
      }
    }
  });

  function dismissPrompt() {
    dismissed = true;
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(skipStorageKey, '1');
    }
  }
</script>

{#if !initialProfile.profileCompleted && !dismissed}
  <aside class="profile-nudge-bar" aria-label="Pengingat lengkapi data pribadi">
    <div class="nudge-copy">
      <span class="status-tag status-tag--free">Opsional</span>
      <p>
        Lengkapi data pribadi Anda agar nama dan identitas pada sertifikat kelulusan lebih akurat.
      </p>
    </div>
    <div class="nudge-actions">
      <a href="/profil" class="btn btn-secondary btn-sm">
        <Icon name="user-badge" size={15} />
        Lengkapi Data Pribadi
      </a>
      <button
        type="button"
        class="nudge-dismiss-btn"
        onclick={dismissPrompt}
      >
        Lewati
      </button>
    </div>
  </aside>
{/if}

<style>
  .profile-nudge-bar {
    margin-block-end: 1.5rem;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.85rem;
    padding: 0.85rem 1.15rem;
    background-color: var(--surface-paper);
    border: 1px solid var(--border-hairline);
    border-radius: var(--radius-md);
  }

  .nudge-copy {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.65rem;
    min-width: 0;
    flex: 1;
  }

  .nudge-copy p {
    margin: 0;
    font-size: var(--text-sm);
    color: var(--ink-secondary);
  }

  .nudge-actions {
    display: flex;
    align-items: center;
    gap: 0.65rem;
    flex-shrink: 0;
  }

  .nudge-dismiss-btn {
    border: 0;
    background: transparent;
    color: var(--ink-secondary);
    font: inherit;
    font-size: var(--text-xs);
    font-weight: 600;
    min-height: 36px;
    padding: 0.25rem 0.5rem;
    cursor: pointer;
  }

  .nudge-dismiss-btn:hover {
    color: var(--ink-primary);
    text-decoration: underline;
  }
</style>
