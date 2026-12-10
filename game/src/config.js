// config.js — every constant the game tunes by: tiles, colours, map size, balance.
// One job: hold the numbers and names so the other files never hard-code them.

export const TILE = {
  WALL: '#',
  FLOOR: '.',
  GRASS: '"',
  SCREE: ',',
  SNOW: '▒',
  CHASM: '≈',
  ICE: '=',
  FOG: '░',
  TREE: 'T',
  PEAK: '^',
  LEDGE: ':',
  GATE: '+',
  STREAM: '~',
  START: '<',
  RELIC: '*',
  SHRINE: '&',
  HERMIT: 'H',
  CLUE: '?',
};

export const COLOURS = {
  bg: '#0c0f14',
  panel: '#11151d',
  panelEdge: '#2a3342',
  text: '#d7dde8',
  dim: '#6b7686',
  faint: '#3a4353',
  title: '#ffd76a',
  player: '#ffd76a',
  floor: '#8a94a6',
  grass: '#7fae6e',
  scree: '#9a8f7a',
  snow: '#cfe3f5',
  chasm: '#5aa9e6',
  ice: '#9fd8ef',
  fog: '#7d8aa0',
  tree: '#5f9e5a',
  peak: '#aab4c4',
  ledge: '#c98f4e',
  gate: '#e0a458',
  stream: '#4f9fd8',
  wall: '#565f6e',
  relic: '#ffd76a',
  shrine: '#c9a7ff',
  hermit: '#e8b4b8',
  enemy: '#ff7a6b',
  beast: '#ff4d6d',
  gear: '#6be8d8',
  good: '#7ee787',
  bad: '#ff7a6b',
  warn: '#ffb454',
};

export const MAP = {
  regionW: 22,
  regionH: 12,
  cols: 3,
  rows: 3,
  get width() { return 2 + this.regionW * this.cols + (this.cols - 1); },
  get height() { return 2 + this.regionH * this.rows + (this.rows - 1); },
};

export const REGION_NAMES = [
  'Trailhead Valley', 'Pinewood Slope', 'Scree Field',
  'Wind Gap', 'The Gloaming', 'Snow Shelf',
  'Chasm Cut', 'Old Shrine Rise', 'High Cwm',
];

export const VIEW = {
  cols: 46,
  rows: 22,
  cell: 18,
  topBar: 30,
  hudX: 852,
  hudW: 412,
};

export const BALANCE = {
  playerHp: 20,
  playerDmg: 2,
  axeDmg: 3,
  staminaMax: 10,
  attackStamina: 1,
  restStamina: 3,
  herbHeal: 6,
  sight: 8,
  darkSight: 3,
  torchOil: 3,
};

export const ENEMY_DEFS = {
  bat: { glyph: 'b', name: 'cave bat', hp: 3, dmg: 1, speed: 1, aggro: 6 },
  goat: { glyph: 'g', name: 'mountain goat', hp: 5, dmg: 2, speed: 1, aggro: 7 },
  wight: { glyph: 'w', name: 'stone wight', hp: 8, dmg: 3, speed: 0.5, aggro: 7 },
  wolf: { glyph: 'W', name: 'snow wolf', hp: 4, dmg: 2, speed: 1, aggro: 9 },
  beast: { glyph: 'B', name: 'the Beast of the Pass', hp: 14, dmg: 3, speed: 1, aggro: 6 },
};

export const GEAR_DEFS = {
  rope: { glyph: 'r', name: 'rope', blurb: 'cross chasms' },
  lantern: { glyph: 'l', name: 'lantern', blurb: 'see in the dark' },
  crampons: { glyph: 'c', name: 'crampons', blurb: 'steady on snow' },
  charm: { glyph: 'a', name: 'ward-charm', blurb: 'pass curse-fog' },
  axe: { glyph: 'x', name: 'ice axe', blurb: '+1 damage' },
  torch: { glyph: 't', name: 'torch', blurb: 'scares bats, lights dark' },
  herbs: { glyph: 'h', name: 'herbs', blurb: 'heal 6 HP (press h)' },
};
