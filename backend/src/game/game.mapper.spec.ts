import {
  buildCatalog,
  mapMoveRow,
  mapSpeciesRow,
  MoveRow,
  PokemonRow,
  prettyName,
} from './game.mapper';

const moveRow = (o: Partial<MoveRow> = {}): MoveRow => ({
  id: 85,
  name: 'thunderbolt',
  accurancy: 100,
  pp: 15,
  priority: 0,
  power: 90,
  drain: 0,
  healing: 0,
  ailmentChance: 10,
  minHits: null,
  maxHits: null,
  minTurns: null,
  maxTurns: null,
  damageClass: [{ name: 'special' }],
  ailments: [{ name: 'paralysis' }],
  type: [{ name: 'electric' }],
  ...o,
});

const pokemonRow = (o: Partial<PokemonRow> = {}): PokemonRow => ({
  id: 25,
  name: 'pikachu',
  is_default: true,
  hp: 35,
  atk: 55,
  def: 40,
  spAtk: 50,
  spDef: 50,
  speed: 90,
  type: [{ name: 'electric' }],
  sprite: { front_default: 'front.png', back_default: 'back.png' },
  moves: [{ id: 85 }],
  ...o,
});

describe('prettyName', () => {
  it('met une majuscule à chaque mot', () => {
    expect(prettyName('thunder-wave')).toBe('Thunder Wave');
    expect(prettyName('pikachu')).toBe('Pikachu');
  });
});

describe('mapMoveRow : attaques offensives', () => {
  it('convertit une attaque spéciale avec statut possible', () => {
    expect(mapMoveRow(moveRow())).toEqual({
      id: 'thunderbolt',
      name: 'Thunderbolt',
      type: 'electric',
      category: 'special',
      power: 90,
      accuracy: 100,
      priority: 0,
      pp: 15,
      inflictsStatus: { status: 'par', chance: 10 },
    });
  });

  it("ne met pas de statut quand la chance est 0 ou que l'ailment est inconnu", () => {
    expect(mapMoveRow(moveRow({ ailmentChance: 0 }))?.inflictsStatus).toBeUndefined();
    expect(mapMoveRow(moveRow({ ailments: [] }))?.inflictsStatus).toBeUndefined();
    expect(mapMoveRow(moveRow({ ailments: [{ name: 'confusion' }] }))?.inflictsStatus).toBeUndefined();
  });

  it('convertit les 5 statuts gérés', () => {
    const pairs: [string, string][] = [
      ['paralysis', 'par'], ['burn', 'brn'], ['poison', 'psn'], ['sleep', 'slp'], ['freeze', 'frz'],
    ];
    for (const [ailment, status] of pairs) {
      expect(mapMoveRow(moveRow({ ailments: [{ name: ailment }] }))?.inflictsStatus?.status).toBe(status);
    }
  });

  it('accuracy null = ne rate jamais, priority null = 0', () => {
    const move = mapMoveRow(moveRow({ accurancy: null, priority: null }));
    expect(move?.accuracy).toBeNull();
    expect(move?.priority).toBe(0);
  });

  it('garde la priorité', () => {
    expect(mapMoveRow(moveRow({ priority: 1 }))?.priority).toBe(1);
  });

  it('rejette ce que le moteur ne gère pas', () => {
    expect(mapMoveRow(moveRow({ power: null }))).toBeNull();           // dégâts fixes, OHKO...
    expect(mapMoveRow(moveRow({ power: 0 }))).toBeNull();
    expect(mapMoveRow(moveRow({ drain: 50 }))).toBeNull();             // drain
    expect(mapMoveRow(moveRow({ drain: -25 }))).toBeNull();            // recul
    expect(mapMoveRow(moveRow({ minHits: 2, maxHits: 5 }))).toBeNull(); // multi-coups
    expect(mapMoveRow(moveRow({ minTurns: 2, maxTurns: 5 }))).toBeNull();
    expect(mapMoveRow(moveRow({ name: 'hyper-beam' }))).toBeNull();     // liste d'exclusion
    expect(mapMoveRow(moveRow({ pp: null }))).toBeNull();
    expect(mapMoveRow(moveRow({ type: [{ name: 'stellar' }] }))).toBeNull();
    expect(mapMoveRow(moveRow({ type: [] }))).toBeNull();
    expect(mapMoveRow(moveRow({ damageClass: [] }))).toBeNull();
  });
});

describe('mapMoveRow : attaques de statut', () => {
  const status = (o: Partial<MoveRow>) =>
    mapMoveRow(
      moveRow({ name: 'x', power: null, damageClass: [{ name: 'status' }], ailments: [], ailmentChance: 0, ...o }),
    );

  it('convertit un soin', () => {
    const move = status({ name: 'recover', healing: 50, type: [{ name: 'normal' }], accurancy: null, pp: 5 });
    expect(move).toMatchObject({
      id: 'recover',
      category: 'status',
      power: null,
      accuracy: null,
      effects: [{ type: 'heal', fraction: 0.5 }],
    });
    expect(move?.inflictsStatus).toBeUndefined();
  });

  it('convertit un statut pur avec une chance de 100 % (ailment_chance vaut 0 dans PokéAPI)', () => {
    const move = status({ name: 'thunder-wave', ailments: [{ name: 'paralysis' }], accurancy: 90 });
    expect(move?.inflictsStatus).toEqual({ status: 'par', chance: 100 });
    expect(move?.effects).toBeUndefined();
  });

  it('rejette les attaques de statut sans soin ni statut géré (boosts, pièges, confusion...)', () => {
    expect(status({ name: 'swords-dance' })).toBeNull();
    expect(status({ name: 'supersonic', ailments: [{ name: 'confusion' }] })).toBeNull();
  });

  it('rejette les soins spéciaux de la liste noire', () => {
    expect(status({ name: 'rest', healing: 100 })).toBeNull();
  });
});

describe('mapSpeciesRow', () => {
  it('convertit les stats, les types et les sprites', () => {
    expect(mapSpeciesRow(pokemonRow())).toEqual({
      id: 25,
      name: 'Pikachu',
      types: ['electric'],
      baseStats: { hp: 35, atk: 55, def: 40, spa: 50, spd: 50, spe: 90 },
      sprites: { front: 'front.png', back: 'back.png' },
    });
  });

  it('accepte deux types et pas de sprite', () => {
    const species = mapSpeciesRow(
      pokemonRow({ type: [{ name: 'fire' }, { name: 'flying' }], sprite: null }),
    );
    expect(species?.types).toEqual(['fire', 'flying']);
    expect(species?.sprites).toBeUndefined();
  });

  it('ignore les types inconnus et rejette un Pokémon sans type ou sans stats', () => {
    expect(mapSpeciesRow(pokemonRow({ type: [{ name: 'fire' }, { name: 'shadow' }] }))?.types).toEqual(['fire']);
    expect(mapSpeciesRow(pokemonRow({ type: [{ name: 'shadow' }] }))).toBeNull();
    expect(mapSpeciesRow(pokemonRow({ type: [] }))).toBeNull();
    expect(mapSpeciesRow(pokemonRow({ hp: 0 }))).toBeNull();
  });
});

describe('buildCatalog', () => {
  const moves = [
    moveRow({ id: 1, name: 'thunderbolt' }),
    moveRow({ id: 2, name: 'quick-attack', type: [{ name: 'normal' }], power: 40, priority: 1, ailments: [] }),
    moveRow({ id: 3, name: 'swords-dance', power: null, damageClass: [{ name: 'status' }], ailments: [] }),
    moveRow({ id: 4, name: 'fissure', power: null }),
  ];

  it("relie chaque espèce aux attaques gérées qu'elle apprend", () => {
    const { entries, movePool } = buildCatalog(
      [pokemonRow({ moves: [{ id: 1 }, { id: 2 }, { id: 3 }, { id: 4 }, { id: 999 }] })],
      moves,
    );

    expect(entries).toHaveLength(1);
    expect(entries[0].movePool.map((m) => m.id)).toEqual(['thunderbolt', 'quick-attack']);
    expect(movePool.map((m) => m.id)).toEqual(['thunderbolt', 'quick-attack']);
  });

  it('ne garde que les formes par défaut et les espèces valides', () => {
    const { entries } = buildCatalog(
      [
        pokemonRow({ id: 1, name: 'a' }),
        pokemonRow({ id: 2, name: 'b', is_default: false }),
        pokemonRow({ id: 3, name: 'c', type: [] }),
      ],
      moves,
    );
    expect(entries.map((e) => e.species.id)).toEqual([1]);
  });

  it('gère une base vide', () => {
    expect(buildCatalog([], [])).toEqual({ entries: [], movePool: [] });
  });
});
