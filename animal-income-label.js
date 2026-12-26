import { formatMoney, formatMoneyExact } from './money-format.js';

// This HUD label follows a projected mesh. Position, visibility and the rate
// itself are still owned by the caller; only the cash glyphs get the cash style.
export function createAnimalIncomeLabel(parent) {
  const money = parent.ownerDocument.createElement('span');
  const context = parent.ownerDocument.createElement('span');
  money.className = 'money-value animal-label-money';
  context.className = 'animal-label-income-context';
  parent.append(money, context);

  let previousRate;
  let previousWild;
  return {
    set(ratePerSecond, wild = false) {
      const prospective = wild === true;
      if (Object.is(previousRate, ratePerSecond) && previousWild === prospective) return false;
      const valid = typeof ratePerSecond === 'bigint'
        ? ratePerSecond >= 0n
        : Number.isFinite(ratePerSecond) && ratePerSecond >= 0;
      const suffix = prospective ? ' мон./с · в загоне' : ' мон./с';
      const nextMoney = valid ? '+' + formatMoney(ratePerSecond) : '';
      const nextContext = valid ? suffix : 'Доход недоступен';
      const exact = valid ? '+' + formatMoneyExact(ratePerSecond) + suffix : nextContext;

      // Abbreviated text can stay identical while the underlying rate changes.
      // Refresh the exact value without invalidating the caller's measured pill.
      const widthMayChange = money.textContent !== nextMoney || context.textContent !== nextContext;
      if (money.textContent !== nextMoney) money.textContent = nextMoney;
      if (context.textContent !== nextContext) context.textContent = nextContext;
      parent.title = exact;
      parent.setAttribute('aria-label', exact);
      previousRate = ratePerSecond;
      previousWild = prospective;
      return widthMayChange;
    },
  };
}
