// Display only: these functions never round, clamp, or change a stored amount.
const GROUP = '\u202f';
const MINUS = '\u2212';
const INVALID = '\u2014';

// Each unit is selected from the original magnitude, never from a rounded mantissa.
const UNITS = [
  [12, 13, GROUP + '\u0442\u0440\u043b\u043d'],
  [9, 10, GROUP + '\u043c\u043b\u0440\u0434'],
  [6, 7, '\u041c'],
  [3, 5, '\u041a'],
];

function decimalParts(value) {
  const type = typeof value;
  if (type !== 'bigint' && (type !== 'number' || !Number.isFinite(value))) return null;

  const negative = value < 0;
  // Number.toString gives the shortest decimal for the represented Number.
  // Expanding its exponent as digits avoids arithmetic touch-ups at a unit boundary.
  const [mantissa, exponent = '0'] = (negative ? -value : value).toString().split('e');
  const [whole, fraction = ''] = mantissa.split('.');
  const digits = whole + fraction;
  const point = whole.length + Number(exponent);

  if (point <= 0) return { negative, whole: '0', fraction: '0'.repeat(-point) + digits };
  if (point >= digits.length) {
    return { negative, whole: digits + '0'.repeat(point - digits.length), fraction: '' };
  }
  return { negative, whole: digits.slice(0, point), fraction: digits.slice(point) };
}

function group(whole) {
  if (whole.length <= 3) return whole;
  const head = whole.length % 3 || 3;
  const groups = [whole.slice(0, head)];
  for (let i = head; i < whole.length; i += 3) groups.push(whole.slice(i, i + 3));
  return groups.join(GROUP);
}

function decimal({ negative, whole, fraction }) {
  return (negative ? MINUS : '') + group(whole) + (fraction ? ',' + fraction : '');
}

/** Exact displayed digits for a title or accessible name. No currency suffix. */
export function formatMoneyExact(value) {
  const parts = decimalParts(value);
  return parts ? decimal(parts) : INVALID;
}

/** Compact cash above 10 000, truncating to one decimal digit; exact smaller amounts. */
export function formatMoney(value) {
  const parts = decimalParts(value);
  if (!parts) return INVALID;

  const { whole, negative } = parts;
  for (const [shift, minDigits, suffix] of UNITS) {
    if (whole.length < minDigits) continue;
    const point = whole.length - shift;
    const tenth = whole[point];
    return (negative ? MINUS : '') + group(whole.slice(0, point))
      + (tenth === '0' ? '' : ',' + tenth) + suffix;
  }
  return decimal(parts);
}
