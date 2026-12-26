const RU_INTEGER = new Intl.NumberFormat('ru-RU');
const SUPERSCRIPTS = '⁰¹²³⁴⁵⁶⁷⁸⁹';
const BREAKS = Object.freeze([10n, 100n, 1_000n, 10_000n, 100_000n, 1_000_000n]);
export const EXO_MILESTONE_FX = Object.freeze([
  { tint: '#c0e0ec', scale: 1.02, travel: 12, sparks: 0 },
  { tint: '#8fefd1', scale: 1.035, travel: 18, sparks: 2 },
  { tint: '#81dfff', scale: 1.045, travel: 26, sparks: 3 },
  { tint: '#d3acfa', scale: 1.055, travel: 33, sparks: 4 },
  { tint: '#ffcb8e', scale: 1.065, travel: 40, sparks: 6 },
  { tint: '#ffaed0', scale: 1.075, travel: 49, sparks: 8 },
  { tint: '#d8fcff', scale: 1.085, travel: 54, sparks: 10 },
].map(Object.freeze));

export function catchDisplayScore(exactOdds, pet) {
  if (typeof exactOdds !== 'bigint' || exactOdds < 1n) return 0n;
  return exactOdds * (pet?.rarity === 'common' && !pet?.modifiers?.length ? 1n : 5n);
}
export function catchMilestone(score) {
  if (typeof score !== 'bigint') return 0;
  let stage = 0;
  while (stage < BREAKS.length && score >= BREAKS[stage]) stage++;
  return stage;
}
export function describeCatchNumber(value) {
  if (typeof value !== 'bigint' || value < 1n) return { text: '—', exact: '', short: false };
  const exact = RU_INTEGER.format(value);
  if (value < 1_000_000_000n) return { text: exact, exact, short: false };
  const digits = String(value);
  let exponent = digits.length - 1;
  let prefix = Number(digits.slice(0, 3)) + Number(digits[3] >= '5');
  if (prefix === 1000) { prefix = 100; exponent++; }
  const significant = (prefix / 100).toFixed(2).replace('.', ',');
  return { text: significant + ' × 10' + String(exponent).replace(/\d/g, c => SUPERSCRIPTS[c]), exact, short: true };
}

// The first six decades are deliberately stretched so huge scores still show every beat.
export function makeCatchCount(score) {
  const end = typeof score === 'bigint' && score > 0n ? score : 0n;
  if (!end) return () => 0n;
  const text = String(end);
  const fraction = text.slice(0, 8);
  const order = text.length - fraction.length + Math.log10(Number(fraction));
  const beats = catchMilestone(end);
  return progress => {
    const p = Number.isFinite(progress) ? Math.min(1, Math.max(0, progress)) : 0;
    if (p === 1) return end;
    const pass = beats ? (p < .78 ? beats * p / .78 : beats + (order - beats) * (p - .78) / .22) : order * p;
    const exponent = Math.floor(pass + 1e-10);
    const value = exponent < 7 ? BigInt(Math.floor(10 ** (pass + 1e-10))) :
      BigInt(Math.floor(10 ** (pass - exponent + 6 + 1e-10))) * 10n ** BigInt(exponent - 6);
    return value > end ? end : value;
  };
}

export function paintFeedback(element, kind, quiet) {
  if (quiet || !element || typeof element.animate !== 'function') return;
  const keyframes = kind === 'purchase' ? [{ opacity: .70 }, { opacity: 1 }] :
    [{ opacity: .76, transform: 'translateY(1px)' }, { opacity: 1, transform: 'translateY(0)' }];
  if (typeof element.getAnimations === 'function') {
    for (const animation of element.getAnimations()) if (animation.id === 'moonshot-commit') animation.cancel();
  }
  const animation = element.animate(keyframes, { duration: kind === 'purchase' ? 250 : 220, easing: 'ease-out' });
  animation.id = 'moonshot-commit';
}
