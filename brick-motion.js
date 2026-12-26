// Visual-only clocks. They do not own locomotion, camera or timer state.
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
export const TOY_TAU=2*Math.PI;
export const poseAlpha=(dt,rate=12)=>1-Math.exp(-Math.max(0,Number.isFinite(dt)?dt:0)*rate);
export const unitSmooth=value=>{const x=clamp(value,0,1);return x*x*(3-2*x);};
export const visualTime=value=>Number.isFinite(value)?clamp(value,0,.1):0;

export function createToyStride(start=0){
  let cycle=start%1,drive=0;
  return {
    get cycle(){return cycle;},
    get drive(){return drive;},
    reset(){cycle=start%1;drive=0;},
    step(dt,requested,base,delta,on=13,off=16){
      dt=visualTime(dt);
      const target=Number.isFinite(requested)?clamp(requested,0,1):0;
      const rate=target>drive?on:off,blend=poseAlpha(dt,rate);
      const area=target*dt+(drive-target)*blend/rate;
      drive+=(target-drive)*blend;
      cycle=(cycle+base*(target>0?dt:area)+delta*area)%1;
      if(drive<.0002&&!target)drive=0;
      return this;
    },
  };
}

/** A weight-bearing return stroke and a short lifted swing, on rigid articulated parts. */
export function sampleToyStep(out,cycle,stance=.58){
  const u=cycle-Math.floor(cycle),swing=u>=stance;
  if(swing){
    const t=(u-stance)/(1-stance),arc=Math.sin(t*Math.PI);
    out.reach=-1+2*unitSmooth(t);
    out.lift=Math.pow(Math.max(0,arc),1.25);
    out.roll=.36*arc*Math.cos(t*Math.PI)+.43*(1-unitSmooth(t));
  }else{
    const t=u/stance;
    // Keep the planted leg moving steadily under the visual body; round contact and release.
    out.reach=1-2*(.76*t+.24*unitSmooth(t));
    out.lift=0;
    out.roll=.43*unitSmooth((t-.58)/.42)-.15*Math.sin(t*Math.PI);
  }
  return out;
}

export const latentPulse=(t,center,radius)=>unitSmooth(1-Math.abs(t-center)/radius);
