import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { ALL_PROGRESSION_ORDER } from './solar-system.js';
import { MAX_TELESCOPE_LEVEL,telescopeOpticalLevel } from './ranch-economy.js';
import { TELESCOPE_MOUNT,TELESCOPE_ART_LEVELS,createTelescopeRig,telescopeBlueprint,telescopeVisualSpec } from './telescope-rig.js';

function setup(){
  const target=new THREE.Vector3(TELESCOPE_MOUNT.x,TELESCOPE_MOUNT.y,200);
  return createTelescopeRig(new THREE.Scene(),{target});
}

function rasterizedSilhouette(root,angle){
  const grid=32,sample=new Uint8Array(grid*grid),c=Math.cos(angle),s=Math.sin(angle);
  const local=new THREE.Matrix4(), matrix=new THREE.Matrix4(),v=new THREE.Vector3();
  const edge=(a,b,x,y)=>(x-a[0])*(b[1]-a[1])-(y-a[1])*(b[0]-a[0]);
  for(const mesh of root.children){
    if(mesh.name.includes('mount')||mesh.name==='telescope-yoke')continue;
    const pos=mesh.geometry.attributes.position,index=mesh.geometry.index,n=index?.count??pos.count;
    for(let i=0;i<mesh.count;i++){
      mesh.getMatrixAt(i,local);matrix.multiplyMatrices(mesh.matrixWorld,local);
      const points=[];
      for(let j=0;j<pos.count;j++){
        v.fromBufferAttribute(pos,j).applyMatrix4(matrix);
        const x=v.x-TELESCOPE_MOUNT.x,y=v.y-TELESCOPE_MOUNT.y,z=v.z-TELESCOPE_MOUNT.z;
        points.push([(x*c+z*s+2.03)/4.06*grid,(y+.91)/2.02*grid]);
      }
      for(let j=0;j<n;j+=3){
        const a=points[index?.getX(j)??j],b=points[index?.getX(j+1)??j+1],d=points[index?.getX(j+2)??j+2];
        if(Math.abs(edge(a,b,d[0],d[1]))<1e-7)continue;
        const loX=Math.max(0,Math.floor(Math.min(a[0],b[0],d[0])));
        const hiX=Math.min(grid-1,Math.floor(Math.max(a[0],b[0],d[0])));
        const loY=Math.max(0,Math.floor(Math.min(a[1],b[1],d[1])));
        const hiY=Math.min(grid-1,Math.floor(Math.max(a[1],b[1],d[1])));
        for(let y=loY;y<=hiY;y++)for(let x=loX;x<=hiX;x++){
          const tile=y*grid+x;if(sample[tile])continue;
          const e1=edge(a,b,x+.5,y+.5),e2=edge(b,d,x+.5,y+.5),e3=edge(d,a,x+.5,y+.5);
          if((e1>=0&&e2>=0&&e3>=0)||(e1<=0&&e2<=0&&e3<=0))sample[tile]=1;
        }
      }
    }
  }
  return sample;
}

test('all 174 ranks follow the 58 actual worlds with unique geometric recipes and independent optical power',()=>{
  assert.equal(TELESCOPE_ART_LEVELS,174);assert.equal(MAX_TELESCOPE_LEVEL,TELESCOPE_ART_LEVELS);
  const recipes=new Set(),themes=new Set();
  for(let rank=1;rank<=174;rank++){
    const spec=telescopeVisualSpec(rank),{stage,index,theme}=spec;
    assert.equal(theme.zoneId,ALL_PROGRESSION_ORDER[index]);
    assert.equal(index,Math.floor((rank-1)/3));
    assert.equal(stage,(rank-1)%3+1);
    assert.equal(spec.opticalLevel,telescopeOpticalLevel(rank));
    const {moving}=telescopeBlueprint(spec);
    recipes.add(JSON.stringify(moving.map(([shape,,...pose])=>[shape,...pose])));
    themes.add(JSON.stringify([theme.frame,theme.ring,theme.glass,theme.crest]));
  }
  assert.equal(themes.size,58);
  assert.equal(recipes.size,174,'all geometric recipes are unique without colours');
  assert.equal(telescopeVisualSpec(1,16).opticalLevel,16);
  assert.deepEqual(telescopeBlueprint(telescopeVisualSpec(1,16)),telescopeBlueprint(telescopeVisualSpec(1,1)));
  assert.equal(telescopeVisualSpec(174).opticalLevel,16);
});

test('one bounded instanced rig renders all ranks and all three genuinely distinct silhouettes per world',()=>{
  const rig=setup(),{root}=rig, handles=[...root.children], bounds=new THREE.Box3();
  let set=[];
  try{
    for(let rank=1;rank<=174;rank++){
      const spec=rig.setLevel(rank);
      root.updateMatrixWorld(true);
      assert.deepEqual(root.children,handles,'no new heap of persistent meshes');
      assert.ok(handles.every(m=>m.isInstancedMesh&&m.material&&m.count<=m.instanceMatrix.count));
      assert.equal(root.userData.zoneId,spec.theme.zoneId);
      assert.equal(root.userData.stage,spec.stage);
      let triangles=0;
      for(const m of handles)triangles+=m.count*(m.geometry.index?.count??m.geometry.attributes.position.count)/3;
      assert.ok(triangles<=5600,'mobile budget');
      bounds.setFromObject(root);
      assert.ok(bounds.min.x>-1.56&&bounds.max.x<1.56&&bounds.min.y>-.005&&bounds.max.y<3.36);
      assert.ok(bounds.min.z>13.99&&bounds.max.z<17.93,'same near/far optical envelope');
      const front=rasterizedSilhouette(root,.20),side=rasterizedSilhouette(root,1.31);
      const view=[...front,...side];
      for(const old of set)assert.ok(view.reduce((n,x,i)=>n+Number(x!==old[i]),0)>=38,
        'stage '+spec.stage+' silhouette of '+spec.theme.zoneId+' is not a recolor');
      set.push(view);
      if(spec.stage===3)set=[];
    }
    assert.equal(handles.length,8);
  }finally{rig.dispose();}
});

test('optics floor only changes luminosity; repeated swaps preserve aim and dispose private pools once',()=>{
  const rig=setup(),{root}=rig;
  const barrel=root.getObjectByName('telescope-barrel');
  const glass=root.getObjectByName('telescope-glass');
  const yoke=root.getObjectByName('telescope-yoke');
  const fixed=root.getObjectByName('telescope-mount-rims');
  const materials=new Set(root.children.map(node=>node.material));
  let meshDisposals=0,materialDisposals=0;
  for(const mesh of root.children)mesh.addEventListener('dispose',()=>meshDisposals++);
  for(const material of materials)material.addEventListener('dispose',()=>materialDisposals++);
  rig.setAim(.57,.20);
  const quaternion=barrel.quaternion.clone();
  const original=glass.instanceMatrix.array.slice();
  const previousGlow=glass.material.emissiveIntensity;
  rig.setLevel(1,16);
  assert.deepEqual(glass.instanceMatrix.array,original,'grandfathered luck does not buy geometry');
  assert.ok(glass.material.emissiveIntensity>previousGlow);
  rig.setLevel(174,16);
  assert.equal(root.userData.zoneId,ALL_PROGRESSION_ORDER.at(-1));
  assert.equal(root.userData.stage,3);
  assert.deepEqual(barrel.quaternion.toArray(),quaternion.toArray());
  assert.deepEqual(glass.quaternion.toArray(),quaternion.toArray());
  assert.equal(barrel.rotation.y,-.57);assert.equal(yoke.rotation.y,-.57);
  assert.equal(barrel.rotation.x,-.20);assert.equal(yoke.rotation.x,0);
  assert.equal(fixed.rotation.y,0);
  const orientation=barrel.quaternion.toArray();
  rig.setAim(Infinity,0);assert.deepEqual(barrel.quaternion.toArray(),orientation);
  rig.dispose();rig.dispose();
  assert.equal(meshDisposals,8);
  assert.equal(materialDisposals,2);
  assert.equal(root.parent,null);
});
