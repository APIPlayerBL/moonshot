// Loaded only in the Yandex profile. The standalone/local profiles do not import this module.
import { setPlatformPaused } from '../platform-pause.js';

export function createYandexLifecycle({
  win = globalThis.window, doc = globalThis.document, updatePause = setPlatformPaused, createSession,
} = {}) {
  let sdk = null, firstFrame = false, announced = false, playing = false, starting = false, stopped = false;
  let sdkPaused = false, localPaused = false, paused = false, pageActive = true;
  const sdkTag = doc?.getElementById('moonshot-yandex-sdk');
  const inventory = doc?.getElementById('inventoryDialog');

  function run(owner, method, ...args) {
    try {
      if (typeof owner?.[method] === 'function') Promise.resolve(owner[method](...args)).catch(() => {});
    } catch { /* Optional platform integration must not block the game. */ }
  }
  function focused() {
    return Boolean(pageActive && doc?.visibilityState !== 'hidden' && doc?.hasFocus?.());
  }
  const session = createSession?.({
    canInteract: () => !stopped && !sdkPaused && focused(),
    setPaused(value) {
      if (stopped || localPaused === Boolean(value)) return;
      localPaused = Boolean(value);
      reconcilePause();
    },
  });
  function sync() {
    if (!sdk || !firstFrame || stopped) return;
    if (!announced) {
      announced = true;
      run(sdk.features?.LoadingAPI, 'ready');
    }
    const menuOpen = Boolean(inventory?.open || doc?.querySelector?.('dialog[open]'));
    const next = focused() && !paused && !menuOpen;
    if (next !== playing) {
      playing = next;
      run(sdk.features?.GameplayAPI, playing ? 'start' : 'stop');
    }
  }
  function reconcilePause() {
    const next = sdkPaused || localPaused;
    if (next !== paused) {
      paused = next;
      updatePause(paused);
    }
    sync();
  }
  function onPause() {
    if (sdkPaused || stopped) return;
    sdkPaused = true;
    reconcilePause();
  }
  function onResume() {
    if (!sdkPaused || stopped) return;
    sdkPaused = false;
    reconcilePause();
    if (!localPaused && focused()) run(session, 'refresh');
  }
  function unavailable() {
    if (!stopped && !sdk) run(session, 'markUnavailable');
  }
  function initialize() {
    if (starting || stopped || typeof win?.YaGames?.init !== 'function') return;
    starting = true;
    Promise.resolve().then(() => win.YaGames.init()).then(result => {
      if (stopped) return;
      if (!result) { unavailable(); return; }
      sdk = result;
      // The platform can show startup ads even when the game never calls an ad API.
      run(sdk, 'on', 'game_api_pause', onPause);
      run(sdk, 'on', 'game_api_resume', onResume);
      run(session, 'initialize', sdk);
      sync();
    }).catch(unavailable);
  }
  function onSDKLoad() {
    initialize();
    if (!starting) unavailable();
  }
  function frame() {
    firstFrame = true;
    sync();
  }
  function onFocused() {
    sync();
    if (sdk && !stopped && !sdkPaused && !localPaused && focused()) run(session, 'refresh');
  }
  function onPageHide(event) {
    if (event.persisted) {
      pageActive = false;
      sync();
    } else dispose();
  }
  function onPageShow() {
    pageActive = true;
    onFocused();
  }
  function dispose() {
    if (stopped) return;
    stopped = true;
    if (playing) run(sdk?.features?.GameplayAPI, 'stop');
    playing = false;
    run(sdk, 'off', 'game_api_pause', onPause);
    run(sdk, 'off', 'game_api_resume', onResume);
    run(session, 'dispose');
    if (paused) updatePause(false);
    sdkPaused = localPaused = paused = false;
    sdkTag?.removeEventListener('load', onSDKLoad);
    sdkTag?.removeEventListener('error', unavailable);
    win?.removeEventListener('focus', onFocused);
    win?.removeEventListener('blur', sync);
    win?.removeEventListener('pagehide', onPageHide);
    win?.removeEventListener('pageshow', onPageShow);
    doc?.removeEventListener('visibilitychange', onFocused);
  }

  sdkTag?.addEventListener('load', onSDKLoad, { once: true });
  sdkTag?.addEventListener('error', unavailable, { once: true });
  win?.addEventListener('focus', onFocused);
  win?.addEventListener('blur', sync);
  win?.addEventListener('pagehide', onPageHide);
  win?.addEventListener('pageshow', onPageShow);
  doc?.addEventListener('visibilitychange', onFocused);
  initialize();
  if (!starting && (!sdkTag || doc?.readyState === 'complete')) unavailable();
  return Object.freeze({ frame, dispose });
}

let profile;
export function beginYandexProfile() {
  profile ??= createYandexLifecycle();
}
export function reportYandexFrame() {
  beginYandexProfile();
  profile.frame();
}
