import * as T from 'three';
import {createBrickAvatarCrowd} from '../brick-avatar.js';

export const REMOTE_AVATAR_COLORS=Object.freeze({
  1:0x328dfa,2:0xaa66ee,3:0x25c697,4:0xf0649c,5:0xffaf55
});
const MAX_PEERS=4;
const validId=value=>typeof value==='string'&&/^[A-Za-z0-9_-]{1,80}$/.test(value);
const wrap=value=>Math.atan2(Math.sin(value),Math.cos(value));
function validPeer(peer){
  return peer&&validId(peer.id)&&Number.isInteger(peer.colorSlot)&&
    Object.hasOwn(REMOTE_AVATAR_COLORS,peer.colorSlot)&&peer.label==='Игрок '+peer.colorSlot&&
    [peer.x,peer.y,peer.z,peer.yaw].every(Number.isFinite)&&Math.abs(peer.x)<=38.61&&
    peer.y>=0&&peer.y<=5&&peer.z>=-19.61&&peer.z<=16.61&&Math.abs(peer.yaw)<=Math.PI+.002;
}

export function createRemoteAvatars(scene,{ownId=null}={}){
  const group=new T.Group();group.name='remote-avatars';scene.add(group);
  const bodyRoot=new T.Group();bodyRoot.name='remote-avatar-bodies';group.add(bodyRoot);
  const crowd=createBrickAvatarCrowd(bodyRoot,{maxAvatars:MAX_PEERS});
  const roster=new Map(),badgeMaterials=new Map();
  const accentForSlot=slot=>REMOTE_AVATAR_COLORS[slot];
  let disposed=false;

  function badgeMaterial(slot){
    if(badgeMaterials.has(slot))return badgeMaterials.get(slot);
    const canvas=document.createElement('canvas');canvas.width=256;canvas.height=64;
    const ctx=canvas.getContext('2d');
    ctx.fillStyle='rgba(12,21,39,.88)';ctx.fillRect(0,0,256,64);
    ctx.strokeStyle='#'+REMOTE_AVATAR_COLORS[slot].toString(16).padStart(6,'0');
    ctx.lineWidth=5;ctx.strokeRect(3,3,250,58);
    ctx.fillStyle='#f6fbff';ctx.font='800 34px system-ui, sans-serif';
    ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText('Игрок '+slot,128,33);
    const tex=new T.CanvasTexture(canvas);tex.colorSpace=T.SRGBColorSpace;
    const mat=new T.SpriteMaterial({map:tex,transparent:true,depthWrite:false,toneMapped:false});
    badgeMaterials.set(slot,mat);
    return mat;
  }

  function paint(withColor){
    crowd.paint(roster.values(),accentForSlot,withColor);
    for(const entry of roster.values())entry.badge.position.set(entry.x,entry.y+2.94,entry.z);
  }

  function setPeers(peers,currentOwnId=ownId){
    if(disposed||!Array.isArray(peers))return;
    if(validId(currentOwnId))ownId=currentOwnId;
    const wanted=new Map(),slots=new Set();
    for(const raw of peers.slice(0,MAX_PEERS)){
      if(!validPeer(raw)||raw.id===ownId||wanted.has(raw.id)||slots.has(raw.colorSlot))continue;
      slots.add(raw.colorSlot);
      wanted.set(raw.id,{x:raw.x,y:raw.y,z:raw.z,yaw:wrap(raw.yaw),slot:raw.colorSlot});
    }
    for(const [id,entry] of roster){
      if(wanted.has(id))continue;
      group.remove(entry.badge);roster.delete(id);
    }
    for(const [id,goal] of wanted){
      let entry=roster.get(id);
      if(!entry){
        const badge=new T.Sprite(badgeMaterial(goal.slot));
        badge.name='remote-avatar-label';badge.scale.set(1.63,.405,1);
        // Keep only the synthetic slot label in scene metadata, never a room ID or packet.
        badge.userData.label='Игрок '+goal.slot;group.add(badge);
        entry={...goal,goal,badge,step:goal.slot*1.7,amp:0};roster.set(id,entry);
      }else{
        if(entry.slot!==goal.slot){
          entry.slot=goal.slot;entry.badge.material=badgeMaterial(goal.slot);
          entry.badge.userData.label='Игрок '+goal.slot;
        }
        entry.goal=goal;
        if(Math.hypot(entry.x-goal.x,entry.y-goal.y,entry.z-goal.z)>2.7){
          entry.x=goal.x;entry.y=goal.y;entry.z=goal.z;entry.yaw=goal.yaw;entry.amp=0;
        }
      }
    }
    paint(true);
  }

  function update(dt){
    if(disposed||!roster.size||!Number.isFinite(dt)||dt<=0)return;
    const seconds=Math.min(.10,dt),mix=1-Math.exp(-seconds*15);
    for(const entry of roster.values()){
      const {goal}=entry,dx=(goal.x-entry.x)*mix,dz=(goal.z-entry.z)*mix;
      entry.x+=dx;entry.z+=dz;entry.y+=(goal.y-entry.y)*mix;
      entry.yaw=wrap(entry.yaw+wrap(goal.yaw-entry.yaw)*mix);
      // The server pose and wrapped heading above are unchanged. Only the rendered
      // stride responds to verified displacement, easing to exact neutral at rest.
      const speed=Math.hypot(dx,dz)/seconds;
      const normalized=Math.max(0,Math.min(1,(speed-.16)/3.7));
      const walking=normalized*normalized*(3-2*normalized);
      const envelope=walking>entry.amp?11:8;
      entry.amp+=(walking-entry.amp)*(1-Math.exp(-seconds*envelope));
      if(walking===0&&entry.amp<.012)entry.amp=0;
      if(entry.amp>0)entry.step=(entry.step+seconds*(4.4+entry.amp*7.1))%(Math.PI*2);
    }
    paint(false);
  }

  function dispose(){
    if(disposed)return;
    disposed=true;roster.clear();
    group.removeFromParent();group.clear();
    crowd.dispose();
    for(const mat of badgeMaterials.values()){mat.map.dispose();mat.dispose();}
    badgeMaterials.clear();
  }

  return {setPeers,update,dispose};
}
