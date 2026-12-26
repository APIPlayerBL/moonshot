// Build-only setting; the default Yandex bundle leaves the room client out.
// This is lexical validation. Real hosting still needs a public TLS service,
// exact server CORS allowlist, and Yandex's approval for the CSP hostname.
const HTTPS_ORIGIN = /^https:\/\/([a-z0-9.-]+)(?::([1-9]\d{0,4}))?\/?$/i;
const DNS_LABEL = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
const LOCAL_SUFFIX = new Set(['localhost', 'local', 'internal', 'lan', 'home', 'arpa', 'test', 'invalid', 'example', 'onion']);
export function matchmakerEndpoint(raw, { allowTestPort = false } = {}) {
  if (raw === undefined || raw === '') return '';
  const invalid = () => new Error('MOONSHOT_MP_ENDPOINT must be a public HTTPS DNS origin, with no path, query, credentials or LAN/IP address');
  if (typeof raw !== 'string' || raw.length > 270 || !HTTPS_ORIGIN.test(raw)) throw invalid();
  let url;
  try { url = new URL(raw); } catch { throw invalid(); }
  const labels = url.hostname.split('.');
  const zone = labels.at(-1);
  if (labels.length < 2 || url.hostname.length > 253 || !labels.every(label => DNS_LABEL.test(label)) ||
      !/^[a-z]{2,63}$/.test(zone) || LOCAL_SUFFIX.has(zone) || url.username || url.password ||
      url.pathname !== '/' || url.search || url.hash) throw invalid();
  if (url.port && !allowTestPort) throw new Error('Non-default HTTPS port is supported only in a named preview or --check');
  return url.origin;
}
