// Expansion robot models: carriers family (flyers, carriers, spiders, deployers).
// Each builder returns a RobotRig (ARCHITECTURE.md "models/robots.js"). Helpers: carriers_kit.js;
// models: carriers_flyers.js (kamikaze, gnat, zeppelin), carriers_legged.js (carrier, spider, widow),
// carriers_deploy.js (minelayer, outpost, nest).
import { KamikazeRig, GnatRig, ZeppelinRig } from './carriers_flyers.js';
import { SpiderRig, WidowRig, CarrierRig } from './carriers_legged.js';
import { MinelayerRig, OutpostRig, NestRig } from './carriers_deploy.js';

export const BUILDERS = {
  kamikaze: () => new KamikazeRig(),
  gnat: () => new GnatRig(),
  zeppelin: () => new ZeppelinRig(),
  spider: () => new SpiderRig(),
  widow: () => new WidowRig(),
  carrier: () => new CarrierRig(),
  minelayer: () => new MinelayerRig(),
  outpost: () => new OutpostRig(),
  nest: () => new NestRig(),
};
