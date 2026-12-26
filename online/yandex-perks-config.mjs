// Public console product identifiers only. No prices, secrets or payment data.
const SKU = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,95}$/;
export function yandexReviewProductIds(env, { check = false, namedPreview = '' } = {}) {
  const review = env.MOONSHOT_PERKS_REVIEW ?? '';
  const income = env.MOONSHOT_PERK_INCOME_SKU ?? '';
  const range = env.MOONSHOT_PERK_RANGE_SKU ?? '';
  if (!review && !income && !range) return null;
  if (review !== '1' || !(check || namedPreview.endsWith('-qa-build'))) {
    throw new Error('Configured payment review requires MOONSHOT_PERKS_REVIEW=1 and a named -qa-build preview or --check; never a release build');
  }
  if (!SKU.test(income) || !SKU.test(range) || income.toLowerCase() === range.toLowerCase()) {
    throw new Error('MOONSHOT_PERK_INCOME_SKU and MOONSHOT_PERK_RANGE_SKU must be two distinct, nonempty public product identifiers');
  }
  return Object.freeze({ income, range });
}
