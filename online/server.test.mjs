import assert from 'node:assert/strict';
import test from 'node:test';
import { startLocalServer } from './server.mjs';

const nonce=i=>'local-room-'.padEnd(24,'_')+i;
const post=(server,route,body,headers={})=>fetch(new URL(route,server.url),{
  method:'POST',headers:{'Content-Type':'application/json',...headers},body:JSON.stringify(body),
});

test('loopback serves game, health and concurrent room-scoped sessions over actual HTTP',async()=>{
  const server=await startLocalServer({port:0,html:'<!doctype html><title>Local mock</title>'});
  try {
    assert.equal(new URL(server.url).hostname,'127.0.0.1');
    assert.match(await (await fetch(server.url)).text(),/Local mock/);
    const health=await fetch(new URL('/health',server.url));
    assert.deepEqual(await health.json(),{ok:true});
    assert.equal((await fetch(new URL('/api/rooms',server.url))).status,404);
    assert.equal((await fetch(new URL('/package.json',server.url))).status,404);
    const responses=await Promise.all(Array.from({length:11},(_,i)=>post(server,'/api/join',{requestId:nonce(i)})));
    assert.ok(responses.every(response=>response.status===201));
    const sessions=await Promise.all(responses.map(response=>response.json()));
    const members = new Map();
    for (const a of sessions) members.set(a.roomId,[...members.get(a.roomId)??[],a.selfId]);
    assert.deepEqual([...members.values()].map(s=>s.length).sort(),[1,5,5]);
    assert.equal(new Set(sessions.map(a=>a.selfId)).size,11);
    const intents=await Promise.all(sessions.map(a=>post(server,'/api/intent',{token:a.token,seq:1,dx:0,dz:0})));
    for (const [i,response] of intents.entries()) {
      assert.equal(response.status,200);
      const body=await response.json(),a=sessions[i];
      assert.deepEqual(Object.keys(body),['roomId','selfId','tick','peers']);
      assert.equal(body.roomId,a.roomId);
      assert.equal(body.selfId,a.selfId);
      assert.deepEqual(body.peers.map(p=>p.id).sort(),members.get(a.roomId).sort());
      assert.ok(body.peers.every(peer=>!Object.hasOwn(peer,'token')&&!Object.hasOwn(peer,'resumeToken')));
    }
    const a=sessions[0],roster=await post(server,'/api/intent',{token:a.token,seq:1,dx:0,dz:0,roomId:'not-a-routing-field'});
    assert.equal(roster.status,400);
    assert.equal((await post(server,'/api/leave',{resumeToken:a.resumeToken})).status,204);
    assert.equal((await post(server,'/api/intent',{token:a.token,seq:2,dx:0,dz:0})).status,401);
  } finally { await server.close(); }
  await assert.rejects(()=>fetch(server.url));
});

test('HTTP exact JSON routes, no secret query paths, and no credentials in error replies',async()=>{
  const server=await startLocalServer({port:0,html:'<!doctype html><title>Local</title>'});
  try {
    const requestId=nonce('bootstrap');
    assert.equal((await post(server,'/api/join',{requestId,unused:'a'.repeat(700)})).status,413);
    assert.equal((await post(server,'/api/join',{requestId},{'Content-Type':'text/plain'})).status,415);
    assert.equal((await post(server,'/api/join?room=one',{requestId})).status,404);
    assert.equal((await post(server,'/api/join',{requestId,nickname:'fixture'})).status,400);
    const missing=await post(server,'/api/intent',{seq:1,dx:0,dz:0});
    assert.deepEqual(await missing.json(),{error:'invalid-intent'});
    const response=await post(server,'/api/join',{requestId});
    assert.equal(response.status,201);
    assert.equal(response.headers.get('Cache-Control'),'no-store');
    const joined=await response.json();
    const replay=await post(server,'/api/join',{requestId});
    assert.equal(replay.status,200);
    const repeated=await replay.json();
    assert.ok(repeated.token===joined.token && repeated.resumeToken===joined.resumeToken);
    const next=await post(server,'/api/resume',{requestId:nonce('resume'),resumeToken:joined.resumeToken});
    assert.equal(next.status,200);
    const resumed=await next.json();
    assert.equal(resumed.selfId,joined.selfId);
    assert.equal(resumed.roomId,joined.roomId);
    assert.ok(resumed.token!==joined.token);
    assert.equal((await post(server,'/api/leave',{resumeToken:joined.resumeToken})).status,204);
    const ended=await post(server,'/api/intent',{token:resumed.token,seq:1,dx:0,dz:0});
    assert.equal(ended.status,401);
    assert.deepEqual(await ended.json(),{error:'session-ended'});
  } finally { await server.close(); }
});

test('exact trusted HTTPS Origin receives an explicit POST CORS policy without cookies',async()=>{
  const origin='https://frame.game.invalid';
  await assert.rejects(()=>startLocalServer({port:0,html:'test',allowedOrigins:['*']}));
  await assert.rejects(()=>startLocalServer({port:0,html:'test',allowedOrigins:['http://frame.game.invalid']}));
  await assert.rejects(()=>startLocalServer({port:0,html:'test',allowedOrigins:['https://frame.game.invalid/path']}));
  await assert.rejects(()=>startLocalServer({port:0,html:'test',host:'0.0.0.0'}));
  const server=await startLocalServer({port:0,html:'test',allowedOrigins:[origin]});
  try {
    const url=new URL('/api/join',server.url);
    const preflight=await fetch(url,{method:'OPTIONS',headers:{
      Origin:origin,'Access-Control-Request-Method':'POST','Access-Control-Request-Headers':'content-type',
    }});
    assert.equal(preflight.status,204);
    assert.equal(preflight.headers.get('Access-Control-Allow-Origin'),origin);
    assert.equal(preflight.headers.get('Access-Control-Allow-Credentials'),null);
    assert.equal(preflight.headers.get('Access-Control-Allow-Headers'),'Content-Type');
    assert.equal(preflight.headers.get('Access-Control-Allow-Methods'),'POST');
    const other=await fetch(url,{method:'OPTIONS',headers:{
      Origin:'https://other.invalid','Access-Control-Request-Method':'POST','Access-Control-Request-Headers':'content-type',
    }});
    assert.equal(other.status,403);
    assert.equal(other.headers.get('Access-Control-Allow-Origin'),null);
    const actual=await post(server,'/api/join',{requestId:nonce('trusted-frame')},{Origin:origin});
    assert.equal(actual.status,201);
    assert.equal(actual.headers.get('Access-Control-Allow-Origin'),origin);
    assert.equal(actual.headers.get('Set-Cookie'),null);
    const root=await fetch(server.url,{headers:{Origin:origin}});
    assert.equal(root.status,403);
  } finally { await server.close(); }
});
