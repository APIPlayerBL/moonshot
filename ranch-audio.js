export const RANCH_AUDIO_PREF_KEY = 'moonshot-ranch:audio-prefs:v1';
export const RANCH_AUDIO_DEFAULT_VOLUME = .35;
const HEADROOM = .65;
const MAX_VOICES = 2;
const MAX_EVENT_IDS = 64;
const SILENT_EDGE = .0001;
const ACTIVATION_EVENTS = new Set(['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'touchend', 'click', 'keydown']);
const TONES = Object.freeze({
  catch: Object.freeze({ shape: 'triangle', start: 523.25, middle: 659.25, end: 783.99, time: .145, gain: .31 }),
  coin: Object.freeze({ shape: 'sine', start: 739.99, middle: 987.77, end: 1108.73, time: .092, gain: .24 }),
  'training-hit': Object.freeze({ shape: 'sine', start: 510, middle: 685, end: 390, time: .104, gain: .20 }),
});

const volume01 = value => Math.max(0, Math.min(1, value));

function defaultContext() {
  const AudioContext = globalThis.AudioContext ?? globalThis.webkitAudioContext;
  return typeof AudioContext === 'function' ? new AudioContext() : null;
}

function readPrefs(raw) {
  if (typeof raw !== 'string' || raw.length > 128) return null;
  try {
    const data = JSON.parse(raw);
    if (!data || typeof data !== 'object' || Array.isArray(data) ||
        Object.keys(data).length !== 2 || !Object.hasOwn(data, 'muted') || !Object.hasOwn(data, 'volume') ||
        typeof data.muted !== 'boolean' || !Number.isFinite(data.volume) || data.volume < 0 || data.volume > 1) return null;
    return data;
  } catch {
    return null;
  }
}

function activation(event) {
  if (!event || event.isTrusted !== true || !ACTIVATION_EVENTS.has(event.type) ||
      (event.type === 'keydown' && (event.repeat || event.key === 'Escape'))) return false;
  return globalThis.navigator?.userActivation?.isActive !== false;
}

function ignoreResult(operation) {
  try {
    Promise.resolve(operation()).catch(() => {});
  } catch { /* Audio is optional. */ }
}

export function createRanchAudio({
  getStorage = () => globalThis.localStorage,
  createContext = defaultContext,
  initialHidden = globalThis.document?.hidden === true,
} = {}) {
  let prefs = { muted: false, volume: RANCH_AUDIO_DEFAULT_VOLUME };
  let storage = null;
  try {
    const target = getStorage();
    if (typeof target?.getItem === 'function' && typeof target?.setItem === 'function') {
      prefs = readPrefs(target.getItem(RANCH_AUDIO_PREF_KEY)) ?? prefs;
      storage = target;
    }
  } catch { /* Keep in-memory defaults. */ }

  let ctx = null;
  let master = null;
  let armed = false;
  let hidden = initialHidden === true;
  let disposed = false;
  let unavailable = false;
  let suspension = null;
  let resuming = null;
  let revision = 0;
  const voices = new Set();
  const recent = new Set();

  function getSettings() {
    return Object.freeze({ ...prefs, canPersist: Boolean(storage) });
  }

  function savePrefs() {
    try { storage?.setItem(RANCH_AUDIO_PREF_KEY, JSON.stringify(prefs)); }
    catch { storage = null; }
  }

  function setMaster() {
    if (!ctx || !master) return;
    const value = armed && !hidden && !prefs.muted ? HEADROOM * prefs.volume * prefs.volume : 0;
    try {
      const now = ctx.currentTime;
      master.gain.cancelScheduledValues(now);
      master.gain.setValueAtTime(value, now);
    } catch { /* Missing or closed browser implementation. */ }
  }

  function free(voice, stop = false) {
    voices.delete(voice);
    try { voice.osc.onended = null; } catch {}
    if (stop) try { voice.osc.stop(); } catch {}
    try { voice.osc.disconnect(); } catch {}
    try { voice.amp.disconnect(); } catch {}
  }

  function stopVoices() {
    for (const voice of voices) free(voice, true);
  }

  function pause() {
    revision++;
    resuming = null;
    armed = false;
    setMaster();
    stopVoices();
    if (!ctx || ctx.state === 'closed' || typeof ctx.suspend !== 'function') return;
    const current = ctx;
    try {
      const waiting = Promise.resolve(current.suspend());
      suspension = waiting;
      const clear = () => { if (suspension === waiting) suspension = null; };
      waiting.then(clear, clear);
    } catch { /* Gain was already silenced. */ }
  }

  function setMuted(muted) {
    if (typeof muted !== 'boolean' || prefs.muted === muted) return getSettings();
    prefs = { ...prefs, muted };
    savePrefs();
    if (muted) pause();
    else setMaster();
    return getSettings();
  }

  function setVolume(value) {
    if (!Number.isFinite(value)) return getSettings();
    const volume = volume01(value);
    if (prefs.volume === volume) return getSettings();
    prefs = { ...prefs, volume };
    savePrefs();
    setMaster();
    if (volume === 0) stopVoices();
    return getSettings();
  }

  function open() {
    let candidate = null;
    let gain = null;
    try {
      candidate = createContext();
      if (!candidate || candidate.state === 'closed') throw new Error('No audio context');
      gain = candidate.createGain();
      gain.gain.setValueAtTime(0, candidate.currentTime);
      gain.connect(candidate.destination);
      ctx = candidate;
      master = gain;
      return true;
    } catch {
      try { gain?.disconnect(); } catch {}
      if (candidate?.state !== 'closed' && typeof candidate?.close === 'function') ignoreResult(() => candidate.close());
      unavailable = true;
      return false;
    }
  }

  function unlock(event) {
    if (disposed || hidden || prefs.muted || prefs.volume === 0 || unavailable || !activation(event)) return false;
    if (!ctx && !open()) return false;
    return resume();
  }

  function resume() {
    // Never open a context without a trusted event. Only reuse the one that
    // this page already unlocked before the automatic training resumed.
    if (!ctx || disposed || hidden || prefs.muted || prefs.volume === 0) return false;
    if (ctx.state === 'running' && !suspension) {
      armed = true;
      setMaster();
      return true;
    }
    if (resuming || typeof ctx.resume !== 'function') return false;
    const current = ctx;
    const ticket = revision;
    try {
      // Invoke under the current trusted event; no event or sound is ever queued for later.
      const pending = Promise.resolve(current.resume());
      resuming = pending;
      const clear = () => { if (resuming === pending) resuming = null; };
      pending.then(() => {
        clear();
        if (ctx === current && ticket === revision && !hidden && !prefs.muted && !disposed && current.state === 'running') {
          armed = true;
          setMaster();
        }
      }, clear);
      return true;
    } catch {
      return false;
    }
  }

  function remember(kind, eventId) {
    if (eventId === undefined) return ![...voices].some(voice => voice.kind === kind);
    if (!(Number.isSafeInteger(eventId) || (typeof eventId === 'string' && eventId.length > 0 && eventId.length <= 64))) return false;
    const key = kind + ':' + typeof eventId + ':' + eventId;
    if (recent.has(key)) return false;
    recent.add(key);
    if (recent.size > MAX_EVENT_IDS) recent.delete(recent.values().next().value);
    return true;
  }

  function playCue(kind, eventId) {
    if (typeof kind !== 'string' || !Object.hasOwn(TONES, kind) || disposed || !remember(kind, eventId) ||
        !armed || !ctx || ctx.state !== 'running' || hidden || prefs.muted || prefs.volume === 0 ||
        voices.size >= MAX_VOICES) return false;
    const spec = TONES[kind];
    const voice = { kind, osc: null, amp: null };
    try {
      const t = ctx.currentTime;
      voice.osc = ctx.createOscillator();
      voice.amp = ctx.createGain();
      const { osc, amp } = voice;
      osc.type = spec.shape;
      osc.frequency.setValueAtTime(spec.start, t);
      osc.frequency.exponentialRampToValueAtTime(spec.middle, t + spec.time * .49);
      osc.frequency.exponentialRampToValueAtTime(spec.end, t + spec.time * .82);
      amp.gain.setValueAtTime(SILENT_EDGE, t);
      amp.gain.linearRampToValueAtTime(spec.gain, t + .008);
      amp.gain.exponentialRampToValueAtTime(SILENT_EDGE, t + spec.time - .003);
      osc.connect(amp);
      amp.connect(master);
      osc.onended = () => free(voice);
      voices.add(voice);
      osc.start(t);
      osc.stop(t + spec.time);
      return true;
    } catch {
      free(voice, true);
      return false;
    }
  }

  function setHidden(next) {
    if (typeof next !== 'boolean' || hidden === next || disposed) return;
    hidden = next;
    if (hidden) pause();
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    revision++;
    armed = false;
    setMaster();
    stopVoices();
    recent.clear();
    const current = ctx;
    try { master?.disconnect(); } catch {}
    master = null;
    ctx = null;
    if (current?.state !== 'closed' && typeof current?.close === 'function') ignoreResult(() => current.close());
  }

  return Object.freeze({ getSettings, setMuted, setVolume, unlock, resume, playCue, setHidden, dispose });
}
