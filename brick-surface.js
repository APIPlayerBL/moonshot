import { MeshStandardMaterial, MathUtils } from 'three';

const finished=new WeakSet();

// Slightly satin injection-molded plastic. No map, extra light pass or geometry:
// the broad highlight comes from the real bevel normals under the scene lights.
export function finishBrickPlastic(material,{grain=.055,frequency=19}={}){
  if(!material?.isMeshStandardMaterial||finished.has(material))return material;
  const amount=MathUtils.clamp(Number.isFinite(grain)?grain:.055,0,.085);
  const rate=MathUtils.clamp(Number.isFinite(frequency)?frequency:19,5,36);
  const priorCompile=material.onBeforeCompile;
  const priorKey=material.customProgramCacheKey();
  material.onBeforeCompile=function(shader,renderer){
    priorCompile.call(this,shader,renderer);
    shader.uniforms.moldRoughness={value:amount};
    shader.uniforms.moldFrequency={value:rate};
    shader.vertexShader=shader.vertexShader
      .replace('#include <common>','#include <common>\nvarying vec3 vMoldObject;')
      .replace('#include <begin_vertex>','#include <begin_vertex>\nvMoldObject=position;');
    shader.fragmentShader=shader.fragmentShader
      .replace('#include <common>',[
        '#include <common>','varying vec3 vMoldObject;','uniform float moldRoughness,moldFrequency;',
      ].join('\n'))
      .replace('#include <roughnessmap_fragment>',[
        '#include <roughnessmap_fragment>',
        'vec3 moldP=vMoldObject*moldFrequency;',
        'float moldFootprint=max(length(dFdx(moldP)),length(dFdy(moldP)));',
        'float moldResolved=1.-smoothstep(.20,.90,moldFootprint);',
        'float moldPebble=cos(dot(moldP,vec3(.77,.15,.61)))*sin(dot(moldP,vec3(-.18,.79,.53)));',
        'roughnessFactor=clamp(roughnessFactor+(moldPebble*.62+.16)*moldRoughness*moldResolved,.26,.92);',
      ].join('\n'));
  };
  material.customProgramCacheKey=()=>priorKey+'|mold-satin-v1';
  finished.add(material);
  material.needsUpdate=true;
  return material;
}

export function createBrickPlastic(params={},finish={}){
  return finishBrickPlastic(new MeshStandardMaterial({
    roughness:.39,metalness:.012,...params,
  }),finish);
}
