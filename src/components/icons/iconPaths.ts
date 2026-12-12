/**
 * Bespoke Architectural Duotone SVG Icon Registry for Cendekia.
 * Custom-drawn geometric paths (NOT Lucide or generic icon libraries).
 */
export type IconName =
  | 'brand-mark'
  | 'play-frame'
  | 'lock-closed'
  | 'unlock-preview'
  | 'bank-ledger'
  | 'invoice-mail'
  | 'seal-certificate'
  | 'verify-check'
  | 'download-doc'
  | 'layers-module'
  | 'creator-studio'
  | 'menu-grid'
  | 'close-mark'
  | 'search-lens'
  | 'clock-dial'
  | 'user-badge'
  | 'arrow-right'
  | 'copy-clip'
  | 'plus-mark'
  | 'trash-bin'
  | 'eye-open'
  | 'eye-closed'
  | 'alert-diamond'
  | 'external-link'
  | 'upload-video'
  | 'link-url'
  | 'chevron-down'
  | 'logout-door'
  | 'edit-pen';

export interface IconGeometry {
  accentShapes: string;
  strokePaths: string;
}

export const CENDEKIA_ICONS: Record<IconName, IconGeometry> = {
  'brand-mark': {
    accentShapes:
      '<polygon points="12,3 21,8 21,16 12,21 3,16 3,8" fill="currentColor" opacity="0.14"/>',
    strokePaths:
      '<polygon points="12,3 21,8 21,16 12,21 3,16 3,8"/><path d="M12 3v18M7.5 10.5L12 8l4.5 2.5v3L12 16l-4.5-2.5z"/>',
  },
  'play-frame': {
    accentShapes: '<rect x="3" y="5" width="18" height="14" rx="1.5" fill="currentColor" opacity="0.13"/>',
    strokePaths: '<rect x="3" y="5" width="18" height="14" rx="1.5"/><polygon points="10,9 16,12 10,15" fill="currentColor"/>',
  },
  'lock-closed': {
    accentShapes: '<rect x="5" y="11" width="14" height="10" rx="1.5" fill="currentColor" opacity="0.15"/>',
    strokePaths: '<rect x="5" y="11" width="14" height="10" rx="1.5"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/><path d="M12 14.5v3"/>',
  },
  'unlock-preview': {
    accentShapes: '<rect x="5" y="11" width="14" height="10" rx="1.5" fill="currentColor" opacity="0.16"/>',
    strokePaths: '<rect x="5" y="11" width="14" height="10" rx="1.5"/><path d="M8 11V8a4 4 0 0 1 7.5-1.8"/><path d="M10.5 14.5l2 2 3-3"/>',
  },
  'bank-ledger': {
    accentShapes: '<polygon points="12,3 21,8 3,8" fill="currentColor" opacity="0.18"/>',
    strokePaths: '<polygon points="12,3 21,8 3,8"/><path d="M5 10v8M9.5 10v8M14.5 10v8M19 10v8M3 20h18"/>',
  },
  'invoice-mail': {
    accentShapes: '<rect x="3" y="5" width="18" height="14" rx="1.5" fill="currentColor" opacity="0.14"/>',
    strokePaths: '<rect x="3" y="5" width="18" height="14" rx="1.5"/><path d="M3.5 6.5L12 13l8.5-6.5"/><path d="M7 15h4"/>',
  },
  'seal-certificate': {
    accentShapes: '<circle cx="12" cy="9.5" r="5.5" fill="currentColor" opacity="0.18"/>',
    strokePaths: '<circle cx="12" cy="9.5" r="5.5"/><path d="M9.5 9.5l1.7 1.7 3.3-3.4"/><path d="M9 14.5L7.5 21l4.5-2.2L16.5 21 15 14.5"/>',
  },
  'verify-check': {
    accentShapes: '<polygon points="12,2.5 20.5,7 20.5,17 12,21.5 3.5,17 3.5,7" fill="currentColor" opacity="0.16"/>',
    strokePaths: '<polygon points="12,2.5 20.5,7 20.5,17 12,21.5 3.5,17 3.5,7"/><path d="M8.5 12.2l2.4 2.4 4.8-5"/>',
  },
  'download-doc': {
    accentShapes: '<rect x="4" y="16" width="16" height="4" rx="1" fill="currentColor" opacity="0.16"/>',
    strokePaths: '<path d="M12 4v10.5M8 11l4 4 4-4"/><path d="M4 16v3.5h16V16"/>',
  },
  'layers-module': {
    accentShapes: '<polygon points="12,4 21,8.5 12,13 3,8.5" fill="currentColor" opacity="0.18"/>',
    strokePaths: '<polygon points="12,4 21,8.5 12,13 3,8.5"/><path d="M3 13l9 4.5 9-4.5"/><path d="M3 17l9 4.5 9-4.5"/>',
  },
  'creator-studio': {
    accentShapes: '<rect x="3" y="4" width="18" height="12" rx="1.5" fill="currentColor" opacity="0.14"/>',
    strokePaths: '<rect x="3" y="4" width="18" height="12" rx="1.5"/><path d="M8 20h8M12 16v4M7 10h4M7 13h7"/>',
  },
  'menu-grid': {
    accentShapes: '',
    strokePaths: '<path d="M4 6.5h16M4 12h16M4 17.5h10"/>',
  },
  'close-mark': {
    accentShapes: '',
    strokePaths: '<path d="M6 6l12 12M18 6L6 18"/>',
  },
  'search-lens': {
    accentShapes: '<circle cx="10.5" cy="10.5" r="6" fill="currentColor" opacity="0.12"/>',
    strokePaths: '<circle cx="10.5" cy="10.5" r="6"/><path d="M15.2 15.2L20 20"/>',
  },
  'clock-dial': {
    accentShapes: '<circle cx="12" cy="12" r="8.5" fill="currentColor" opacity="0.12"/>',
    strokePaths: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3.2 2"/>',
  },
  'user-badge': {
    accentShapes: '<circle cx="12" cy="8.5" r="3.5" fill="currentColor" opacity="0.16"/>',
    strokePaths: '<circle cx="12" cy="8.5" r="3.5"/><path d="M5 19.5c1.2-3.4 3.8-5 7-5s5.8 1.6 7 5"/>',
  },
  'arrow-right': {
    accentShapes: '',
    strokePaths: '<path d="M5 12h13.5M13.5 6.5L19 12l-5.5 5.5"/>',
  },
  'copy-clip': {
    accentShapes: '<rect x="8" y="8" width="11" height="12" rx="1.2" fill="currentColor" opacity="0.14"/>',
    strokePaths: '<rect x="8" y="8" width="11" height="12" rx="1.2"/><path d="M5 15.5V5.2A1.2 1.2 0 0 1 6.2 4H15"/>',
  },
  'plus-mark': {
    accentShapes: '',
    strokePaths: '<path d="M12 5v14M5 12h14"/>',
  },
  'trash-bin': {
    accentShapes: '<path d="M7 8h10l-.8 12H7.8z" fill="currentColor" opacity="0.14"/>',
    strokePaths: '<path d="M4.5 7.5h15M9 7.5V5h6v2.5M7 7.5l.8 12h8.4l.8-12"/>',
  },
  'eye-open': {
    accentShapes: '<circle cx="12" cy="12" r="2.8" fill="currentColor" opacity="0.22"/>',
    strokePaths: '<path d="M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6z"/><circle cx="12" cy="12" r="2.8"/>',
  },
  'eye-closed': {
    accentShapes: '',
    strokePaths: '<path d="M3 12s3.5-6 9-6c1.9 0 3.6.7 5 1.7M21 12s-3.5 6-9 6c-1.9 0-3.6-.7-5-1.7M4 4l16 16"/>',
  },
  'alert-diamond': {
    accentShapes: '<polygon points="12,3 21,12 12,21 3,12" fill="currentColor" opacity="0.16"/>',
    strokePaths: '<polygon points="12,3 21,12 12,21 3,12"/><path d="M12 8.2v4.8M12 16h.01"/>',
  },
  'external-link': {
    accentShapes: '<rect x="4" y="8" width="12" height="12" rx="1.2" fill="currentColor" opacity="0.14"/>',
    strokePaths: '<path d="M14 4h6v6M20 4l-9 9"/><path d="M16 13v6.5a.5.5 0 0 1-.5.5h-11a.5.5 0 0 1-.5-.5v-11a.5.5 0 0 1 .5-.5H11"/>',
  },
  'upload-video': {
    accentShapes: '<rect x="4" y="16" width="16" height="4" rx="1" fill="currentColor" opacity="0.16"/>',
    strokePaths: '<path d="M12 14.5V4M8 8l4-4 4 4"/><path d="M4 16v3.5h16V16"/>',
  },
  'link-url': {
    accentShapes: '<rect x="3" y="9" width="8" height="6" rx="3" fill="currentColor" opacity="0.14"/><rect x="13" y="9" width="8" height="6" rx="3" fill="currentColor" opacity="0.14"/>',
    strokePaths: '<path d="M10 15H7a3 3 0 0 1 0-6h3M14 9h3a3 3 0 0 1 0 6h-3M9 12h6"/>',
  },
  'chevron-down': {
    accentShapes: '',
    strokePaths: '<path d="M6.5 9.5L12 15l5.5-5.5"/>',
  },
  'logout-door': {
    accentShapes: '<rect x="4" y="4" width="9" height="16" rx="1.2" fill="currentColor" opacity="0.14"/>',
    strokePaths: '<path d="M13 4H5.2A1.2 1.2 0 0 0 4 5.2v13.6A1.2 1.2 0 0 0 5.2 20H13"/><path d="M10 12h10M16.5 8.5L20 12l-3.5 3.5"/>',
  },
  'edit-pen': {
    accentShapes: '<polygon points="15.5,4.5 19.5,8.5 9.5,18.5 5.5,18.5 5.5,14.5" fill="currentColor" opacity="0.15"/>',
    strokePaths: '<path d="M15.5 4.5l4 4L9.5 18.5H5.5v-4L15.5 4.5z"/><path d="M13.2 6.8l4 4M4.5 21h15"/>',
  },
};
