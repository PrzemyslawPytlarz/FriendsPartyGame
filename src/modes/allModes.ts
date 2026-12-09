import { ModeMetadata } from './BaseGameMode';
import { BossRaidMode, DodgeballMode, KingOfTheRingMode, OneShotMode } from './combatModes';
import { HotPotatoMode, SumoKnockoutMode, VampireArenaMode, ZombieTagMode } from './knockoutModes';
import {
  ColorDropMode,
  CrownHoarderMode,
  CrumbleChaosMode,
  GoldRushMode,
  HillKingMode,
  PaintWarMode,
} from './scoringGridModes';
import {
  FallingBlocksMode,
  FloorIsLavaMode,
  LaserCommanderMode,
  LaserDiscoMode,
  MeteorShowerMode,
  RedLightGreenLightMode,
} from './survivalModes';

export const ALL_MODES: readonly ModeMetadata[] = [
  new SumoKnockoutMode().meta,
  new HotPotatoMode().meta,
  new CrownHoarderMode().meta,
  new OneShotMode().meta,
  new DodgeballMode().meta,
  new ZombieTagMode().meta,
  new VampireArenaMode().meta,
  new KingOfTheRingMode().meta,
  new BossRaidMode().meta,
  new LaserCommanderMode().meta,
  new LaserDiscoMode().meta,
  new MeteorShowerMode().meta,
  new FloorIsLavaMode().meta,
  new RedLightGreenLightMode().meta,
  new CrumbleChaosMode().meta,
  new FallingBlocksMode().meta,
  new GoldRushMode().meta,
  new HillKingMode().meta,
  new PaintWarMode().meta,
  new ColorDropMode().meta,
];
