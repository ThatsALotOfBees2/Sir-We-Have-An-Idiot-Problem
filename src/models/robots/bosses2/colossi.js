// Colossi bosses: heliostat (solar-lance tripod) and voltarch (Tesla colossus). See colossi_*.js.
import { HeliostatRig } from './colossi_heliostat.js';
import { VoltarchRig } from './colossi_voltarch.js';

export const BUILDERS = {
  heliostat: () => new HeliostatRig(),
  voltarch: () => new VoltarchRig(),
};
