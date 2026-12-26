// Lunar optical habitat layout: keep the original close foreground and inner basin.
const sector=(angles,depth)=>Object.freeze({
  angles:Object.freeze(angles.map(range=>Object.freeze(range))),
  depth:Object.freeze(depth),
});
export const LUNAR_HABITAT_SECTORS=Object.freeze([
  sector([[-.30,-.13],[.13,.30]],[10.0,15.5]),
  sector([[-.78,-.46]],[53,74]),
  sector([[.46,.78]],[53,74]),
  sector([[-.60,-.20],[.20,.60]],[4.0,5.3]),
]);

// Distant shelves and nearer flanks both use true routes; the rim budget
// includes the original wandering steps outside a reserved home.
export const LUNAR_FAR_RESERVE_DEPTHS=Object.freeze([[67.5,74],[55,64.5]].map(depth=>Object.freeze(depth)));
export const LUNAR_HABITAT_MAX_RADIUS=75.4;
export const lunarHabitatSize=radius=>Math.max(.88,Math.min(3.42,.79+.036*radius));
