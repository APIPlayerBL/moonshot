import * as T from 'three';

const MAX_TARGETS=8;
const EDGE_PAD=3;
const DEPTH_EPS=.012;
const finite=Number.isFinite;

function rect(value){
  if(!value)return null;
  const left=value.left??value.x, top=value.top??value.y, {width,height}=value;
  return [left,top,width,height].every(finite)&&width>2&&height>2?{left,top,width,height}:null;
}
function descendsFrom(object,root){
  for(let current=object;current;current=current.parent)if(current===root)return true;
  return false;
}
function shown(object,scope){
  for(let current=object;current;current=current.parent){
    if(!current.visible)return false;
    if(current===scope)return true;
  }
  return !scope;
}
function opaque(material){
  return Boolean(material&&material.visible!==false&&material.transparent!==true&&material.depthWrite!==false&&
    material.depthTest!==false&&(!finite(material.opacity)||material.opacity>=.98));
}
function opaqueMesh(object){
  if(!object?.isMesh)return false;
  return Array.isArray(object.material)?object.material.some(opaque):opaque(object.material);
}
function opaqueHit(hit,scope){
  const {object,face}=hit, material=Array.isArray(object.material)?object.material[face?.materialIndex??0]:object.material;
  return opaque(material)&&shown(object,scope);
}
function inRect(x,y,border,pad=0){
  return x>=border.left+pad&&x<=border.left+border.width-pad&&y>=border.top+pad&&y<=border.top+border.height-pad;
}

/**
 * Project labels into CSS client pixels. Call from the active view at a modest rate.
 * The view may supply its own read-only, real-geometry blocker; ranch uses scene meshes.
 * This module never changes target transforms, materials, aim state, DOM, or economy.
 */
export function createAnimalLabelProjector(){
  const profileCache=new WeakMap();
  const raycaster=new T.Raycaster(),blockRay=new T.Raycaster(),hitBuffer=[],blockBuffer=[];
  const origin=new T.Vector3(),direction=new T.Vector3(),blockDirection=new T.Vector3();
  const cameraSpace=new T.Vector3(),clip=new T.Vector3(),bounds=new T.Box3(),meshBounds=new T.Box3();
  const rootInverse=new T.Matrix4(),toRoot=new T.Matrix4();
  const bodyWorld=new T.Vector3(),bodyLocal=new T.Vector3(),labelWorld=new T.Vector3();
  const headWorld=new T.Vector3(),edgeA=new T.Vector3(),edgeB=new T.Vector3();
  const labelPoint={},animalPoint={};

  function profile(root,hintHead,hintBody){
    const cached=profileCache.get(root),model=root.children[0],parts=root.children.length;
    // A Lunar spawn can keep the outer root while swapping its scaled rarity model.
    if(cached&&cached.model===model&&cached.parts===parts&&cached.hintHead===hintHead&&cached.hintBody===hintBody)return cached;
    bounds.makeEmpty();rootInverse.copy(root.matrixWorld).invert();
    root.traverseVisible(mesh=>{
      if(!opaqueMesh(mesh)||!mesh.geometry)return;
      let box=mesh.geometry.boundingBox;
      if(mesh.isInstancedMesh){
        if(!mesh.boundingBox)mesh.computeBoundingBox();
        box=mesh.boundingBox;
      }else if(!box){
        mesh.geometry.computeBoundingBox();
        box=mesh.geometry.boundingBox;
      }
      if(!box||box.isEmpty())return;
      meshBounds.copy(box).applyMatrix4(toRoot.multiplyMatrices(rootInverse,mesh.matrixWorld));
      bounds.union(meshBounds);
    });
    if(bounds.isEmpty())return null;
    const box=bounds.clone(),center=bounds.getCenter(new T.Vector3()),size=bounds.getSize(new T.Vector3());
    if(![...center.toArray(),...size.toArray()].every(finite)||Math.max(size.x,size.y,size.z)<.001)return null;
    const body=root.getObjectByName('lunar-rabbit-torso')??root.getObjectByName('mars-creature-torso')??root.getObjectByName('planet-creature-body');
    const head=root.getObjectByName('lunar-rabbit-head')??root.getObjectByName('mars-creature-head')??root.getObjectByName('planet-creature-head');
    const result={box,center,size,body,head,model,parts,hintHead,hintBody};
    profileCache.set(root,result);
    return result;
  }

  function projectPoint(world,camera,viewport,lens,out,pad){
    cameraSpace.copy(world).applyMatrix4(camera.matrixWorldInverse);
    const depth=-cameraSpace.z;
    if(!finite(depth)||depth<=Math.max(.001,camera.near)||depth>=camera.far)return false;
    clip.copy(world).project(camera);
    if(![clip.x,clip.y,clip.z].every(finite)||clip.z < -1||clip.z > 1)return false;
    const x=viewport.left+(.5+.5*clip.x)*viewport.width;
    const y=viewport.top+(.5-.5*clip.y)*viewport.height;
    if(!inRect(x,y,viewport,pad))return false;
    if(lens){
      const dx=x-lens.left-lens.width*.5,dy=y-lens.top-lens.height*.5;
      const r=Math.min(lens.width,lens.height)*.5-pad;
      if(r<=0||dx*dx+dy*dy>=r*r)return false;
    }
    out.x=x;out.y=y;out.depth=depth;
    return true;
  }

  function setBlockRay(to,camera){
    blockDirection.subVectors(to,origin);
    const distance=blockDirection.length();
    if(distance<=DEPTH_EPS)return false;
    blockRay.layers.mask=camera.layers.mask;
    blockRay.near=Math.max(0,camera.near);
    blockRay.far=Math.min(camera.far,distance-DEPTH_EPS);
    blockRay.set(origin,blockDirection.multiplyScalar(1/distance));
    return blockRay.far>blockRay.near;
  }

  function blocked(to,camera,scene,targetRoot,solids,otherRoots,viewBlocker){
    if(!setBlockRay(to,camera))return true;
    if(viewBlocker&&viewBlocker(origin,to))return true;
    for(const mesh of solids){
      if(descendsFrom(mesh,targetRoot)||!opaqueMesh(mesh)||!shown(mesh,scene))continue;
      blockBuffer.length=0;blockRay.intersectObject(mesh,false,blockBuffer);
      if(blockBuffer.some(hit=>opaqueHit(hit,scene)))return true;
    }
    for(const root of otherRoots){
      if(root===targetRoot||descendsFrom(root,targetRoot))continue;
      blockBuffer.length=0;blockRay.intersectObject(root,true,blockBuffer);
      if(blockBuffer.some(hit=>opaqueHit(hit,scene)))return true;
    }
    return false;
  }

  function visibleSample(to,root,camera,scene,viewport,lens,solids,otherRoots,viewBlocker){
    if(!projectPoint(to,camera,viewport,lens,animalPoint,0))return false;
    direction.subVectors(to,origin);
    const distance=direction.length();
    if(distance<=DEPTH_EPS)return false;
    raycaster.layers.mask=camera.layers.mask;
    raycaster.near=Math.max(0,camera.near);
    raycaster.far=Math.min(camera.far,distance+.35);
    raycaster.set(origin,direction.multiplyScalar(1/distance));
    hitBuffer.length=0;raycaster.intersectObject(root,true,hitBuffer);
    const hit=hitBuffer.find(item=>opaqueHit(item,scene));
    return Boolean(hit&&!blocked(hit.point,camera,scene,root,solids,otherRoots,viewBlocker));
  }

  function project({scene=null,camera,targets,viewport:frame,lens:lensFrame=null,isOccluded=null,occluders=null}={}){
    const viewport=rect(frame),lens=lensFrame?rect(lensFrame):null;
    if(!camera?.isCamera||!viewport||(lensFrame&&!lens)||!Array.isArray(targets)||!targets.length)return [];
    const scope=scene?.isObject3D?scene:null;
    const viewBlocker=typeof isOccluded==='function'?isOccluded:typeof occluders==='function'?occluders:null;
    if(scope)scope.updateMatrixWorld();
    camera.updateWorldMatrix(true,false);camera.getWorldPosition(origin);
    const input=targets.filter(t=>t?.root?.isObject3D&&shown(t.root,scope)).slice(0,MAX_TARGETS);
    const solids=Array.isArray(occluders)?occluders.filter(opaqueMesh):[];
    if(!viewBlocker&&!Array.isArray(occluders))scope?.traverseVisible(object=>{if(opaqueMesh(object))solids.push(object);});
    const otherRoots=viewBlocker||Array.isArray(occluders)?input.map(t=>t.root):[];
    const out=[];
    const visible=(to,root)=>visibleSample(to,root,camera,scope,viewport,lens,solids,otherRoots,viewBlocker);
    for(const target of input){
      const root=target.root;
      if(!scope)root.updateWorldMatrix(true,true);
      if(!camera.layers.test(root.layers))continue;
      const info=profile(root,target.head,target.body);
      if(!info)continue;
      const {box,center,size}=info,body=target.body??info.body,head=target.head??info.head;
      rootInverse.copy(root.matrixWorld).invert();
      if(body&&body!==root&&shown(body,scope))body.getWorldPosition(bodyWorld);
      else bodyWorld.copy(center).applyMatrix4(root.matrixWorld);
      bodyLocal.copy(bodyWorld).applyMatrix4(rootInverse);
      // The x/z center follows the real trunk, but ears/tentacles cannot shake the text.
      labelWorld.set(bodyLocal.x,box.max.y+T.MathUtils.clamp(size.y*.09,.065,.16),bodyLocal.z).applyMatrix4(root.matrixWorld);
      if(!projectPoint(labelWorld,camera,viewport,lens,labelPoint,EDGE_PAD))continue;
      if(blocked(labelWorld,camera,scope,root,solids,otherRoots,viewBlocker))continue;
      let exposed=visible(bodyWorld,root);
      if(!exposed&&head&&head!==root&&shown(head,scope)){
        head.getWorldPosition(headWorld);
        if(headWorld.distanceToSquared(bodyWorld)>.0005)exposed=visible(headWorld,root);
      }
      // A slat may cover the torso center. Look only for real mesh intersections
      // along the nearby upper sides, never a free-space or bounding-box-only hit.
      if(!exposed){
        edgeA.set(center.x-size.x*.20,center.y+size.y*.12,bodyLocal.z).applyMatrix4(root.matrixWorld);
        edgeB.set(center.x+size.x*.20,center.y+size.y*.12,bodyLocal.z).applyMatrix4(root.matrixWorld);
        exposed=visible(edgeA,root)||visible(edgeB,root);
      }
      if(exposed)out.push({target,x:labelPoint.x,y:labelPoint.y,depth:labelPoint.depth});
    }
    return out;
  }

  return {project};
}
