import { createServer } from 'node:http';
import { isIP } from 'node:net';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createRoomService } from './room.mjs';

const LOOPBACK = '127.0.0.1';
const DEFAULT_PORT = 8765;
const PAGE = new URL('../dist/multiplayer/index.html',import.meta.url);
const MAX_BODY_BYTES = 512;
const BODY_TIMEOUT_MS = 3500;
const MAX_ADDRESS_BUCKETS = 256;
const ADDRESS_TIMEOUT_MS = 120_000;
const REQUEST_BUCKET = { burst:1000, refill:.35 };
const ENTRY_BUCKET = { burst:40, refill:.008 };
const fail = (status,error) => ({status,body:{error}});
const API = Object.freeze({'/api/join':'join','/api/resume':'resume','/api/intent':'intent','/api/leave':'leave'});
const HEADERS = { 'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Vary':'Origin' };
const PAGE_POLICY = "default-src 'self'; connect-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:; object-src 'none'; frame-ancestors 'none'; base-uri 'none'";

function permittedHost(host) {
  if (host === LOOPBACK) return true;
  if (typeof host !== 'string' || isIP(host) !== 4) return false;
  const [a,b] = host.split('.').map(Number);
  return a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168);
}
function parseOrigins(values) {
  if (!Array.isArray(values) || values.length > 16) throw new RangeError('Supply up to 16 exact HTTPS allowed origins');
  const output = new Set();
  for (const value of values) {
    if (typeof value !== 'string' || value.length > 250) throw new RangeError('Invalid HTTPS allowed origin');
    const parsed = new URL(value);
    if (parsed.protocol !== 'https:' || parsed.origin !== value) throw new RangeError('Allowed origins require exact HTTPS origins');
    output.add(value);
  }
  return output;
}
function makeAdmission() {
  const sources = new Map();
  function prune(stamp = performance.now()) {
    for (const [source,entry] of sources) if (stamp-entry.stamp >= ADDRESS_TIMEOUT_MS) sources.delete(source);
  }
  function allow(source,entryCall) {
    if (typeof source !== 'string') return false;
    const stamp = performance.now();
    let entry = sources.get(source);
    if (!entry) {
      if (sources.size >= MAX_ADDRESS_BUCKETS) prune(stamp);
      if (sources.size >= MAX_ADDRESS_BUCKETS) return false;
      entry = {stamp,general:REQUEST_BUCKET.burst,session:ENTRY_BUCKET.burst};
      sources.set(source,entry);
    }
    const elapsed = Math.max(0,stamp-entry.stamp);
    entry.stamp = stamp;
    entry.general = Math.min(REQUEST_BUCKET.burst,entry.general+elapsed*REQUEST_BUCKET.refill);
    entry.session = Math.min(ENTRY_BUCKET.burst,entry.session+elapsed*ENTRY_BUCKET.refill);
    if (entry.general < 1) return false;
    entry.general--;
    if (!entryCall) return true;
    if (entry.session < 1) return false;
    entry.session--;
    return true;
  }
  return {allow,prune};
}

function parseBody(req) {
  return new Promise((resolveBody,rejectBody) => {
    let chunks = [], size = 0, finished = false;
    const timer = setTimeout(()=>finish(fail(408,'request-timeout')),BODY_TIMEOUT_MS);
    timer.unref();
    function finish(error,result) {
      if (finished) return;
      finished = true;chunks=[];
      clearTimeout(timer);
      if (error) rejectBody(error);else resolveBody(result);
    }
    req.on('data',chunk=>{
      if (finished) return;
      size+=chunk.length;
      if (size > MAX_BODY_BYTES) finish(fail(413,'body-too-large'));
      else chunks.push(chunk);
    });
    req.on('aborted',()=>finish(fail(400,'request-aborted')));
    req.on('error',()=>finish(fail(400,'bad-request')));
    req.on('end',()=>{
      if (finished) return;
      let value;
      try { value=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks))); }
      catch { finish(fail(400,'invalid-json'));return; }
      finish(null,value);
    });
  });
}
function send(res,{status,body},extra={}) {
  if (res.destroyed || res.writableEnded) return;
  if (body === undefined) { res.writeHead(status,{...HEADERS,...extra});res.end();return; }
  const bytes = Buffer.from(JSON.stringify(body));
  res.writeHead(status,{...HEADERS,...extra,'Content-Type':'application/json; charset=utf-8','Content-Length':bytes.length});
  res.end(bytes);
}

export async function startLocalServer({
  port = DEFAULT_PORT, html, rooms = createRoomService(), host = LOOPBACK, allowedOrigins = [],
} = {}) {
  if (!Number.isInteger(port) || port < 0 || port > 65535) throw new RangeError('Invalid local port');
  if (!permittedHost(host)) throw new RangeError('Use loopback or an explicit private IPv4 LAN address');
  const crossOrigins = parseOrigins(allowedOrigins);
  const page = html === undefined ? await readFile(PAGE) : Buffer.from(html);
  const admission = makeAdmission();
  let sameOrigin = null;
  let hostHeader = null;
  const server = createServer({
    headersTimeout:5_000, requestTimeout:5_000, keepAliveTimeout:2_000,
    connectionsCheckingInterval:1_000, maxHeaderSize:8_192,
  },(req,res)=>{
    const origin = req.headers.origin;
    const direct = typeof origin === 'string' && origin === sameOrigin;
    const trusted = typeof origin === 'string' && crossOrigins.has(origin);
    const cors = trusted ? {'Access-Control-Allow-Origin':origin} : {};
    const finish = (result,extra={})=>{ req.resume();send(res,result,{...cors,...extra}); };
    // Host is the actual bound authority, never a client-forwarded value.
    if (!sameOrigin || req.headers.host !== hostHeader || (origin !== undefined && !direct && !trusted)) {
      req.resume();return send(res,fail(403,'origin-not-allowed'));
    }
    const route = Object.hasOwn(API,req.url) ? API[req.url] : null;
    if (req.method === 'GET' && req.url === '/health') return finish({status:200,body:{ok:true}});
    if (req.method === 'GET' && (req.url === '/' || req.url === '/index.html')) {
      // Only local same-origin clients receive the game document from this host.
      if (trusted && !direct) { req.resume();return send(res,fail(403,'origin-not-allowed')); }
      req.resume();
      res.writeHead(200,{...HEADERS,'Content-Type':'text/html; charset=utf-8','Content-Length':page.length,'Content-Security-Policy':PAGE_POLICY});
      return res.end(page);
    }
    if (req.method === 'GET' && req.url === '/favicon.ico') return finish({status:204});
    if (route === null) return finish(fail(404,'not-found'));
    if (!admission.allow(req.socket.remoteAddress,req.method === 'POST' && (route === 'join' || route === 'resume'))) {
      return finish(fail(429,'slow-down'),{'Retry-After':'1'});
    }
    if (req.method === 'OPTIONS') {
      const requested = req.headers['access-control-request-headers'];
      if (!trusted || req.headers['access-control-request-method'] !== 'POST' ||
          (requested !== undefined && (typeof requested !== 'string' || requested.trim().toLowerCase() !== 'content-type'))) {
        req.resume();return send(res,fail(403,'origin-not-allowed'));
      }
      return finish({status:204},{
        'Access-Control-Allow-Methods':'POST','Access-Control-Allow-Headers':'Content-Type',
        'Access-Control-Max-Age':'300','Vary':'Origin, Access-Control-Request-Method, Access-Control-Request-Headers',
      });
    }
    if (req.method !== 'POST') return finish(fail(405,'method-not-allowed'),{'Allow':'POST, OPTIONS'});
    if (!/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(req.headers['content-type'] ?? '')) return finish(fail(415,'json-required'));
    if (Number(req.headers['content-length']) > MAX_BODY_BYTES) {
      res.shouldKeepAlive=false;
      return finish(fail(413,'body-too-large'),{'Connection':'close'});
    }
    parseBody(req).then(input=>{
      if (req.aborted || res.destroyed) return;
      const result = rooms[route](input);
      send(res,result,result.status===429 ? {...cors,'Retry-After':'1'} : cors);
    }).catch(error=>{
      const close = error?.status === 408 || error?.status === 413;
      if (close) res.shouldKeepAlive=false;
      finish(error?.status ? error : fail(500,'internal-error'),close ? {'Connection':'close'} : {});
    });
  });
  server.maxHeadersCount = 40;
  server.maxConnections = 128;
  server.maxRequestsPerSocket = 256;
  await new Promise((loaded,reject)=>{
    server.once('error',reject);
    server.listen({port,host,exclusive:true},()=>{
      server.off('error',reject);
      const local = new URL('http://'+host+':'+server.address().port+'/');
      sameOrigin = local.origin;
      hostHeader = local.host;
      loaded();
    });
  });
  const pruner = setInterval(()=>{rooms.prune();admission.prune();},1000);
  pruner.unref();
  let closed;
  function close() {
    if (!closed) {
      clearInterval(pruner);
      closed = new Promise((done,reject)=>{
        const deadline = setTimeout(()=>server.closeAllConnections(),2500);
        deadline.unref();
        server.close(error=>{clearTimeout(deadline);if(error)reject(error);else done();});
        server.closeIdleConnections();
      });
    }
    return closed;
  }
  return Object.freeze({url:sameOrigin+'/',close});
}

function cliOptions(argv) {
  const allowedOrigins = (process.env.MOONSHOT_ALLOWED_ORIGINS ?? '').split(',').map(value=>value.trim()).filter(Boolean);
  let host = LOOPBACK, port = DEFAULT_PORT, hasPort = false, hasHost = false;
  for (let index=0;index<argv.length;index++) {
    const arg = argv[index];
    if (arg === '--host' && !hasHost && index+1<argv.length) { host=argv[++index];hasHost=true; }
    else if (arg === '--allow-origin' && index+1<argv.length) allowedOrigins.push(argv[++index]);
    else if (!hasPort && /^\d{1,5}$/.test(arg) && Number(arg)>0) { port=Number(arg);hasPort=true; }
    else throw new Error('Usage: node online/server.mjs [port] [--host private-IPv4] [--allow-origin exact-https-origin]');
  }
  return {port,host,allowedOrigins};
}
if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  try {
    const running = await startLocalServer(cliOptions(process.argv.slice(2)));
    console.log('MOONSHOT multiplayer: '+running.url+' (Ctrl+C to stop)');
    const stop = ()=>running.close().catch(error=>{console.error(error.message);process.exitCode=1;});
    process.once('SIGINT',stop);
    process.once('SIGTERM',stop);
  } catch (error) {
    console.error(error.code === 'ENOENT' ? 'Run node build.mjs multiplayer first.' : error.message);
    process.exitCode = 1;
  }
}
