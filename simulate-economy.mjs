import {
  MAX_COINS, PRODUCTION_PERIOD_MS, EXO_RESEARCH_FIRST_SPECIES_BONUS,
  exoResearchRequirement, exoResearchValue, telescopeUpgradeCost, telescopeUpgradeOffer, shootingUpgradeCost, shootingUpgradeOffer,
  zoneRequirements, telescopeDice, telescopeDieFace, PET_INCOME_RATES, MAX_TELESCOPE_LEVEL, MAX_SHOOTING_LEVEL, shootingHitGain,
} from './ranch-economy.js';
import { createHash } from 'node:crypto';
import { PET_MODIFIERS, rollPetModifiers, petRevealDuration } from './pet-modifiers.js';
import { MAX_OWNED_RABBITS, PEN_CAPACITY, petIncomePerPeriod, petSalePrice } from './ranch-state.js';
import { ALL_PROGRESSION_ORDER, SOLAR_ZONES } from './solar-system.js';
import { WILD_SLOT_SPECIES, rollWildlifeRarity } from './wildlife-rarity.js';
import { WILDLIFE_PERIOD_MS } from './wildlife-clock.js';
import { PLAYER_MOVE_SPEED } from './motion-config.js';
import { PLANET_FLIGHT_NORMAL_MS } from './planet-flight.js';
import { SHOT_INTERVAL_MS } from './shooting-clock.js';

// Normal catch loop: a catch closes the telescope and the next entry supplies a
// new ordinal for the consumed slot, even without the global four-minute refresh.
const walkSeconds = 2 * (12.6 + 3.55) / PLAYER_MOVE_SPEED;
const initialSeconds = 12;
const catchSeconds = 4;
const aimAndMenusSeconds = 9;
const purchaseInteractionSeconds = 1.2; // Modest explicit input time per purchased rank for both tracks.
const travelSecondsPerLeg = 1.6 + PLANET_FLIGHT_NORMAL_MS / 1000 + 2;
const runs = Number(process.env.MOONSHOT_SIM_RUNS ?? 300);
const maxBalance = Number(process.env.MOONSHOT_SIM_WALLET_CAP ?? MAX_COINS);
if (!Number.isInteger(runs) || runs < 10 || runs > 10000) throw new RangeError('Set MOONSHOT_SIM_RUNS to 10–10000');
if (![999_999_999, MAX_COINS].includes(maxBalance)) throw new RangeError('Unsupported simulated wallet cap');

const frontier = ALL_PROGRESSION_ORDER;
const goals = frontier.map((id, index) => {
  const { telescopeLevel, distance } = zoneRequirements(id);
  return Object.freeze({ id, source: frontier[index - 1] ?? null, label: SOLAR_ZONES[id].label, telescopeLevel, distance,
    research: exoResearchRequirement(id), species: SOLAR_ZONES[id].species });
});
const finalGoal = Object.freeze({ ...goals.at(-1), telescopeLevel: MAX_TELESCOPE_LEVEL, research: 0 });
function totalScopePrice(fromRank, toRank) {
  let price = 0;
  for (let rank = fromRank; rank < toRank; ++rank) price += telescopeUpgradeCost(rank);
  return price;
}
const endPrice = totalScopePrice(goals.at(-1).telescopeLevel, MAX_TELESCOPE_LEVEL);
function totalShootingPrice(fromRank, toRank) {
  let price = 0;
  for (let rank = fromRank; rank < toRank; ++rank) price += shootingUpgradeCost(rank);
  return price;
}
const profiles = {
  fast: { pace: .75, selective: false },
  neutral: { pace: 1, selective: false },
  slow: { pace: 1.5, selective: false },
  selective: { pace: 1, selective: true },
};
const strategy = process.env.MOONSHOT_SIM_STRATEGY;
if (strategy && !Object.hasOwn(profiles, strategy)) throw new RangeError('Use neutral, fast, slow, or selective');
const policies = strategy ? [[strategy, profiles[strategy]]] : process.env.MOONSHOT_SIM_NEUTRAL
  ? [['neutral', { pace: Number(process.env.MOONSHOT_SIM_PACE ?? 1), selective: false }]]
  : Object.entries(profiles);
for (const [, { pace }] of policies) if (!Number.isFinite(pace) || pace <= 0) throw new RangeError('Pace must be positive');

const modifierCount = Object.keys(PET_MODIFIERS).length;
const seeds = Array.from({ length: runs }, (_, profile) => {
  const bytes = createHash('shake256', { outputLength: 4 * modifierCount })
    .update('moonshot/economy/v1/' + profile).digest();
  return Array.from({ length: modifierCount }, (_, index) => bytes.readUInt32LE(4 * index));
});
const indexToDice = Array.from({ length: MAX_TELESCOPE_LEVEL + 1 }, (_, level) => telescopeDice(level));

function run(startGeneration, pace, selective) {
  const pen = [], reserveSales = [];
  let income = 0, balance = 0, remainder = 0;
  let time = initialSeconds, current = 0, shootingLevel = 1, telescopeLevel = 1, distance = 0;
  let generation = startGeneration, ordinals = [], nextSlot = 0;
  let research = 0, speciesMask = 0, stageCatches = 0, totalCatches = 0;
  let blockedSales = 0, totalTrainingSeconds = 0, lastTrainingSeconds = 0;
  let capped = false, cumulativeCappedStages = 0, cappedActiveSeconds = 0;
  const phaseSeconds = (startGeneration * 137) % (WILDLIFE_PERIOD_MS / 1000);
  const seed = seeds[startGeneration];
  const outcomes = [];
  let distanceReady = null, researchReady = null, scopeReady = null;
  let arrival = null, rangeReady = null;

  function credit(seconds) {
    // All modelled activity is in the foreground. Match live integer/cap semantics.
    if (!income) return;
    if (balance >= maxBalance) {
      capped = true;
      cappedActiveSeconds += seconds;
      remainder = 0;
      return;
    }
    const activeMs = Math.round(seconds * 1000);
    const accumulated = remainder + activeMs * income;
    const earned = Math.floor(accumulated / PRODUCTION_PERIOD_MS);
    const missing = maxBalance - balance;
    if (earned >= missing) {
      capped = true;
      cappedActiveSeconds += Math.max(0, seconds - (missing * PRODUCTION_PERIOD_MS - remainder) / income / 1000);
      balance = maxBalance;
      remainder = 0;
    } else {
      balance += earned;
      remainder = accumulated % PRODUCTION_PERIOD_MS;
    }
  }
  function sale(amount) {
    if (amount > maxBalance - balance) {
      blockedSales++;
      reserveSales.push(amount); // A rejected sale does not delete the pet.
      return;
    }
    balance += amount;
    if (balance === maxBalance) capped = true;
  }
  function sellSomeReserve() {
    // When a purchase frees wallet space, retry sales that would not fit.
    // These are assumptions about player choices, not automatic game actions.
    for (let i = reserveSales.length - 1; i >= 0; --i) {
      const amount = reserveSales[i];
      if (amount <= maxBalance - balance) {
        balance += amount;
        reserveSales.splice(i, 1);
      }
    }
    if (balance === maxBalance) capped = true;
  }

  while (current < frontier.length) {
    const terminal = current === frontier.length - 1;
    const zone = frontier[current], goal = terminal ? finalGoal : goals[current + 1], slots = WILD_SLOT_SPECIES[zone];
    const buyReadyTelescope = () => {
      while (telescopeLevel < goal.telescopeLevel) {
        const offer = telescopeUpgradeOffer(telescopeLevel, current + 1);
        if (offer.status !== 'ready') throw new Error('Locked simulated telescope rank ' + telescopeLevel + ' at ' + zone);
        if (balance < offer.cost) break;
        balance -= offer.cost;
        telescopeLevel = offer.nextLevel;
        if (reserveSales.length) sellSomeReserve();
        const interactionSeconds = purchaseInteractionSeconds * pace;
        credit(interactionSeconds);
        time += interactionSeconds;
      }
      if (telescopeLevel === goal.telescopeLevel && scopeReady === null) scopeReady = time;
    };
    const buyReadyShooting = () => {
      // An optional purchase accelerates range training; the gate never checks this rank.
      while (shootingLevel < MAX_SHOOTING_LEVEL) {
        const offer = shootingUpgradeOffer(shootingLevel, current + 1);
        if (offer.status !== 'ready' || balance < offer.cost) break;
        balance -= offer.cost;
        shootingLevel = offer.nextLevel;
        if (reserveSales.length) sellSomeReserve();
        const interactionSeconds = purchaseInteractionSeconds * pace;
        credit(interactionSeconds);
        time += interactionSeconds;
      }
      if (terminal && shootingLevel === MAX_SHOOTING_LEVEL && rangeReady === null) rangeReady = time;
    };
    if (terminal && arrival === null) {
      arrival = { balanceAtSenat: balance, rangeAtSenat: shootingLevel, scopeAtSenat: telescopeLevel };
      // Model telescope clicks first, then shooting-range clicks from the same wallet.
      buyReadyTelescope();
      buyReadyShooting();
      if (scopeReady !== null && rangeReady !== null) {
        outcomes.push({ time, scopeReady, rangeReady, stageCatches, totalCatches, walletAtUnlock: balance, ...arrival });
        break;
      }
    }
    const duration = Math.round(pace * (walkSeconds + catchSeconds + aimAndMenusSeconds + (current > 0 ? travelSecondsPerLeg : 0)));
    credit(duration);
    time += duration;
    const activeGeneration = startGeneration + Math.floor((phaseSeconds + time) / (WILDLIFE_PERIOD_MS / 1000));
    if (activeGeneration !== generation || ordinals.length !== slots.length) {
      generation = activeGeneration;
      ordinals = Array(slots.length).fill(0);
    }
    const rarities = ordinals.map((ordinal, slot) => rollWildlifeRarity(generation, zone, slot, ordinal));
    const bitFor = slot => 1 << goals[current].species.indexOf(slots[slot]);
    const varietyBonus = slot => goal.research && !(speciesMask & bitFor(slot)) ? EXO_RESEARCH_FIRST_SPECIES_BONUS : 0;
    // The selective player values the guaranteed first-of-species bonus as well as visible rarity.
    const desired = slot => goal.research
      ? 100 * (exoResearchValue(rarities[slot]) + varietyBonus(slot)) + PET_INCOME_RATES[rarities[slot]]
      : PET_INCOME_RATES[rarities[slot]];
    const slot = selective ? rarities.reduce((best, _, index) => desired(index) > desired(best) ? index : best, 0) : nextSlot % slots.length;
    const rarity = rarities[slot], species = slots[slot], dice = indexToDice[telescopeLevel];
    const product = dice.reduce((result, type, i) => {
      const draw = (Math.imul(seed[i] ^ nextSlot, 0x9e3779b1) >>> 0) / 0x100000000;
      return result * telescopeDieFace(type, draw);
    }, 1);
    const modifiers = rollPetModifiers(generation, zone, slot, ordinals[slot], seed, product);
    ordinals[slot]++;
    const diceSeconds = 1.1 + (dice.length - 1) * .065 +
      Math.min(1.55, .85 + Math.min(5, Math.floor(Math.log(Math.max(1, product)) / Math.log(3))) * .132);
    const revealSeconds = petRevealDuration({ rarity, modifiers, species, rollProduct: product }) + .44 + diceSeconds;
    credit(revealSeconds);
    time += revealSeconds;
    nextSlot++;
    stageCatches++;
    totalCatches++;
    if (goal.research) {
      research = Math.min(goal.research, research + exoResearchValue(rarity) + varietyBonus(slot));
      speciesMask |= bitFor(slot);
    }
    if (research >= goal.research && researchReady === null) researchReady = time;
    const pet = { rarity, species, modifiers };
    const newIncome = petIncomePerPeriod(pet), newSale = petSalePrice(pet);
    if (pen.length < PEN_CAPACITY) {
      pen.push({ income: newIncome, sale: newSale });
      income += newIncome;
    } else {
      const weakest = pen.reduce((best, other, index) => other.income < pen[best].income ? index : best, 0);
      if (newIncome > pen[weakest].income) {
        const old = pen[weakest];
        income += newIncome - old.income;
        pen[weakest] = { income: newIncome, sale: newSale };
        sale(old.sale);
      } else sale(newSale);
    }
    // Reserve capacity is separate from coins. Surface impossible policies instead of
    // silently simulating more catches than a live player can hold.
    if (pen.length + reserveSales.length >= MAX_OWNED_RABBITS) {
      throw new Error('Reserve capacity reached at ' + zone + ', wildlife profile ' + startGeneration);
    }
    if (!terminal) buyReadyShooting();
    buyReadyTelescope();
    if (terminal) buyReadyShooting();
    if (distance < goal.distance) {
      const hitGain = shootingHitGain(shootingLevel);
      const shots = Math.ceil((goal.distance - distance) / hitGain);
      const fireSeconds = shots * SHOT_INTERVAL_MS / 1000;
      const visitSeconds = fireSeconds + 7 * pace;
      credit(visitSeconds);
      time += visitSeconds;
      totalTrainingSeconds += fireSeconds;
      distance += shots * hitGain;
    }
    if (distance >= goal.distance && distanceReady === null) distanceReady = { time, balance, shootingLevel };
    buyReadyTelescope();
    if (distanceReady && researchReady !== null && scopeReady !== null && (!terminal || rangeReady !== null)) {
      if (capped) cumulativeCappedStages++;
      outcomes.push({ time, stageCatches, totalCatches, blockedSales, reserveCount: reserveSales.length, walletAtUnlock: balance,
        walletAtDistance: distanceReady.balance, rangeLevelAtDistance: distanceReady.shootingLevel,
        extraWaitFunds: Math.max(0, scopeReady - Math.max(distanceReady.time, researchReady)),
        stageAutoTraining: totalTrainingSeconds - lastTrainingSeconds, totalTrainingSeconds, capped, cumulativeCappedStages, cappedActiveSeconds,
        rangeRankAtUnlock: shootingLevel, ...(terminal ? { scopeReady, rangeReady, ...arrival } : {}) });
      distanceReady = researchReady = scopeReady = null;
      lastTrainingSeconds = totalTrainingSeconds;
      current++;
      ordinals = [];
      nextSlot = 0;
      research = 0;
      stageCatches = 0;
      speciesMask = 0;
      capped = false;
    }
  }
  return outcomes;
}

const quantile = (values, at = .5) => [...values].sort((a,b) => a-b)[Math.min(values.length - 1, Math.floor(values.length * at))];
const average = values => values.reduce((a,b) => a+b, 0) / values.length;
const fmt = seconds => Number((seconds / 60).toFixed(2));
const reports = [];
for (const [name, { pace, selective }] of policies) {
  const samples = Array.from({ length: runs }, (_, generation) => run(generation, pace, selective));
  const rows = goals.map((goal, i) => {
    if (!i) return { zone: goal.id, name: goal.label, p10: 0, median: 0, p90: 0, stageMedian: 0, research: 0, captures: 0 };
    const results = samples.map(sample => sample[i - 1]);
    const stage = samples.map(sample => sample[i - 1].time - (sample[i - 2]?.time ?? 0));
    const absolute = results.map(row => row.time);
    const med = key => quantile(results.map(row => row[key]));
    return {
      zone: goal.id, name: goal.label, source: goal.source, research: goal.research, scope: goal.telescopeLevel, distance: goal.distance,
      telescopePrice: totalScopePrice(goals[i - 1].telescopeLevel, goal.telescopeLevel),
      p10: fmt(quantile(absolute, .1)), median: fmt(quantile(absolute)), p90: fmt(quantile(absolute, .9)),
      stageMedian: fmt(quantile(stage)), captures: med('stageCatches'), totalCaptures: med('totalCatches'),
      training: fmt(med('stageAutoTraining')), totalTraining: fmt(med('totalTrainingSeconds')),
      walletAtDistance: med('walletAtDistance'), walletAtUnlock: med('walletAtUnlock'), averageWalletAtUnlock: Math.round(average(results.map(row => row.walletAtUnlock))),
      rangeLevelAtDistance: med('rangeLevelAtDistance'), rangeRankAtUnlock: med('rangeRankAtUnlock'), extraWaitFunds: fmt(med('extraWaitFunds')),
      cappedPct: Math.round(100 * results.filter(row => row.capped).length / runs),
      cumulativeCappedStages: med('cumulativeCappedStages'), cappedMinutes: fmt(med('cappedActiveSeconds')),
      blockedSales: med('blockedSales'), reserveCount: med('reserveCount'),
    };
  });
  const end = samples.map(sample => sample.at(-1));
  const scopeTimes = end.map(row => row.scopeReady), rangeTimes = end.map(row => row.rangeReady);
  const scopeAdditional = samples.map(sample => sample.at(-1).scopeReady - sample.at(-2).time);
  const rangeAdditional = samples.map(sample => sample.at(-1).rangeReady - sample.at(-2).time);
  const finalTelescope = {
    rank: MAX_TELESCOPE_LEVEL, landedRank: goals.at(-1).telescopeLevel, price: endPrice,
    p10: fmt(quantile(scopeTimes, .1)), median: fmt(quantile(scopeTimes)), p90: fmt(quantile(scopeTimes, .9)),
    afterSenatSeconds: Number(quantile(scopeAdditional).toFixed(2)),
    afterSenatP90Seconds: Number(quantile(scopeAdditional, .9).toFixed(2)),
    affordableAtSenatPct: Math.round(100 * end.filter(row => row.balanceAtSenat >= endPrice).length / runs),
    walletAtSenat: quantile(end.map(row => row.balanceAtSenat)),
    additionalCaptures: quantile(end.map(row => row.stageCatches)),
    totalCaptures: quantile(end.map(row => row.totalCatches)),
  };
  const shootingEndPrices = end.map(row => totalShootingPrice(row.rangeAtSenat, MAX_SHOOTING_LEVEL));
  const finalShooting = {
    rank: MAX_SHOOTING_LEVEL, landedRank: quantile(end.map(row => row.rangeAtSenat)), price: quantile(shootingEndPrices),
    p10: fmt(quantile(rangeTimes, .1)), median: fmt(quantile(rangeTimes)), p90: fmt(quantile(rangeTimes, .9)),
    afterSenatSeconds: Number(quantile(rangeAdditional).toFixed(2)),
    afterSenatP90Seconds: Number(quantile(rangeAdditional, .9).toFixed(2)),
    ownBuyInteractionSeconds: Number((purchaseInteractionSeconds * pace * (MAX_SHOOTING_LEVEL - quantile(end.map(row => row.rangeAtSenat)))).toFixed(2)),
    affordableTogetherAtSenatPct: Math.round(100 * end.filter((row, i) => row.balanceAtSenat >= endPrice + shootingEndPrices[i]).length / runs),
    walletAtSenat: quantile(end.map(row => row.balanceAtSenat)),
    additionalCaptures: quantile(end.map(row => row.stageCatches)),
    totalCaptures: quantile(end.map(row => row.totalCatches)),
  };
  const report = { strategy: name, pace, selective, profiles: runs, walletCap: maxBalance, rows, finalTelescope, finalShooting };
  if (process.env.MOONSHOT_SIM_FORMAT === 'json') reports.push(report);
  else {
    console.log('Strategy ' + name + ' (pace ' + pace + '); minutes, ' + runs + ' wildlife profiles');
    console.table(rows);
    console.log('Final telescope:', finalTelescope);
    console.log('Final shooting range:', finalShooting);
  }
}
if (reports.length) console.log(JSON.stringify(reports));

