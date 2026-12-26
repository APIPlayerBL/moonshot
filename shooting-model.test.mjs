import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createShootingStation, shootingModelBlueprint, shootingModelSpec, SHOOTING_GEOMETRY, SHOOTING_MODEL_COUNT } from './shooting-model.js';
import { ALL_PROGRESSION_ORDER } from './solar-system.js';

function getStation(){return createShootingStation(new THREE.Scene(),{id:3,x:0,z:0,rotation:0});}
function geometryOf(station,yaw=0){
  const stand=station.root.getObjectByName('mannequin-stand');
  const box=new THREE.Box3(), matrix=new THREE.Matrix4(), instance=new THREE.Matrix4();
  const vertex=new THREE.Vector3(), eyes=new Map();
  const span={minX:-1.6,maxX:1.6,minY:0,maxY:3.2}, cells=40, screen=new Uint8Array(cells*cells);
  const c=Math.cos(yaw), s=Math.sin(yaw);
  let triangles=0, batches=0, eyeStrips=0;
  station.root.updateMatrixWorld(true);
  stand.traverse(mesh=>{
    if(!mesh.isInstancedMesh||!mesh.visible||!mesh.count)return;
    const pos=mesh.geometry.attributes.position,index=mesh.geometry.index;
    const count=index?.count??pos.count;
    batches++;triangles+=count*mesh.count/3;
    const color=new THREE.Color(), eye=new THREE.Color(0x080a12);
    for(let i=0;i<mesh.count;i++){
      mesh.getMatrixAt(i,instance);matrix.multiplyMatrices(mesh.matrixWorld,instance);
      const points=[];
      for(let j=0;j<pos.count;j++){
        vertex.fromBufferAttribute(pos,j).applyMatrix4(matrix);box.expandByPoint(vertex);
        points.push([
          (vertex.x*c+(vertex.z-SHOOTING_GEOMETRY.targetZ)*s-span.minX)/(span.maxX-span.minX)*cells,
          (vertex.y-span.minY)/(span.maxY-span.minY)*cells
        ]);
      }
      if(mesh.instanceColor){
        mesh.getColorAt(i,color);
        if(Math.abs(color.r-eye.r)<1e-6&&Math.abs(color.g-eye.g)<1e-6&&Math.abs(color.b-eye.b)<1e-6){
          const angle=new THREE.Euler().setFromRotationMatrix(instance.clone().extractRotation(instance)).z;
          if(Math.abs(Math.abs(angle)-Math.PI/4)<1e-5){
            const eyeCenter=new THREE.Vector3().setFromMatrixPosition(matrix);
            eyes.set(eyeCenter.x.toFixed(5),eyeCenter);
            eyeStrips++;
          }
        }
      }
      for(let j=0;j<count;j+=3){
        const [a,b,d]=[j,j+1,j+2].map(k=>points[index?.getX(k)??k]);
        const minX=Math.max(0,Math.floor(Math.min(a[0],b[0],d[0])));
        const minY=Math.max(0,Math.floor(Math.min(a[1],b[1],d[1])));
        const maxX=Math.min(cells-1,Math.ceil(Math.max(a[0],b[0],d[0])));
        const maxY=Math.min(cells-1,Math.ceil(Math.max(a[1],b[1],d[1])));
        const edge=(u,v,x,y)=>(x-u[0])*(v[1]-u[1])-(y-u[1])*(v[0]-u[0]);
        if(Math.abs(edge(a,b,d[0],d[1]))<1e-6)continue;
        for(let y=minY;y<=maxY;y++)for(let x=minX;x<=maxX;x++){
          const pix=y*cells+x;
          if(screen[pix])continue;
          const values=[edge(a,b,x+.5,y+.5),edge(b,d,x+.5,y+.5),edge(d,a,x+.5,y+.5)];
          if(values.every(v=>v>=0)||values.every(v=>v<=0))screen[pix]=1;
        }
      }
    }
  });
  return {screen,box,triangles,batches,eyeStrips,eyes};
}

test('174 world-themed recipes and all three rendered silhouette stages fit the original real collider',()=>{
  const station=getStation(), views=[], recipes=new Set(), worlds=new Set();
  assert.equal(SHOOTING_MODEL_COUNT,174);
  try{
    for(let level=1;level<=SHOOTING_MODEL_COUNT;level++){
      station.setLevel(level);
      const spec=shootingModelSpec(level), meta=station.root.userData;
      assert.deepEqual([meta.rank,meta.worldIndex,meta.stage,meta.zoneId],
        [level,Math.floor((level-1)/3),(level-1)%3+1,ALL_PROGRESSION_ORDER[Math.floor((level-1)/3)]]);
      worlds.add(spec.theme.id);
      const recipe=shootingModelBlueprint(level);
      const bricks=[recipe.foot,recipe.mass,recipe.detail].map(list=>list.map(([kind,,...pose])=>[kind,...pose]));
      recipes.add(JSON.stringify([bricks,recipe.facets.map(([, ...pose])=>pose),recipe.orbits.map(([, ...pose])=>pose)]));
      const a=geometryOf(station),b=geometryOf(station,.62),g=SHOOTING_GEOMETRY;
      assert.equal(a.eyeStrips,4,'physical X-eye bars level '+level);
      const stand=station.root.getObjectByName('mannequin-stand');
      assert.equal(a.eyes.size,2);
      for(const eye of a.eyes.values()){
        const front=new THREE.Vector3(eye.x,eye.y,eye.z+1);
        const ray=new THREE.Raycaster(front,new THREE.Vector3(0,0,-1),0,1.08);
        const first=ray.intersectObject(stand,true)[0], color=new THREE.Color();
        assert.ok(first&&Number.isInteger(first.instanceId),'no decoration hides the physical X level '+level);
        first.object.getColorAt(first.instanceId,color);
        assert.equal(color.getHex(),0x080a12,'X eye not behind art level '+level);
      }
      assert.ok(a.box.min.y>=0&&a.box.max.y<station.label.position.y&&a.box.max.y<g.colliderHeight,'clear label and collider height level '+level);
      assert.ok(a.box.min.x>=-g.colliderWidth/2-.0001&&a.box.max.x<=g.colliderWidth/2+.0001,'collider width level '+level);
      assert.ok(a.box.min.z>=g.targetZ-g.colliderDepth/2&&a.box.max.z<=g.targetZ+g.colliderDepth/2,'collider depth level '+level);
      assert.ok(a.batches<=9&&a.triangles<3800,'constrained batch and triangle budget level '+level);
      const combined=[...a.screen,...b.screen];
      for(const old of views){
        const changed=old.reduce((n,cell,k)=>n+Number(cell!==combined[k]),0);
        assert.ok(changed>=16,'same world still shows a different silhouette for each stage at L'+level+' ('+changed+' cells)');
      }
      views.push(combined);
      if(meta.stage===3)views.length=0;
    }
    assert.equal(recipes.size,174,'all geometric recipes are unique without colours');
    assert.equal(worlds.size,58);
  }finally{station.dispose();}
});

test('one re-used model pool across upgrades preserves hit, label and player anchors',()=>{
  const station=getStation(),{pivot,target,label,spot}=station;
  const before=target.getWorldPosition(new THREE.Vector3());
  station.hit();station.update(.1);
  assert.ok(pivot.rotation.x<0,'dummy recoils away from player');
  assert.ok(target.getWorldPosition(new THREE.Vector3()).z<before.z);
  station.update(.45);assert.equal(pivot.rotation.x,0);assert.equal(pivot.rotation.z,0);
  let released=0,materialsReleased=0;
  const meshes=[],materials=new Set();
  station.root.getObjectByName('mannequin-stand').traverse(node=>{
    if(node.isInstancedMesh){
      meshes.push(node);materials.add(node.material);node.addEventListener('dispose',()=>released++);
    }
  });
  for(const material of materials)material.addEventListener('dispose',()=>materialsReleased++);
  station.setLevel(5);assert.equal(station.level,5);
  assert.deepEqual(station.motif,{key:'green-silver',color:0x92e650,family:'refined',stage:2,worldId:'mars'});
  const committed=meshes.map(node=>node.instanceMatrix.version);
  station.setLevel(5);assert.deepEqual(meshes.map(node=>node.instanceMatrix.version),committed,'same rank skips upload');
  assert.strictEqual(station.target,target);assert.strictEqual(station.label,label);
  assert.strictEqual(station.spot,spot);assert.strictEqual(station.pivot,pivot);
  station.setLevel(200);assert.equal(station.level,174);
  assert.equal(station.motif.worldId,'exo-taless-senat');assert.equal(station.motif.stage,3);
  assert.equal(released,0,'no allocation or disposal on purchase');
  const currentMeshes=[];
  station.root.getObjectByName('mannequin-stand').traverse(node=>{if(node.isInstancedMesh)currentMeshes.push(node);});
  assert.deepEqual(currentMeshes,meshes);
  station.setLevel(Number.NaN);assert.equal(station.level,1);
  station.dispose();station.dispose();assert.equal(station.root.parent,null);
  assert.equal(released,meshes.length);assert.equal(materialsReleased,2);
});

test('late astral accents have subtle 3D motion with a static reduced-motion pose',()=>{
  const station=getStation(), rest=new THREE.Matrix4(), moving=new THREE.Matrix4(), reduced=new THREE.Matrix4();
  try{
    for(const level of [87,173,174]){
      station.setLevel(level);
      const arcs=station.root.getObjectByName('mannequin-arcs');
      assert.ok(arcs?.isInstancedMesh&&arcs.visible&&arcs.count>0);
      arcs.getMatrixAt(0,rest);
      station.update(.1,1.23,false);arcs.getMatrixAt(0,moving);
      assert.notDeepEqual(moving.elements,rest.elements);
      const {box}=geometryOf(station), g=SHOOTING_GEOMETRY;
      assert.ok(box.min.x>=-g.colliderWidth/2-.0001&&box.max.x<=g.colliderWidth/2+.0001,'animated silhouette stays in lane');
      assert.ok(box.max.y<station.label.position.y,'animated silhouette remains below its label');
      station.update(.1,2.38,true);arcs.getMatrixAt(0,reduced);
      assert.deepEqual(reduced.elements,rest.elements);
    }
  }finally{station.dispose();}
});
