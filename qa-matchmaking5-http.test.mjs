// MOONSHOT matchmaking acceptance; requests target only this runner's disposable loopback server.
import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { setTimeout as sleep } from 'node:timers/promises';
import { randomUUID, createHash } from 'node:crypto';
import { startLocalServer } from './online/server.mjs';
import { createRoomService } from './online/room.mjs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const ROOT=path.dirname(fileURLToPath(import.meta.url));
const TARGET=process.env.MOONSHOT_QA_BUILD_ROOT ? path.resolve(ROOT,process.env.MOONSHOT_QA_BUILD_ROOT) : ROOT;
const delay=55;
const peer=(snapshot,id=snapshot.selfId)=>snapshot.peers.find(p=>p.id===id);
const groups=clients=>Object.groupBy(clients,c=>c.roomId);
const seats=clients=>Object.values(groups(clients)).map(x=>x.length).sort((a,b)=>a-b);
const note=(t,detail)=>t.diagnostic(JSON.stringify(detail));
const create=(roomOptions={},serverOptions={})=>startLocalServer({port:0,html:'<!doctype html><title>MOONSHOT test page</title>',rooms:createRoomService(roomOptions),...serverOptions});

async function request(server,action,body,options={}) {
  assert.match(new URL(server.url).hostname,/^127\.0\.0\.1$/);
  const isPost=options.method!=='GET';
  const res=await fetch(new URL(action==='health'?'/health':'/api/'+action,server.url),{
    method:isPost?'POST':'GET',signal:AbortSignal.timeout(8000),redirect:'error',
    headers:{...(isPost?{'Content-Type':'application/json'}:{}),...options.headers},
    ...(isPost?{body:JSON.stringify(body)}:{}),
  });
  const result={status:res.status,body:res.status===204?null:await res.json(),headers:res.headers};
  if(options.status!==undefined)assert.equal(result.status,options.status,JSON.stringify({action,status:result.status,body:result.status>=400?result.body:undefined}));
  return result;
}
const post=(s,a,b,status)=>request(s,a,b,{status});
const join=async(s,requestId=randomUUID(),status=201)=>(await post(s,'join',{requestId},status)).body;
const resume=async(s,c,requestId=randomUUID())=>(await post(s,'resume',{requestId,resumeToken:c.resumeToken},200)).body;
const intent=async(s,c,seq=1,dx=0,dz=0)=>(await post(s,'intent',{token:c.token,seq,dx,dz},200)).body;
const leave=(s,c)=>post(s,'leave',{token:c.token},204);
function valid(snapshot,{session=false}={}){
  assert.ok(snapshot.roomId&&snapshot.selfId&&Number.isInteger(snapshot.tick));
  assert.ok(snapshot.peers.length>=1&&snapshot.peers.length<=5);
  assert.ok(peer(snapshot));
  assert.equal(new Set(snapshot.peers.map(p=>p.id)).size,snapshot.peers.length);
  assert.equal(new Set(snapshot.peers.map(p=>p.colorSlot)).size,snapshot.peers.length);
  if(session)assert.ok(snapshot.token&&snapshot.resumeToken);
  for(const p of snapshot.peers)assert.deepEqual(Object.keys(p).sort(),['colorSlot','id','label','x','y','yaw','z']);
}
test('11 simultaneous authenticated HTTP clients: atomic 5/5/1 and room-local motion/rosters',async t=>{
  const s=await create();
  try{
    const joined=await Promise.all(Array.from({length:11},()=>join(s)));
    const byRoom=groups(joined);assert.deepEqual(seats(joined),[1,5,5]);
    assert.equal(new Set(joined.map(c=>c.selfId)).size,11);
    assert.equal(new Set(joined.map(c=>c.token)).size,11);
    assert.equal(new Set(joined.map(c=>c.resumeToken)).size,11);
    joined.forEach(c=>valid(c,{session:true}));
    const initial=await Promise.all(joined.map(c=>intent(s,c)));
    for(const snap of initial){
      valid(snap);
      assert.deepEqual(snap.peers.map(p=>p.id).sort(),byRoom[snap.roomId].map(c=>c.selfId).sort());
      assert.equal(Object.keys(snap).includes('token'),false);
      assert.equal(Object.keys(snap).includes('resumeToken'),false);
    }
    const a=Object.values(byRoom).find(r=>r.length===5)[0];
    const c=Object.values(byRoom).find(r=>r.length===5)[1];
    const others=joined.filter(c=>c.roomId!==a.roomId);
    await sleep(delay);
    const changed=await intent(s,a,2,70,0);
    const prior=peer(initial.find(c=>c.selfId===a.selfId));
    assert.ok(Math.abs(peer(changed).x-prior.x)>.03);
    const observer=await intent(s,c,2);
    assert.deepEqual(peer(observer,a.selfId),peer(changed));
    for(const other of await Promise.all(others.map(c=>intent(s,c,2))))assert.equal(peer(other,a.selfId),undefined);
    await Promise.all(joined.map(c=>leave(s,c)));
    note(t,{counts:seats(joined),authenticated:initial.length,localObserver:true,outsiders:others.length});
  }finally{await s.close();}
});

test('idempotent join and deliberate leave use exactly one seat',async t=>{
  const s=await create();
  try{
    const id=randomUUID();
    const [a,b]=await Promise.all([request(s,'join',{requestId:id}),request(s,'join',{requestId:id})]);
    assert.deepEqual([a.status,b.status].sort(),[200,201]); 
    assert.equal(a.body.selfId,b.body.selfId);assert.equal(a.body.roomId,b.body.roomId);
    assert.equal(a.body.token,b.body.token);assert.equal(a.body.resumeToken,b.body.resumeToken);
    assert.equal((await intent(s,a.body)).peers.length,1);
    await leave(s,a.body);await leave(s,a.body);
    const fresh=await join(s);
    assert.notEqual(fresh.selfId,a.body.selfId);
    note(t,{sameSeat:true,leaveTwice:204});
  }finally{await s.close();}
});

test('strict request, 5-seat full cap, bounded JSON and per-client rate on ordinary requests',async t=>{
  let stamp=100;
  const s=await create({maxRooms:1,now:()=>stamp});
  try {
    assert.deepEqual((await request(s,'health',undefined,{method:'GET',status:200})).body,{ok:true});
    const clients=await Promise.all(Array.from({length:5},()=>join(s)));
    assert.deepEqual(seats(clients),[5]);
    const supplied=await request(s,'join',{requestId:randomUUID(),roomId:clients[0].roomId});
    assert.equal(supplied.status,400);
    const beyond=await request(s,'join',{requestId:randomUUID()});
    assert.ok([409,429,503].includes(beyond.status),'server full should be an explicit capacity error');
    const body=await request(s,'join',{requestId:'a'.repeat(4096)});
    assert.equal(body.status,413);
    assert.equal((await request(s,'join',{}, {headers:{'Content-Type':'text/plain'}})).status,415);
    const a=clients[0];await intent(s,a);
    const rate=await request(s,'intent',{token:a.token,seq:2,dx:0,dz:0});
    assert.equal(rate.status,429);
    stamp+=delay; // Independent of web, scheduler or concurrent browser render time.
    const after=await intent(s,a,2);
    assert.equal(after.peers.length,5,'Rejected requests consumed a seat or sequence');
    await leave(s,clients[4]);
    const replacement=await join(s);
    assert.equal(replacement.roomId,a.roomId);
    assert.notEqual(replacement.selfId,clients[4].selfId);
    note(t,{body:body.status,unknownJoin:supplied.status,capacity:beyond.status,capacityCode:beyond.body.error,rate:rate.status});
  }finally{await s.close();}
});

if(process.env.MOONSHOT_QA_BUILD_ROOT || process.env.MOONSHOT_QA_INSTALLED==='1')test('HTTP server serves the exact selected multiplayer artifact',async t=>{
  const html=await readFile(path.join(TARGET,'dist','multiplayer','index.html'));
  const server=await startLocalServer({port:0,html});
  try{
    const response=await fetch(server.url,{signal:AbortSignal.timeout(8000)});
    assert.equal(response.status,200);assert.deepEqual(Buffer.from(await response.arrayBuffer()),html);
    assert.match(response.headers.get('content-type'),/^text\/html/);
    note(t,{sha256:createHash('sha256').update(html).digest('hex').toUpperCase(),bytes:html.length,status:response.status});
  }finally{await server.close();}
});


test('equal occupancy room choices vary with injectable picker; no room code',async t=>{
  let chooseIndex=0;
  const seen=[];
  let now=0;
  const s=await create({now:()=>now,choose:(...args)=>{
    const count=args.at(-1);
    assert.ok(Number.isInteger(count)&&count>=1);
    const result=chooseIndex%count;
    seen.push({count,result});return result;
  }});
  try {
    const initial=await Promise.all(Array.from({length:11},()=>join(s)));
    const three=Object.values(groups(initial));
    for(const inRoom of three)await Promise.all(inRoom.slice(1).map(c=>leave(s,c)));
    const allRooms=new Set(three.map(g=>g[0].roomId)), covered=new Set();
    for(chooseIndex=0;chooseIndex<3;chooseIndex++){
      const target=await join(s);
      assert.ok(allRooms.has(target.roomId));covered.add(target.roomId);
      assert.equal(target.peers.length,2);
      await leave(s,target);now+=200;
    }
    assert.equal(covered.size,3,'Deterministic picker choices must reach each equal-occupancy room');
    assert.ok(seen.some(x=>x.count===3));
    note(t,{equalRooms:allRooms.size,selected:covered.size,tieCounts:seen.filter(x=>x.count===3).map(x=>x.result)});
  }finally{await s.close();}
});

test('with real HTTP and controlled clock: idle hidden, grace resumes same member, expiry frees reservation and rematches',async t=>{
  let now=100;
  const advance=ms=>{now+=ms;};
  const s=await create({now:()=>now,activeTtlMs:8000,leaseMs:40000,maxRooms:1});
  try{
    const original=await join(s);
    const [keeper,...reserved]=await Promise.all(Array.from({length:4},()=>join(s)));
    advance(125);
    const moved=await intent(s,original,1,80,40);
    const lastPose=peer(moved,original.selfId);
    advance(7000);
    for(const c of [keeper,...reserved])await intent(s,c);
    advance(1201);
    let status=await intent(s,keeper,2);
    assert.equal(peer(status,original.selfId),undefined,'Idle player remained visible beyond presence TTL');
    assert.equal(status.peers.length,4);
    const full=await request(s,'join',{requestId:randomUUID()});
    assert.ok([409,429,503].includes(full.status),'Grace reservation must still count toward the five seats');

    const nonce=randomUUID();
    const back=await resume(s,original,nonce);
    assert.equal(back.roomId,original.roomId);assert.equal(back.selfId,original.selfId);
    assert.notEqual(back.token,original.token);assert.equal(back.resumeToken,original.resumeToken);
    assert.deepEqual(peer(back),lastPose);
    const replay=await resume(s,original,nonce);
    assert.equal(back.token,replay.token);
    assert.equal((await request(s,'intent',{token:original.token,seq:2,dx:0,dz:0})).status,401);
    await intent(s,back,1);

    // Advance the server's injectable clock, not the browser; ensure every former lease truly expires.
    advance(40001);
    const expired=await request(s,'resume',{requestId:randomUUID(),resumeToken:back.resumeToken});
    assert.equal(expired.status,401);
    const fresh=await join(s);
    assert.notEqual(fresh.selfId,original.selfId);
    assert.notEqual(fresh.roomId,original.roomId,'A vacated room must be removed after all leases expire');
    assert.equal(fresh.peers.length,1);
    note(t,{activeMs:8000,leaseMs:40000,retainedIdentityAndPose:true,expired:expired.status,reallocatedRoom:true,roster:fresh.peers.length});
  }finally{await s.close();}
});


test('client waits at most its configured request deadline without real network delay',async t=>{
  const {createRoomTransport}=await import('./online/transport.js');
  const origin='http://127.0.0.1:12221';
  let dispatches=0;
  let observed;
  const transport=createRoomTransport({origin,timeoutMs:100,fetchImpl:async(url,{signal})=>{
    dispatches++;assert.equal(url.origin,origin);assert.equal(url.pathname,'/api/join');
    return new Promise((resolve,reject)=>{
      signal.addEventListener('abort',()=>{observed=performance.now();reject(signal.reason);},{once:true});
    });
  }});
  const started=performance.now();
  // Keep the process alive even if a future transport implementation unrefs its own timeout.
  const wake=setTimeout(()=>{},2500);
  try{
    await assert.rejects(transport.join(randomUUID()),error=>error.name==='AbortError');
    const elapsed=observed-started;
    assert.equal(dispatches,1);assert.ok(elapsed>=70&&elapsed<1800,'Deadline exceeded: '+elapsed);
    note(t,{deadlineMs:100,actualMs:Math.round(elapsed),fetch:'controlled local stub'});
  }finally{clearTimeout(wake);}
});

if(process.env.MOONSHOT_QA_PRIVATE_INTERFACE==='1')test('optional same-Windows request to explicitly bound private IPv4 interface',async t=>{
  const {networkInterfaces}=await import('node:os');
  const hosts=Object.values(networkInterfaces()).flat().filter(x=>x.family==='IPv4'&&!x.internal&&
    /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(x.address)&&!x.netmask.startsWith('255.255.255.255'));
  assert.ok(hosts.length>0,'No local RFC1918 IPv4 interface is available');
  const html=await readFile(path.join(TARGET,'dist','multiplayer','index.html'));
  const server=await startLocalServer({host:hosts[0].address,port:0,html});
  try{
    const result=await fetch(server.url,{signal:AbortSignal.timeout(6000),redirect:'error'});
    assert.equal(result.status,200);assert.deepEqual(Buffer.from(await result.arrayBuffer()),html);
    note(t,{sameComputer:true,privateIPv4:hosts[0].address.replace(/\.\d+$/,'.x'),status:200,exact:true});
  }finally{await server.close();}
});


