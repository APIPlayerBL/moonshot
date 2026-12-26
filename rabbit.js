import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const palettes={
  common:[0xfffaff,0xff80ae,0xe5d5ff],
  rare:[0x53d5ff,0xd3faff,0x218bff],
  epic:[0xc28bff,0xfdcaff,0x8636f5],
  legendary:[0xffbe11,0xfff394,0xff9200]
};
const materials=new Map(),shapes=new Map();
export function createRabbit(rarity='common'){
  const [fur,inside,shade]=palettes[rarity]||palettes.common;
  const root=new THREE.Group(),face=new THREE.Group();
  face.position.set(0,.45,.154);root.add(face);
  function piece(parent,c,x,y,z,w,h,d,r=.025,roll=0){
    const key=[w,h,d,r].join('/');
    if(!shapes.has(key))shapes.set(key,new RoundedBoxGeometry(w,h,d,2,r));
    if(!materials.has(c))materials.set(c,new THREE.MeshStandardMaterial({
      color:c,roughness:.52,emissive:c,emissiveIntensity:c===0xffbe11?.4:.085
    }));
    const item=new THREE.Mesh(shapes.get(key),materials.get(c));
    item.position.set(x,y,z);item.rotation.z=roll;item.castShadow=true;parent.add(item);
    return item;
  }
  piece(root,fur,0,.266,-.102,.474,.38,.536,.091);
  piece(root,inside,0,.216,-.401,.169,.17,.154,.059);
  piece(face,fur,0,0,0,.568,.426,.418,.052);
  const dark=0x29102c;
  for(const s of [-1,1]){
    piece(root,fur,s*.163,.079,.218,.153,.158,.216,.035);
    piece(root,fur,s*.193,.115,-.203,.166,.23,.262,.061);
    piece(root,inside,s*.163,.05,.326,.081,.036,.009,.004);
    piece(face,fur,s*.143,.363,-.048,.133,.359,.116,.024,-s*.245);
    piece(face,inside,s*.143,.366,.012,.075,.265,.012,.006,-s*.245);
    piece(face,shade,s*.284,-.055,-.01,.012,.077,.081,.005,.02);
    piece(face,0xff799a,s*.184,-.055,.21,.091,.045,.013,.005);
    if(rarity==='epic'||rarity==='legendary'){
      for(let j=-3;j<=3;j++){
        const a=j*.45;
        piece(face,dark,s*.123+.042*Math.sin(a),.018+.046*Math.cos(a),.213,.023,.024,.015,.006,-a);
      }
    }else{
      piece(face,dark,s*.121,.036,.213,.053,.085,.018,.009);
      piece(face,0xffffff,s*.121-.009,.057,.224,.018,.021,.005,.002);
    }
    piece(face,dark,s*.028,-.033,.22,.059,.014,.012,.005,s*.29);
  }
  piece(face,0x881234,0,-.061,.213,.084,.066,.012,.006);
  piece(face,0xff6a86,0,-.077,.221,.053,.031,.009,.004);
  piece(face,0x562035,0,-.019,.228,.029,.018,.01,.004);
  const height=new THREE.Box3().setFromObject(root).max.y;
  face.position.y+=1-height;
  root.userData.rarity=rarity;
  return root;
}
