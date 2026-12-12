import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DESKTOP_MODE_STORAGE_KEY,
  getWorkspaceLayoutClasses,
  loadDesktopMode,
  saveDesktopMode,
} from './viewMode';

function createMemoryStorage(initial: Record<string, string> = {}) {
  const store = new Map<string, string>(Object.entries(initial));
  return {
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null;
    },
    setItem(key: string, value: string) {
      store.set(key, value);
    },
  };
}

test('loadDesktopMode defaults to false when unset or invalid', () => {
  assert.equal(loadDesktopMode(createMemoryStorage()), false);
  assert.equal(loadDesktopMode(createMemoryStorage({ [DESKTOP_MODE_STORAGE_KEY]: 'off' })), false);
  assert.equal(loadDesktopMode(createMemoryStorage({ [DESKTOP_MODE_STORAGE_KEY]: 'invalid' })), false);
  assert.equal(loadDesktopMode(null), false);
});

test('loadDesktopMode returns true for persisted enabled values', () => {
  assert.equal(loadDesktopMode(createMemoryStorage({ [DESKTOP_MODE_STORAGE_KEY]: 'on' })), true);
  assert.equal(loadDesktopMode(createMemoryStorage({ [DESKTOP_MODE_STORAGE_KEY]: 'true' })), true);
  assert.equal(loadDesktopMode(createMemoryStorage({ [DESKTOP_MODE_STORAGE_KEY]: '1' })), true);
});

test('saveDesktopMode and loadDesktopMode round-trip safely and handle storage errors', () => {
  const mem = createMemoryStorage();
  assert.equal(saveDesktopMode(true, mem), true);
  assert.equal(loadDesktopMode(mem), true);
  assert.equal(saveDesktopMode(false, mem), true);
  assert.equal(loadDesktopMode(mem), false);

  const throwingStorage = {
    getItem() {
      throw new Error('SecurityError');
    },
    setItem() {
      throw new Error('QuotaExceededError');
    },
  };
  assert.equal(loadDesktopMode(throwingStorage), false);
  assert.equal(saveDesktopMode(true, throwingStorage), false);
  assert.equal(saveDesktopMode(true, null), false);
});

test('getWorkspaceLayoutClasses returns wider max-w-6xl multi-column layout in Desktop Mode', () => {
  const mobile = getWorkspaceLayoutClasses(false);
  const desktop = getWorkspaceLayoutClasses(true);

  assert.match(mobile.mainContainer, /\bmax-w-2xl\b/);
  assert.match(mobile.coreToolsGrid, /\bgrid-cols-1\b/);
  assert.match(mobile.studioSplitGrid, /\bgrid-cols-1\b/);
  assert.doesNotMatch(mobile.studioSplitGrid, /lg:grid-cols-12/);

  assert.match(desktop.mainContainer, /\bmax-w-6xl\b/);
  assert.match(desktop.coreToolsGrid, /\bsm:grid-cols-3\b/);
  assert.match(desktop.shortcutsGrid, /\blg:grid-cols-5\b/);
  assert.match(desktop.studioSplitGrid, /\blg:grid-cols-12\b/);
  assert.match(desktop.twoColGrid, /\blg:grid-cols-2\b/);
});
