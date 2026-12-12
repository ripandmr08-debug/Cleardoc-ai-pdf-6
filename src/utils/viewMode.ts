export const DESKTOP_MODE_STORAGE_KEY = 'cleardoc_desktop_mode_v1';

type StorageLike = Pick<Storage, 'getItem' | 'setItem'>;

function resolveStorage(customStorage?: StorageLike | null): StorageLike | null {
  if (customStorage !== undefined) return customStorage;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

/**
 * Safely reads the persisted Desktop Mode preference from localStorage.
 * Falls back to false (Mobile View) whenever storage is unavailable or invalid.
 */
export function loadDesktopMode(customStorage?: StorageLike | null): boolean {
  const storage = resolveStorage(customStorage);
  if (!storage) return false;
  try {
    const raw = storage.getItem(DESKTOP_MODE_STORAGE_KEY);
    return raw === 'on' || raw === 'true' || raw === '1';
  } catch {
    return false;
  }
}

/**
 * Safely persists the Desktop Mode preference to localStorage.
 * Returns true on success and false if storage throws or is unavailable.
 */
export function saveDesktopMode(enabled: boolean, customStorage?: StorageLike | null): boolean {
  const storage = resolveStorage(customStorage);
  if (!storage) return false;
  try {
    storage.setItem(DESKTOP_MODE_STORAGE_KEY, enabled ? 'on' : 'off');
    return true;
  } catch {
    return false;
  }
}

export interface WorkspaceLayoutClasses {
  mainContainer: string;
  footerContainer: string;
  quickExportContainer: string;
  heroLayout: string;
  coreToolsGrid: string;
  coreToolThirdCard: string;
  shortcutsGrid: string;
  studioSplitGrid: string;
  studioMainCol: string;
  studioSideCol: string;
  twoColGrid: string;
  settingsContainer: string;
}

/**
 * Returns consistent layout classes for Mobile View (false) vs Desktop Mode (true).
 * Desktop Mode uses a spacious max-w-6xl container and multi-column workspace grids.
 */
export function getWorkspaceLayoutClasses(desktopMode: boolean): WorkspaceLayoutClasses {
  if (desktopMode) {
    return {
      mainContainer: 'max-w-6xl mx-auto px-3 sm:px-6 lg:px-8',
      footerContainer: 'max-w-6xl mx-auto px-6 lg:px-8',
      quickExportContainer: 'max-w-6xl mx-auto px-4 sm:px-6 lg:px-8',
      heroLayout: 'flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5 lg:gap-6',
      coreToolsGrid: 'grid grid-cols-2 sm:grid-cols-3 gap-3 sm:gap-4',
      coreToolThirdCard: 'col-span-2 sm:col-span-1',
      shortcutsGrid: 'grid grid-cols-3 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 sm:gap-3',
      studioSplitGrid: 'grid grid-cols-1 lg:grid-cols-12 gap-6 items-start',
      studioMainCol: 'lg:col-span-7 xl:col-span-8',
      studioSideCol: 'lg:col-span-5 xl:col-span-4',
      twoColGrid: 'grid grid-cols-1 lg:grid-cols-2 gap-6',
      settingsContainer: 'max-w-5xl mx-auto space-y-5',
    };
  }

  return {
    mainContainer: 'max-w-2xl mx-auto px-4 sm:px-5',
    footerContainer: 'max-w-2xl mx-auto px-4 sm:px-5',
    quickExportContainer: 'max-w-2xl mx-auto px-4 sm:px-5',
    heroLayout: 'flex flex-col gap-5',
    coreToolsGrid: 'grid grid-cols-1 gap-3',
    coreToolThirdCard: '',
    shortcutsGrid: 'grid grid-cols-2 gap-2.5',
    studioSplitGrid: 'grid grid-cols-1 gap-5 items-start',
    studioMainCol: '',
    studioSideCol: '',
    twoColGrid: 'grid grid-cols-1 gap-5',
    settingsContainer: 'max-w-2xl mx-auto space-y-5',
  };
}
