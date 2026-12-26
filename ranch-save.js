import { validateRanchSave } from './ranch-state.js';

export const RANCH_SAVE_KEY = 'moonshot-ranch:game-save';

export function createRanchSaveStorage(getStorage = () => globalThis.localStorage) {
  function read() {
    try {
      const raw = getStorage().getItem(RANCH_SAVE_KEY);
      if (raw === null) return { status: 'empty' };
      return { ...validateRanchSave(raw), raw };
    } catch {
      return { status: 'unavailable' };
    }
  }

  function write(raw, options) {
    const validation = validateRanchSave(raw);
    if (validation.status !== 'valid') return { status: 'invalid-data', reason: validation.status };
    try {
      const replaceInvalid = options != null && typeof options === 'object' &&
        Object.hasOwn(options, 'replaceInvalid') && options.replaceInvalid === true;
      const storage = getStorage();
      const existing = storage.getItem(RANCH_SAVE_KEY);
      if (existing === raw) return { status: 'saved' };
      if (existing !== null && replaceInvalid !== true && validateRanchSave(existing).status !== 'valid') {
        // Keep the original text available for manual recovery and never autosave over it.
        return { status: 'invalid-existing', raw: existing };
      }
      storage.setItem(RANCH_SAVE_KEY, raw);
      return { status: 'saved' };
    } catch {
      return { status: 'unavailable' };
    }
  }

  return Object.freeze({ read, write });
}
