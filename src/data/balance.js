// Run economy & pacing. One place to tune the whole game.

export const BALANCE = {
  // ---- run start
  startCredits: 200,
  startXp: 0,
  reinforcements: 2,           // lives; +stats.extraLives
  respawnTime: 12,             // seconds dead before redeploying at the active chokepoint

  // ---- pacing
  pregameTime: 15,             // seconds before round 1 (player can set up)
  betweenRoundsTime: 6,        // short breather after a normal round
  intermissionEvery: 5,        // after every N rounds -> intermission
  intermissionTime: 45,        // seconds (player may ready-up early)
  bossEvery: 10,               // boss joins rounds 10, 20, 30...
  spawnInterval: [0.45, 0.1],  // seconds between spawns, round 1 -> late rounds (fast: waves are big)
  maxAliveBase: 55,            // concurrent robots cap, grows per round
  maxAlivePerRound: 5,
  maxAliveCap: 100,            // concurrent robots (perf: ~1 ms CPU per 8 robots + their draw calls)
  waveSizeMult: 3.5,           // every wave spawns 3.5x the robots of the base budget curve (hard mode pass)
  enemiesPerExtraPlayer: 0.3,  // co-op: each player past the first adds +30% robots (2p 1.3x, 3p 1.6x, 4p 1.9x)
  waveCountGrowth: 1.05,       // extra +5% robots per wave, compounding (on top of the budget curve)
  waveDamageGrowth: 1.03,      // extra +3% robot damage per wave, compounding (on top of enemyDamageScale's base)
  killCreditMult: 0.6,         // hard pass: kills pay 60% Credits (waves are bigger, upgrades cost 10x)
  killXpMult: 0.8,
  typeUnlockScale: 0.7,        // hard pass: robot types appear at 70% of their listed minRound
  minRoundFor(def) { return Math.max(1, Math.ceil(def.minRound * this.typeUnlockScale)); },
  playerMult(players) { return 1 + this.enemiesPerExtraPlayer * (Math.max(1, players || 1) - 1); },

  // ---- wave budget: threat points per round. Every round is harder than the
  // last: more robots (budget grows faster than linear) and each robot is
  // tougher and hits harder (compounding per round).
  waveBudget(round, difficulty) {
    const d = 0.85 + difficulty * 0.15;
    const growth = Math.pow(this.waveCountGrowth, Math.max(0, round - 1));
    return Math.round((8 + round * 5 + Math.pow(round, 1.7) * 1.1) * d * this.waveSizeMult * growth);
  },
  // HP multiplier: +6% compounding per round (r10 ~1.7x, r20 ~3.0x, r30 ~5.4x)
  // hard pass: x1.5 base and +8%/round (r10 ~3.0x, r20 ~6.5x, r30 ~14x)
  enemyHpScale(round, difficulty) {
    return 1.5 * Math.pow(1.08, Math.max(0, round - 1)) * (0.9 + difficulty * 0.1);
  },
  // Damage multiplier: +3.5% base and an extra +3% (waveDamageGrowth), compounding per round
  // (r10 ~1.8x, r20 ~3.3x, r30 ~6.3x)
  // hard pass: x1.4 base and +5% base growth (r10 ~2.8x, r20 ~6.0x, r30 ~13x)
  enemyDamageScale(round, difficulty) {
    return 1.4 * Math.pow(1.05 * this.waveDamageGrowth, Math.max(0, round - 1)) * (0.92 + difficulty * 0.08);
  },

  // ---- gates
  gateHp: [2600, 2800, 3200, 3400, 5000],   // per chokepoint index; index 4 is the core
  repairCostPer10: 70,                       // credits per 10% repaired (intermission panel)
  roundEndGateRepair: 0.02,                  // free % repair to all standing gates per cleared round

  // ---- intermission shop (credits)
  ammoRefillCost: 90,
  grenadeCost: 40,
  reinforcementCost: 1200,
  rerollCostXp: 25,                          // XP-shop reroll

  // ---- XP shop
  shopOffers: 4,
  shopPriceGrowth: 0.12,

  // ---- silver (meta currency) at run end
  silver({ roundsCleared, kills, won, bossesKilled, silverMult }) {
    const base = roundsCleared * 14 + kills * 0.6 + bossesKilled * 120 + (won ? 400 : 0);
    return Math.max(10, Math.round(base * silverMult));
  },
};
