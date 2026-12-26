export const INPUT_MODE_KEY = 'moonshot-ranch:input-mode';

export function createInputMode({
  getStorage = () => globalThis.localStorage,
  matchMedia = query => globalThis.matchMedia?.(query),
} = {}) {
  const choices = new Set(['auto', 'pc', 'phone']);
  const media = ['(pointer: coarse)', '(any-pointer: coarse)', '(any-hover: hover)'].map(query => {
    try { return matchMedia(query); } catch { return null; }
  });
  const listeners = new Set();
  let selected = 'auto';
  let canPersist = true;
  try {
    const saved = getStorage().getItem(INPUT_MODE_KEY);
    if (choices.has(saved)) selected = saved;
  } catch {
    canPersist = false;
  }

  function get() {
    const detected = media[0]?.matches || (media[1]?.matches && !media[2]?.matches) ? 'phone' : 'pc';
    return { selected, effective: selected === 'auto' ? detected : selected, canPersist };
  }
  let previous = get();
  function notify() {
    const current = get();
    if (current.selected === previous.selected && current.effective === previous.effective &&
        current.canPersist === previous.canPersist) return;
    previous = current;
    for (const listener of listeners) listener(current);
  }
  for (const item of media) {
    if (item?.addEventListener) item.addEventListener('change', notify);
    else item?.addListener?.(notify);
  }

  return {
    get,
    select(value) {
      if (!choices.has(value)) return get();
      selected = value;
      try {
        getStorage().setItem(INPUT_MODE_KEY, selected);
        canPersist = true;
      } catch {
        canPersist = false;
      }
      notify();
      return get();
    },
    subscribe(listener) {
      listeners.add(listener);
      listener(get());
      return () => listeners.delete(listener);
    },
  };
}
