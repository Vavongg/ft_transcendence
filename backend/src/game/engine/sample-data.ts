// sample-data.ts
// Données en dur pour développer et tester sans base de données.
// Plus tard, ces listes seront remplacées par l'import PokéAPI en base :
// il suffira de fournir des tableaux Species[] et Move[] de même forme.

import { Move, MoveCategory, MoveEffect, PokemonType, Species, StatusCondition } from './types';

type StatArray = [number, number, number, number, number, number]; // hp, atk, def, spa, spd, spe

const sp = (id: number, name: string, types: PokemonType[], s: StatArray): Species => ({
  id,
  name,
  types,
  baseStats: { hp: s[0], atk: s[1], def: s[2], spa: s[3], spd: s[4], spe: s[5] },
});

const mv = (
  id: string,
  name: string,
  type: PokemonType,
  category: MoveCategory,
  power: number | null,
  accuracy: number | null,
  pp: number,
  extra: {
    priority?: number;
    status?: [StatusCondition, number];
    effects?: MoveEffect[];
  } = {},
): Move => ({
  id,
  name,
  type,
  category,
  power,
  accuracy,
  priority: extra.priority ?? 0,
  pp,
  ...(extra.status
    ? { inflictsStatus: { status: extra.status[0], chance: extra.status[1] } }
    : {}),
  ...(extra.effects ? { effects: extra.effects } : {}),
});

// ---------- Espèces (légendaires inclus : le tirage est 100 % aléatoire) ----------

export const SPECIES: Species[] = [
  sp(1, 'Bulbasaur', ['grass', 'poison'], [45, 49, 49, 65, 65, 45]),
  sp(3, 'Venusaur', ['grass', 'poison'], [80, 82, 83, 100, 100, 80]),
  sp(6, 'Charizard', ['fire', 'flying'], [78, 84, 78, 109, 85, 100]),
  sp(9, 'Blastoise', ['water'], [79, 83, 100, 85, 105, 78]),
  sp(25, 'Pikachu', ['electric'], [35, 55, 40, 50, 50, 90]),
  sp(26, 'Raichu', ['electric'], [60, 90, 55, 90, 80, 110]),
  sp(59, 'Arcanine', ['fire'], [90, 110, 80, 100, 80, 95]),
  sp(65, 'Alakazam', ['psychic'], [55, 50, 45, 135, 95, 120]),
  sp(68, 'Machamp', ['fighting'], [90, 130, 80, 65, 85, 55]),
  sp(76, 'Golem', ['rock', 'ground'], [80, 120, 130, 55, 65, 45]),
  sp(94, 'Gengar', ['ghost', 'poison'], [60, 65, 60, 130, 75, 110]),
  sp(130, 'Gyarados', ['water', 'flying'], [95, 125, 79, 60, 100, 81]),
  sp(131, 'Lapras', ['water', 'ice'], [130, 85, 80, 85, 95, 60]),
  sp(133, 'Eevee', ['normal'], [55, 55, 50, 45, 65, 55]),
  sp(135, 'Jolteon', ['electric'], [65, 65, 60, 110, 95, 130]),
  sp(143, 'Snorlax', ['normal'], [160, 110, 65, 65, 110, 30]),
  sp(144, 'Articuno', ['ice', 'flying'], [90, 85, 100, 95, 125, 85]),
  sp(145, 'Zapdos', ['electric', 'flying'], [90, 90, 85, 125, 90, 100]),
  sp(146, 'Moltres', ['fire', 'flying'], [90, 100, 90, 125, 85, 90]),
  sp(149, 'Dragonite', ['dragon', 'flying'], [91, 134, 95, 100, 100, 80]),
  sp(150, 'Mewtwo', ['psychic'], [106, 110, 90, 154, 90, 130]),
  sp(151, 'Mew', ['psychic'], [100, 100, 100, 100, 100, 100]),
  sp(197, 'Umbreon', ['dark'], [95, 65, 110, 60, 130, 65]),
  sp(212, 'Scizor', ['bug', 'steel'], [70, 130, 100, 55, 80, 65]),
  sp(214, 'Heracross', ['bug', 'fighting'], [80, 125, 75, 40, 95, 85]),
  sp(242, 'Blissey', ['normal'], [255, 10, 10, 75, 135, 55]),
  sp(248, 'Tyranitar', ['rock', 'dark'], [100, 134, 110, 95, 100, 61]),
  sp(249, 'Lugia', ['psychic', 'flying'], [106, 90, 130, 90, 154, 110]),
  sp(250, 'Ho-Oh', ['fire', 'flying'], [106, 130, 90, 110, 154, 90]),
  sp(282, 'Gardevoir', ['psychic', 'fairy'], [68, 65, 65, 125, 115, 80]),
  sp(382, 'Kyogre', ['water'], [100, 100, 90, 150, 140, 90]),
  sp(383, 'Groudon', ['ground'], [100, 150, 140, 100, 90, 90]),
  sp(384, 'Rayquaza', ['dragon', 'flying'], [105, 150, 90, 150, 90, 95]),
  sp(445, 'Garchomp', ['dragon', 'ground'], [108, 130, 95, 80, 85, 102]),
  sp(448, 'Lucario', ['fighting', 'steel'], [70, 110, 70, 115, 70, 90]),
  sp(468, 'Togekiss', ['fairy', 'flying'], [85, 50, 95, 120, 115, 80]),
  sp(483, 'Dialga', ['steel', 'dragon'], [100, 120, 120, 150, 100, 90]),
  sp(484, 'Palkia', ['water', 'dragon'], [90, 120, 100, 150, 120, 100]),
  sp(487, 'Giratina', ['ghost', 'dragon'], [150, 100, 120, 100, 120, 90]),
  sp(491, 'Darkrai', ['dark'], [70, 90, 90, 135, 90, 125]),
  sp(493, 'Arceus', ['normal'], [120, 120, 120, 120, 120, 120]),
  sp(530, 'Excadrill', ['ground', 'steel'], [110, 135, 60, 50, 65, 88]),
  sp(598, 'Ferrothorn', ['grass', 'steel'], [74, 94, 131, 54, 116, 20]),
  sp(643, 'Reshiram', ['dragon', 'fire'], [100, 120, 100, 150, 120, 90]),
  sp(644, 'Zekrom', ['dragon', 'electric'], [100, 150, 120, 120, 100, 90]),
  sp(716, 'Xerneas', ['fairy'], [126, 131, 95, 131, 98, 99]),
];

// ---------- Attaques ----------
// Trois familles : attaques offensives, soins (`effects: heal`) et statuts purs
// (`inflictsStatus` sur une attaque de catégorie 'status').
// Pas encore gérés par le moteur : boosts et baisses de stats, pièges, drain,
// recul, attaques en deux tours.

export const MOVES: Move[] = [
  // Normal
  mv('body-slam', 'Body Slam', 'normal', 'physical', 85, 100, 15, { status: ['par', 30] }),
  mv('hyper-voice', 'Hyper Voice', 'normal', 'special', 90, 100, 10),
  mv('quick-attack', 'Quick Attack', 'normal', 'physical', 40, 100, 30, { priority: 1 }),
  // Feu
  mv('flamethrower', 'Flamethrower', 'fire', 'special', 90, 100, 15, { status: ['brn', 10] }),
  mv('fire-blast', 'Fire Blast', 'fire', 'special', 110, 85, 5, { status: ['brn', 10] }),
  mv('fire-punch', 'Fire Punch', 'fire', 'physical', 75, 100, 15, { status: ['brn', 10] }),
  // Eau
  mv('surf', 'Surf', 'water', 'special', 90, 100, 15),
  mv('hydro-pump', 'Hydro Pump', 'water', 'special', 110, 80, 5),
  mv('waterfall', 'Waterfall', 'water', 'physical', 80, 100, 15),
  mv('aqua-jet', 'Aqua Jet', 'water', 'physical', 40, 100, 20, { priority: 1 }),
  // Électrik
  mv('thunderbolt', 'Thunderbolt', 'electric', 'special', 90, 100, 15, { status: ['par', 10] }),
  mv('thunder', 'Thunder', 'electric', 'special', 110, 70, 10, { status: ['par', 30] }),
  // Plante
  mv('energy-ball', 'Energy Ball', 'grass', 'special', 90, 100, 10),
  mv('leaf-blade', 'Leaf Blade', 'grass', 'physical', 90, 100, 15),
  // Glace
  mv('ice-beam', 'Ice Beam', 'ice', 'special', 90, 100, 10, { status: ['frz', 10] }),
  mv('icicle-crash', 'Icicle Crash', 'ice', 'physical', 85, 90, 10),
  mv('ice-shard', 'Ice Shard', 'ice', 'physical', 40, 100, 30, { priority: 1 }),
  // Combat
  mv('brick-break', 'Brick Break', 'fighting', 'physical', 75, 100, 15),
  mv('close-combat', 'Close Combat', 'fighting', 'physical', 120, 100, 5),
  mv('aura-sphere', 'Aura Sphere', 'fighting', 'special', 80, null, 20),
  // Poison
  mv('sludge-bomb', 'Sludge Bomb', 'poison', 'special', 90, 100, 10, { status: ['psn', 30] }),
  mv('poison-jab', 'Poison Jab', 'poison', 'physical', 80, 100, 20, { status: ['psn', 30] }),
  // Sol
  mv('earthquake', 'Earthquake', 'ground', 'physical', 100, 100, 10),
  // Vol
  mv('air-slash', 'Air Slash', 'flying', 'special', 75, 95, 15),
  mv('brave-bird', 'Brave Bird', 'flying', 'physical', 120, 100, 15),
  // Psy
  mv('psychic', 'Psychic', 'psychic', 'special', 90, 100, 10),
  mv('zen-headbutt', 'Zen Headbutt', 'psychic', 'physical', 80, 90, 15),
  // Insecte
  mv('x-scissor', 'X-Scissor', 'bug', 'physical', 80, 100, 15),
  mv('bug-buzz', 'Bug Buzz', 'bug', 'special', 90, 100, 10),
  // Roche
  mv('stone-edge', 'Stone Edge', 'rock', 'physical', 100, 80, 5),
  mv('rock-slide', 'Rock Slide', 'rock', 'physical', 75, 90, 10),
  // Spectre
  mv('shadow-ball', 'Shadow Ball', 'ghost', 'special', 80, 100, 15),
  mv('shadow-claw', 'Shadow Claw', 'ghost', 'physical', 70, 100, 15),
  mv('shadow-sneak', 'Shadow Sneak', 'ghost', 'physical', 40, 100, 30, { priority: 1 }),
  // Dragon
  mv('dragon-claw', 'Dragon Claw', 'dragon', 'physical', 80, 100, 15),
  mv('draco-meteor', 'Draco Meteor', 'dragon', 'special', 130, 90, 5),
  // Ténèbres
  mv('crunch', 'Crunch', 'dark', 'physical', 80, 100, 15),
  mv('dark-pulse', 'Dark Pulse', 'dark', 'special', 80, 100, 15),
  // Acier
  mv('iron-head', 'Iron Head', 'steel', 'physical', 80, 100, 15),
  mv('flash-cannon', 'Flash Cannon', 'steel', 'special', 80, 100, 10),
  mv('bullet-punch', 'Bullet Punch', 'steel', 'physical', 40, 100, 30, { priority: 1 }),
  // Fée
  mv('moonblast', 'Moonblast', 'fairy', 'special', 95, 100, 15),
  mv('play-rough', 'Play Rough', 'fairy', 'physical', 90, 90, 10),

  // Soins : rendent 50 % des PV max
  mv('recover', 'Recover', 'normal', 'status', null, null, 5, { effects: [{ type: 'heal', fraction: 0.5 }] }),
  mv('softboiled', 'Soft-Boiled', 'normal', 'status', null, null, 5, { effects: [{ type: 'heal', fraction: 0.5 }] }),
  mv('roost', 'Roost', 'flying', 'status', null, null, 5, { effects: [{ type: 'heal', fraction: 0.5 }] }),
  mv('synthesis', 'Synthesis', 'grass', 'status', null, null, 5, { effects: [{ type: 'heal', fraction: 0.5 }] }),
  mv('moonlight', 'Moonlight', 'fairy', 'status', null, null, 5, { effects: [{ type: 'heal', fraction: 0.5 }] }),

  // Statuts purs
  mv('thunder-wave', 'Thunder Wave', 'electric', 'status', null, 90, 20, { status: ['par', 100] }),
  mv('glare', 'Glare', 'normal', 'status', null, 100, 30, { status: ['par', 100] }),
  mv('will-o-wisp', 'Will-O-Wisp', 'fire', 'status', null, 85, 15, { status: ['brn', 100] }),
  mv('toxic', 'Toxic', 'poison', 'status', null, 90, 10, { status: ['psn', 100] }),
  mv('sleep-powder', 'Sleep Powder', 'grass', 'status', null, 75, 15, { status: ['slp', 100] }),
  mv('hypnosis', 'Hypnosis', 'psychic', 'status', null, 60, 20, { status: ['slp', 100] }),
];
