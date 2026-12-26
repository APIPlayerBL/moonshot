// MOONSHOT original procedural toy-plastic kit. No textures, external assets or per-part materials.
import {BufferGeometry,Color,Float32BufferAttribute,InstancedMesh,Object3D,DynamicDrawUsage} from 'three';
import {createBrickPlastic} from './brick-surface.js';

const alias=Object.freeze({block:'block',plate:'block',seam:'block',slope:'slope',wedge:'slope',stud:'stud',pin:'stud',hinge:'stud',tile:'tile',microStud:'microStud'});
const shared=new Map();
const unitShapes=['block','slope','stud','tile','microStud'];
const direction=[-1,1];
function meshFaces(faces, center=[0,0,0]){
  const vertices=[];
  for(const verticesInFace of faces){
    const [a,b,c]=verticesInFace;
    const u=b.map((value,i)=>value-a[i]),v=c.map((value,i)=>value-a[i]);
    const n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];
    const facing=n.reduce((sum,value,i)=>sum+value*(a[i]-center[i]),0);
    for(let i=1;i<verticesInFace.length-1;i++){
      vertices.push(...a,...verticesInFace[facing<0?i+1:i],...verticesInFace[facing<0?i:i+1]);
    }
  }
  const geo=new BufferGeometry();
  geo.setAttribute('position',new Float32BufferAttribute(vertices,3));
  geo.computeVertexNormals();
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}
function block(){
  const h=.5,c=.40,faces=[];
  for(let axis=0;axis<3;axis++)for(const end of direction){
    const along=(axis+1)%3,across=(axis+2)%3;
    faces.push([[-c,-c],[c,-c],[c,c],[-c,c]].map(([u,v])=>{
      const p=[0,0,0];p[axis]=end*h;p[along]=u;p[across]=v;return p;
    }));
  }
  for(let along=0;along<3;along++)for(const u of direction)for(const v of direction){
    const axisA=(along+1)%3,axisB=(along+2)%3;
    faces.push([[-c,h,c],[c,h,c],[c,c,h],[-c,c,h]].map(([t,a,b])=>{
      const p=[0,0,0];p[along]=t;p[axisA]=u*a;p[axisB]=v*b;return p;
    }));
  }
  for(const x of direction)for(const y of direction)for(const z of direction){
    faces.push([[x*h,y*c,z*c],[x*c,y*h,z*c],[x*c,y*c,z*h]]);
  }
  return meshFaces(faces);
}
function slope(){
  const p=[[-.5,-.5,-.5],[.5,-.5,-.5],[.5,-.5,.5],[-.5,-.5,.5],
    [-.5,-.26,-.5],[.5,-.26,-.5],[.5,.5,.5],[-.5,.5,.5]];
  const faces=[[0,1,2,3],[4,5,6,7],[0,1,5,4],[1,2,6,5],[2,3,7,6],[3,0,4,7]];
  return meshFaces(faces.map(face=>face.map(i=>p[i])),[0,-.3,0]);
}
function tile(){
  // Lower-floor plate: keep its full contact AABB and the lit top bevel without rounded vertical corners.
  const ring=(w,y)=>[[-w,y,-w],[w,y,-w],[w,y,w],[-w,y,w]];
  const rings=[ring(.5,-.5),ring(.5,.32),ring(.42,.5)];
  const faces=[rings[0],rings[2]];
  for(let row=1;row<rings.length;row++)for(let i=0;i<4;i++){
    const j=(i+1)%4;faces.push([rings[row-1][i],rings[row-1][j],rings[row][j],rings[row][i]]);
  }
  return meshFaces(faces);
}
function roundStud(sides,profile){
  const rings=profile.map(([y,r])=>Array.from({length:sides},(_,i)=>{
    const a=2*Math.PI*i/sides;return [r*Math.cos(a),y,r*Math.sin(a)];
  }));
  const faces=[rings[0],rings.at(-1)];
  for(let row=1;row<rings.length;row++)for(let i=0;i<sides;i++){
    const j=(i+1)%sides;faces.push([rings[row-1][i],rings[row-1][j],rings[row][j],rings[row][i]]);
  }
  return meshFaces(faces);
}
function stud(){
  return roundStud(12,[[-.5,.43],[-.40,.5],[.31,.5],[.5,.40]]);
}
function microStud(){
  // Moulded top chamfer, cheaper for low-profile ground fields: 44 vs 92 triangles.
  return roundStud(8,[[-.5,.5],[.25,.5],[.5,.37]]);
}
const factories={block,slope,stud,tile,microStud};
function shapeOf(shape){
  if(typeof shape!=='string'||!Object.hasOwn(alias,shape))throw new RangeError('Unknown brick primitive: '+shape);
  return alias[shape];
}
function geometry(shape){
  if(!shared.has(shape)){
    const resource=factories[shape]();resource.name='moonshot-brick-'+shape;shared.set(shape,resource);
  }
  return shared.get(shape);
}

export function createBrickMaterial(options={}){
  return createBrickPlastic({roughness:.42,metalness:.015,...options});
}

// Explicit ownership: a pool owns one material unless its caller passes a shared material,
// and one matrix/color stream per used shape. Tiny immutable unit geometries remain cached.
export function createBrickInstancePool(parent,{
  name='bricks',capacities,castShadow=false,receiveShadow=false,roughness=.42,dynamic=true,material:suppliedMaterial=null
}={}){
  if(!parent?.isObject3D)throw new TypeError('Brick parent must be an Object3D');
  if(suppliedMaterial!==null&&!suppliedMaterial.isMeshStandardMaterial)throw new TypeError('Expected a standard plastic brick material');
  const ownsMaterial=suppliedMaterial===null;
  const material=suppliedMaterial??createBrickMaterial({roughness});
  const meshes=[],buckets={};
  const color=new Color();
  let disposed=false;
  for(const shape of unitShapes){
    const capacity=capacities?.[shape]||0;
    if(!Number.isSafeInteger(capacity)||capacity<0)throw new RangeError('Invalid brick capacity');
    if(!capacity)continue;
    const mesh=new InstancedMesh(geometry(shape),material,capacity);
    mesh.name=name+'-'+shape;mesh.count=0;mesh.castShadow=castShadow;mesh.receiveShadow=receiveShadow;
    if(dynamic){mesh.frustumCulled=false;mesh.instanceMatrix.setUsage(DynamicDrawUsage);}
    parent.add(mesh);meshes.push(mesh);buckets[shape]={mesh,idx:0,capacity};
  }
  function begin(){
    if(!disposed)for(const bucket of Object.values(buckets))bucket.idx=0;
  }
  function add(shape,tint,matrix,writeColor=true){
    if(disposed)return false;
    const bucket=buckets[shapeOf(shape)];
    if(!bucket||bucket.idx>=bucket.capacity)return false;
    const idx=bucket.idx++;
    bucket.mesh.setMatrixAt(idx,matrix);
    if(writeColor||!bucket.mesh.instanceColor)bucket.mesh.setColorAt(idx,color.set(tint));
    return true;
  }
  function finish(writeColor=true){
    if(disposed)return meshes;
    for(const {mesh,idx} of Object.values(buckets)){
      mesh.count=idx;
      mesh.instanceMatrix.needsUpdate=true;
      if(writeColor&&mesh.instanceColor)mesh.instanceColor.needsUpdate=true;
      if(!dynamic){mesh.computeBoundingSphere();mesh.computeBoundingBox();}
    }
    return meshes;
  }
  function dispose(){
    if(disposed)return;
    disposed=true;
    for(const mesh of meshes){mesh.removeFromParent();mesh.dispose();}
    if(ownsMaterial)material.dispose();
  }
  return {meshes,begin,add,finish,dispose};
}

// Transform tuples are released after finish; no clone/merge or UV buffers.
export function createBrickBatch(parent,options={}){
  let pending=[],pool=null,disposed=false;
  const capacities={block:0,slope:0,stud:0,tile:0,microStud:0};
  function add(shape,tint,x,y,z,w,h,d,rx=0,ry=0,rz=0){
    if(disposed||pool)throw new Error('Brick batch already finalized or disposed');
    const key=shapeOf(shape);
    if(![x,y,z,w,h,d,rx,ry,rz].every(Number.isFinite)||w<=0||h<=0||d<=0)throw new RangeError('Invalid brick transform');
    capacities[key]++;
    pending.push([key,tint,x,y,z,w,h,d,rx,ry,rz]);
    return this;
  }
  function finish(){
    if(disposed)return [];
    if(pool)return pool.meshes;
    if(!pending.length)return [];
    pool=createBrickInstancePool(parent,{...options,dynamic:false,capacities});
    const scratch=new Object3D();
    for(const [shape,tint,x,y,z,w,h,d,rx,ry,rz] of pending){
      scratch.position.set(x,y,z);scratch.scale.set(w,h,d);scratch.rotation.set(rx,ry,rz);
      scratch.updateMatrix();pool.add(shape,tint,scratch.matrix);
    }
    pending=[];
    return pool.finish();
  }
  function dispose(){
    if(disposed)return;
    disposed=true;pending=[];pool?.dispose();
  }
  return {add,finish,dispose};
}