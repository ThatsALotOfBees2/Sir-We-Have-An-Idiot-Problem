// Run economy & pacing. One place to tune the whole game.

export const BALANCE = {
  // ---- run start
  startCredits: 250,
  startXp: 0,
  reinforcements: 3,           // lives; +stats.extraLives
  respawnTime: 8,              // seconds dead before redeploying at the active chokepoint

  // ---- pacing
  pregameTime: 20,             // seconds before round 1 (player can set up)
  betweenRoundsTime: 6,        // short breather after a normal round
  intermissionEvery: 5,        // after every N rounds -> intermission
  intermissionTime: 45,        // seconds (player may ready-up early)
  bossEvery: 10,               // boss joins rounds 10, 20, 30...
  spawnInterval: [1.4, 0.35],  // seconds between spawns, round 1 -> late rounds
  maxAliveBase: 18,            // concurrent robots cap, grows per round
  maxAlivePerRound: 1.2,
  maxAliveCap: 60,

  // ---- wave budget: threat points per round
  waveBudget(round, difficulty) {
    const d = 0.85 + difficulty * 0.15;
    return Math.round((8 + round * 4.2 + Math.pow(round, 1.55) * 0.9) * d);
  },
  // multiplier applied to enemy HP so late rounds stay dangerous
  enemyHpScale(round, difficulty) {
    return (1 + Math.max(0, round - 5) * 0.045) * (0.9 + difficulty * 0.1);
  },
  enemyDamageScale(round, difficulty) {
    return (1 + Math.max(0, round - 5) * 0.025) * (0.92 + difficulty * 0.08);
  },

  // ---- gates
  gateHp: [2600, 2800, 3200, 3400, 5000],   // per chokepoint index; index 4 is the core
  rebuildCost: [250, 300, 350, 400, 0],     // credits during intermission (core can't be rebuilt)
  repairCostPer10: 40,                       // credits per 10% repaired (intermission panel)
  roundEndGateRepair: 0.05,                  // free % repair to all standing gates per cleared round

  // ---- intermission shop (credits)
  ammoRefillCost: 60,
  grenadeCost: 40,
  reinforcementCost: 600,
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
