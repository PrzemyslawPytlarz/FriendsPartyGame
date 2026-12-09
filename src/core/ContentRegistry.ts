import { MapMetadata } from '../arena/BaseArena';
import { ALL_MAPS } from '../arena/maps/allMaps';
import { ChaosCardDefinition } from '../chaosCards/BaseChaosCard';
import { ALL_CHAOS_CARDS } from '../chaosCards/allChaosCards';
import { ModeMetadata } from '../modes/BaseGameMode';
import { ALL_MODES } from '../modes/allModes';

export class ContentRegistry {
  public readonly modes: readonly ModeMetadata[] = ALL_MODES;
  public readonly maps: readonly MapMetadata[] = ALL_MAPS;
  public readonly cards: readonly ChaosCardDefinition[] = ALL_CHAOS_CARDS;

  private readonly modeMap: Map<string, ModeMetadata>;
  private readonly mapMap: Map<string, MapMetadata>;
  private readonly cardMap: Map<string, ChaosCardDefinition>;

  constructor() {
    this.modeMap = new Map(this.modes.map((m) => [m.id, m]));
    this.mapMap = new Map(this.maps.map((m) => [m.id, m]));
    this.cardMap = new Map(this.cards.map((c) => [c.id, c]));
  }

  public getMode(id: string): ModeMetadata | undefined {
    return this.modeMap.get(id);
  }

  public getMap(id: string): MapMetadata | undefined {
    return this.mapMap.get(id);
  }

  public getCard(id: string): ChaosCardDefinition | undefined {
    return this.cardMap.get(id);
  }

  public getAllModeIds(): string[] {
    return this.modes.map((m) => m.id);
  }

  public getAllMapIds(): string[] {
    return this.maps.map((m) => m.id);
  }

  public getAllCardIds(): string[] {
    return this.cards.map((c) => c.id);
  }
}

export const contentRegistry = new ContentRegistry();
