/// <reference path="../.astro/types.d.ts" />
/// <reference types="astro/client" />

import type { WorkspaceMode } from '@/shared/constants/platform';
import type { SessionPayload } from '@/shared/infrastructure/security';

declare global {
  namespace App {
    interface Locals {
      user: SessionPayload | null;
      workspaceMode: WorkspaceMode;
    }
  }
}

export {};
