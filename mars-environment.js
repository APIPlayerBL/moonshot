import * as T from 'three';
import {addBrickTerraces,brickTerrainMaterial,brickStrataMaterial} from './brick-environment.js';
import {addSurveyDistricts,addSurveyFloor,surveySceneryClear,makeSurveyGround,surveyWingHeight,SURVEY_SKY_RADIUS} from './planet-environment.js';
import {createMarsSky} from './mars-visuals.js';

function authoredGround(x,z){
  const d=Math.hypot(x,8-z),grand=T.MathUtils.smoothstep(d,74,134);
  const slope=-(Math.max(0,-z-15)**2)/(420+225*grand);
  const bands=.19*Math.sin(x*.52+z*.19)+.13*Math.cos(z*.54-x*.25)+.028*Math.sin(x*5.6+z*4.2);
  const channel=z+10-.21*x-1.6*Math.sin(x*.1);
  // Preserve the original oxide basin, then add a winding outflow and a
  // broad sunlit shelf on opposite sides rather than simply scaling the basin.
  const west=z+23+.31*x+2.9*Math.sin(x*.13+.45);
  const east=z+25-.26*x-1.8*Math.sin(x*.16);
  const outlying=T.MathUtils.smoothstep(Math.hypot(x,8-z),17,37);
  const branches=outlying*(-.54*Math.exp(-west*west/9)+.42*Math.exp(-east*east/25)+.21*Math.sin(z*.64-x*.26));
  const distant=T.MathUtils.smoothstep(d,47,75);
  const secondary=z+61-.17*x+5.1*Math.sin(x*.074);
  const backdrop=distant*(-1.56*Math.exp(-secondary*secondary/38)
    +3.22*Math.exp(-((x+42)**2/287+(z+61)**2/194))
    +3.08*Math.exp(-((x-37)**2/328+(z+62)**2/219)));
  const grandRift=z+95+.20*x+6.1*Math.sin(x*.069);
  const upland=grand*(-2.6*Math.exp(-grandRift*grandRift/58)
    +5.42*Math.exp(-((x+60)**2/495+(z+86)**2/298))
    +5.14*Math.exp(-((x-62)**2/478+(z+101)**2/376)));
  const h=slope+bands-.61*Math.exp(-(channel*channel)/7.6)
    +1.45*Math.exp(-((x+12.8)**2/27+(z+15.2)**2/20))
    +2.16*Math.exp(-((x-15.9)**2/29+(z+20.4)**2/30))+branches+backdrop+upland;
  return surveyWingHeight(7,x,z,h);
}

export function createMarsEnvironment(scene){
  const occluders=[],objects=[],resources=new Set(),ground=makeSurveyGround(authoredGround,{id:'mars'});
  const register=object=>{
    objects.push(object);scene.add(object);
    object.traverse(o=>{if(o.geometry)resources.add(o.geometry);if(o.material)resources.add(o.material);});
    return object;
  };
  scene.background=new T.Color(0x54364b);scene.fog=new T.FogExp2(0x9c6f63,.0125);
  const sky=createMarsSky();sky.position.set(0,2.52,8);sky.scale.setScalar(SURVEY_SKY_RADIUS/88);
  // The Mars sky factory caches its sphere; a disposed visit owns only its material.
  register(sky);sky.traverse(o=>{if(o.geometry)resources.delete(o.geometry);});
  register(new T.HemisphereLight(0xf0dfdc,0x78667d,1.18));
  const sun=new T.DirectionalLight(0xffce9e,2.18);sun.position.set(-9,11,7);register(sun);
  const bounce=new T.DirectionalLight(0xa4beff,.96);bounce.position.set(6,5,-12);register(bounce);
  const clay=new T.Color(0xa6533a),rust=new T.Color(0x693a34),sand=new T.Color(0xd98b62);
  const tint=new T.Color(),material=brickTerrainMaterial({step:1.86});
  const contains=addSurveyFloor({id:'mars',ground,material,register,occluders,paint(x,z){
    const vein=(1+Math.sin(z*.78-x*.36+Math.sin(x*.42)))*.5;
    const grit=.96+.037*Math.cos(x*2.83-z*3.57)*Math.sin(z*2.15+x*1.97);
    const oxides=T.MathUtils.smoothstep(Math.hypot(x,8-z),15,36);
    const branch=z+23+.31*x+2.9*Math.sin(x*.13+.45);
    tint.copy(clay).lerp(vein>.5?sand:rust,Math.abs(vein-.5)*.49).multiplyScalar(grit);
    const deep=.5+.5*Math.sin(z*.29+x*.18+.8*Math.cos(x*.17));
    const district=T.MathUtils.smoothstep(Math.hypot(x,8-z),41,76);
    return tint.lerp(x>0?sand:rust,oxides*(x>0?.14:.18)+.16*oxides*Math.exp(-branch*branch/14))
      .lerp(deep>.46?sand:rust,Math.abs(deep-.5)*.24*district);
  }});

  let state=5462143;
  const rand=()=>((state=Math.imul(state,1664525)+1013904223>>>0)/4294967296);
  const basalt=new T.DodecahedronGeometry(.70,0),plateau=new T.CylinderGeometry(.56,.81,1,7);
  const temp=new T.Object3D(),rock=brickStrataMaterial({roughness:.52});
  const stones=new T.InstancedMesh(basalt,rock,360),mesas=new T.InstancedMesh(plateau,rock,44),colors=new T.Color();
  function put(batch,i,x,y,z,sx,sy,sz,color){
    temp.position.set(x,y,z);temp.scale.set(sx,sy,sz);temp.rotation.set(0,rand()*Math.PI*2,0);temp.updateMatrix();
    batch.setMatrixAt(i,temp.matrix);batch.setColorAt(i,colors.setHex(color));
  }
  for(let i=0;i<stones.count;i++){
    const far=i>=290,x=rand()*(far?116:50)-(far?58:25),z=far?-28-rand()*46:rand()*43-36;
    const loose=.045+rand()**3*.47;
    const s=surveySceneryClear(x,z,loose+.15)?loose:Math.min(loose,.14);
    put(stones,i,x,ground(x,z)+s*.27,z,s,s*.62,s*.84,rand()<.48?0x733727:0xb26a47);
  }
  for(let i=0;i<mesas.count;i++){
    const side=i%2?-1:1;
    const d=65.0+rand()*18.6,angle=side*(.35+rand()*.58);
    let x=Math.sin(angle)*d,z=8-Math.cos(angle)*d,r=1.45+rand()*2.1,h=.73+rand()*3.4;
    if(i>=36||!surveySceneryClear(x,z,r*1.52+.62)){
      const remote=91.7+(d-65.0)*1.24+(i>=36?7.2:0);
      x=Math.sin(angle)*remote;z=8-Math.cos(angle)*remote;
      r*=1.33;h*=1.24;
    }
    const c=i%3===0?0xc47851:i%3===1?0x9f4b35:0x9d573e;
    put(mesas,i,x,ground(x,z)+h*.50-.07,z,r*1.35,h,r,c);
  }
  for(const batch of [stones,mesas]){
    batch.name=batch===stones?'mars-basalt-scree':'mars-oxide-tablelands';
    batch.computeBoundingSphere();register(batch);occluders.push(batch);
  }
  const oldObjects=new Set(scene.children);
  const terraces=addBrickTerraces(scene,{id:'mars',ground,colors:[0xc37551,0x884735,0xe89a67],far:-66.7,span:34,steps:7});
  for(const part of scene.children)if(!oldObjects.has(part)&&part.isMesh&&!part.material.transparent)occluders.push(part);
  const districts=addSurveyDistricts(scene,{id:'mars',mode:7,ground,occluders});
  return {
    ground,contains,footprint:ground.footprint,occluders,atmospheric:false,
    dispose(){districts.dispose();terraces.dispose();for(const object of objects)scene.remove(object);for(const resource of resources)resource.dispose();},
  };
}
