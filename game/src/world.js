// world.js — one job: the pass itself. Seeded generation of nine connected regions,
// the entities in them, and the turn rules: movement, gear gating, combat,
// the clue, the quest, and the pass changing on the way back.

import { BALANCE, COLOURS, ENEMY_DEFS, GEAR_DEFS, MAP, REGION_NAMES, TILE } from './config.js';
import { createRandom } from './random.js';
import { buildQuest, gatingGearFor } from './quest.js';

export const PHASE_OUT = 'out';
export const PHASE_BACK = 'back';

const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

export function regionOrigin(r) {
  const col = r % 3;
  const row = Math.floor(r / 3);
  return { x: 1 + col * (MAP.regionW + 1), y: 1 + row * (MAP.regionH + 1) };
}

export function regionAt(x, y) {
  const col = Math.min(2, Math.floor((x - 1) / (MAP.regionW + 1)));
  const row = Math.min(2, Math.floor((y - 1) / (MAP.regionH + 1)));
  return row * 3 + col;
}

function regionNeighbours(r) {
  const out = [];
  const col = r % 3;
  const row = Math.floor(r / 3);
  if (col > 0) out.push(r - 1);
  if (col < 2) out.push(r + 1);
  if (row > 0) out.push(r - 3);
  if (row < 2) out.push(r + 3);
  return out;
}

function makeGrid(fill) {
  const g = [];
  for (let y = 0; y < MAP.height; y += 1) g.push(new Array(MAP.width).fill(fill));
  return g;
}

export function createWorld(seed) {
  const rng = createRandom(seed);
  const quest = buildQuest(rng);
  const tiles = makeGrid(TILE.WALL);
  const seen = makeGrid(false);
  const gates = [];
  const items = [];
  const enemies = [];
  const log = [];
  const visitedRegions = new Set([0]);

  // ---- carve the nine regions and their gates ----
  const biomes = {};
  biomes[0] = 'valley';
  biomes[quest.objectiveRegion] = quest.kind === 'relic' ? 'chasm' : quest.kind === 'curse' ? 'dark' : 'peak';
  const others = [1, 2, 3, 4, 5, 6, 7, 8].filter((r) => r !== quest.objectiveRegion);
  const pool = rng.shuffle(['chasm', 'dark', 'pine', 'scree', 'snow', 'valley', 'peak', 'pine']);
  others.forEach((r, i) => { biomes[r] = pool[i % pool.length]; });
  // Guarantee one chasm and one dark region somewhere besides the objective region.
  if (!Object.values(biomes).includes('chasm')) biomes[others[0]] = 'chasm';
  if (!Object.values(biomes).includes('dark')) biomes[others[1]] = 'dark';

  for (let r = 0; r < 9; r += 1) {
    const o = regionOrigin(r);
    for (let y = o.y; y < o.y + MAP.regionH; y += 1) {
      for (let x = o.x; x < o.x + MAP.regionW; x += 1) tiles[y][x] = TILE.FLOOR;
    }
  }
  // Gates between horizontally adjacent regions.
  for (let row = 0; row < 3; row += 1) {
    for (let col = 0; col < 2; col += 1) {
      const left = row * 3 + col;
      const o = regionOrigin(left);
      const gy = o.y + rng.int(1, MAP.regionH - 2);
      const gx = o.x + MAP.regionW;
      tiles[gy][gx] = TILE.GATE;
      gates.push({ x: gx, y: gy, a: left, b: left + 1, rocked: false });
    }
  }
  // Gates between vertically adjacent regions.
  for (let col = 0; col < 3; col += 1) {
    for (let row = 0; row < 2; row += 1) {
      const top = row * 3 + col;
      const o = regionOrigin(top);
      const gx = o.x + rng.int(1, MAP.regionW - 2);
      const gy = o.y + MAP.regionH;
      tiles[gy][gx] = TILE.GATE;
      gates.push({ x: gx, y: gy, a: top, b: top + 3, rocked: false });
    }
  }

  // ---- biome dressing ----
  function scatterInRegion(r, glyph, count, avoid) {
    const o = regionOrigin(r);
    let placed = 0;
    let guard = 0;
    while (placed < count && guard < 400) {
      guard += 1;
      const x = o.x + rng.int(0, MAP.regionW - 1);
      const y = o.y + rng.int(0, MAP.regionH - 1);
      if (tiles[y][x] !== TILE.FLOOR) continue;
      if (avoid && avoid(x, y)) continue;
      tiles[y][x] = glyph;
      placed += 1;
    }
  }
  for (let r = 0; r < 9; r += 1) {
    const b = biomes[r];
    if (b === 'pine') scatterInRegion(r, TILE.TREE, 14);
    if (b === 'scree') scatterInRegion(r, TILE.SCREE, 22);
    if (b === 'valley') scatterInRegion(r, TILE.GRASS, 18);
    if (b === 'snow') scatterInRegion(r, TILE.SNOW, 16);
    if (b === 'peak') scatterInRegion(r, TILE.PEAK, 8);
    if (b === 'dark') scatterInRegion(r, TILE.FOG, 12);
  }
  // Chasm band across the chasm region(s): a wall of water-cut rock with no
  // crossing on foot — rope is the only way over.
  for (let r = 0; r < 9; r += 1) {
    if (biomes[r] !== 'chasm') continue;
    const o = regionOrigin(r);
    const horizontal = rng.chance(0.5);
    if (horizontal) {
      const by = o.y + Math.floor(MAP.regionH / 2);
      for (let x = o.x; x < o.x + MAP.regionW; x += 1) tiles[by][x] = TILE.CHASM;
    } else {
      const bx = o.x + Math.floor(MAP.regionW / 2);
      for (let y = o.y; y < o.y + MAP.regionH; y += 1) tiles[y][bx] = TILE.CHASM;
    }
  }
  // Ice patches in the snow region: stepping on one slides you a tile further.
  for (let r = 0; r < 9; r += 1) {
    if (biomes[r] === 'snow') scatterInRegion(r, TILE.ICE, 5);
  }
  // Crumbling ledges in the peak region: they hold your weight, not a wight's.
  for (let r = 0; r < 9; r += 1) {
    if (biomes[r] === 'peak') scatterInRegion(r, TILE.LEDGE, 4);
  }
  // A cold stream through the trailhead valley.
  {
    const o = regionOrigin(0);
    const sy = o.y + 3;
    for (let x = o.x + 2; x < o.x + MAP.regionW - 2; x += 1) {
      if (tiles[sy][x] === TILE.FLOOR) tiles[sy][x] = TILE.STREAM;
    }
  }

  // A gate is no gate if a tree or a peak grows against it: clear the tiles
  // touching every gate so all nine regions stay connected.
  for (const g of gates) {
    for (const d of DIRS) {
      const nx = g.x + d[0];
      const ny = g.y + d[1];
      if (nx < 0 || ny < 0 || nx >= MAP.width || ny >= MAP.height) continue;
      const t = tiles[ny][nx];
      if (t === TILE.TREE || t === TILE.PEAK || t === TILE.FOG || t === TILE.CHASM) tiles[ny][nx] = TILE.FLOOR;
    }
  }

  // Tiles a gearless adventurer can reach from the trailhead: gear and the
  // hermit only ever wait on these, so no quest can deadlock for want of gear.
  const openSet = new Set();
  {
    const o0 = regionOrigin(0);
    let sx = o0.x;
    let sy = o0.y;
    outer: for (let y = o0.y; y < o0.y + MAP.regionH; y += 1) {
      for (let x = o0.x; x < o0.x + MAP.regionW; x += 1) {
        if (tiles[y][x] === TILE.FLOOR) { sx = x; sy = y; break outer; }
      }
    }
    const passable = (x, y) => {
      const t = tiles[y][x];
      return t !== TILE.WALL && t !== TILE.PEAK && t !== TILE.TREE && t !== TILE.CHASM && t !== TILE.FOG;
    };
    const queue = [[sx, sy]];
    openSet.add(`${sx},${sy}`);
    while (queue.length > 0) {
      const [x, y] = queue.shift();
      for (const d of DIRS) {
        const nx = x + d[0];
        const ny = y + d[1];
        if (nx < 0 || ny < 0 || nx >= MAP.width || ny >= MAP.height) continue;
        if (openSet.has(`${nx},${ny}`) || !passable(nx, ny)) continue;
        openSet.add(`${nx},${ny}`);
        queue.push([nx, ny]);
      }
    }
  }
  const inOpen = (x, y) => openSet.has(`${x},${y}`);

  // ---- placement helpers ----
  function randomFloorInRegion(r, avoid) {
    const o = regionOrigin(r);
    for (let guard = 0; guard < 400; guard += 1) {
      const x = o.x + rng.int(0, MAP.regionW - 1);
      const y = o.y + rng.int(0, MAP.regionH - 1);
      if (tiles[y][x] !== TILE.FLOOR) continue;
      if (avoid && avoid(x, y)) continue;
      return { x, y };
    }
    return { x: o.x + 1, y: o.y + 1 };
  }
  function farSideSpot(r) {
    // A floor tile on the far half of the region (away from the trailhead).
    const o = regionOrigin(r);
    const horizontal = (r % 3) >= 1;
    for (let guard = 0; guard < 400; guard += 1) {
      const x = o.x + (horizontal ? rng.int(Math.floor(MAP.regionW / 2), MAP.regionW - 1) : rng.int(0, MAP.regionW - 1));
      const y = o.y + (horizontal ? rng.int(0, MAP.regionH - 1) : rng.int(Math.floor(MAP.regionH / 2), MAP.regionH - 1));
      if (tiles[y][x] === TILE.FLOOR) return { x, y };
    }
    return randomFloorInRegion(r);
  }

  // ---- the trailhead, the hermit, the objective ----
  const start = randomFloorInRegion(0, (x, y) => !inOpen(x, y));
  tiles[start.y][start.x] = TILE.START;
  const hermit = randomFloorInRegion(quest.clueRegion, (x, y) => !inOpen(x, y));
  const objective = farSideSpot(quest.objectiveRegion);
  if (quest.kind !== 'beast') tiles[objective.y][objective.x] = quest.def.objectiveGlyph;

  // ---- gear: the gating piece waits in a region next to its target ----
  function placeGear(kind, nearRegion) {
    const neighbours = regionNeighbours(nearRegion).filter((r) => r !== quest.objectiveRegion);
    const region = neighbours.length > 0 ? rng.pick(neighbours) : rng.pick([0, 1, 3, 4]);
    const spot = randomFloorInRegion(region, (x, y) => (x === start.x && y === start.y) || !inOpen(x, y));
    items.push({ kind, x: spot.x, y: spot.y });
  }
  const chasmRegion = Number(Object.keys(biomes).find((r) => biomes[r] === 'chasm'));
  const darkRegion = Number(Object.keys(biomes).find((r) => biomes[r] === 'dark'));
  const snowRegion = Number(Object.keys(biomes).find((r) => biomes[r] === 'snow'));
  placeGear(gatingGearFor(quest.kind), quest.objectiveRegion);
  if (gatingGearFor(quest.kind) !== 'rope') placeGear('rope', chasmRegion);
  if (gatingGearFor(quest.kind) !== 'charm') placeGear('charm', darkRegion);
  placeGear('lantern', darkRegion);
  if (snowRegion !== undefined && !Number.isNaN(snowRegion)) placeGear('crampons', snowRegion);
  if (gatingGearFor(quest.kind) !== 'axe') placeGear('axe', quest.objectiveRegion);
  placeGear('torch', rng.pick([1, 3, 4]));
  placeGear('torch', rng.pick([2, 5, 7]));
  for (let i = 0; i < 3; i += 1) {
    const spot = randomFloorInRegion(rng.pick([0, 1, 3, 4, 6]), (x, y) => !inOpen(x, y));
    items.push({ kind: 'herbs', x: spot.x, y: spot.y });
  }

  // ---- enemies ----
  function spawnEnemy(type, region) {
    const spot = randomFloorInRegion(region, (x, y) => x === start.x && y === start.y);
    const def = ENEMY_DEFS[type];
    enemies.push({ type, x: spot.x, y: spot.y, hp: def.hp, maxHp: def.hp, stunned: false, slowTick: false, name: def.name });
  }
  const enemyForBiome = { pine: 'bat', scree: 'goat', snow: 'wolf', dark: 'bat', chasm: 'goat', peak: 'wight', valley: 'bat' };
  for (let r = 1; r < 9; r += 1) {
    const type = enemyForBiome[biomes[r]] || 'bat';
    spawnEnemy(type, r);
    spawnEnemy(rng.chance(0.6) ? type : rng.pick(['bat', 'goat', 'wolf']), r);
  }
  let beast = null;
  if (quest.kind === 'beast') {
    const def = ENEMY_DEFS.beast;
    beast = { type: 'beast', x: objective.x, y: objective.y, hp: def.hp, maxHp: def.hp, stunned: false, slowTick: false, name: def.name };
    enemies.push(beast);
  }

  const state = {
    seed, quest, tiles, seen, gates, items, enemies, log, visitedRegions,
    biomes,
    player: {
      x: start.x, y: start.y, hp: BALANCE.playerHp, maxHp: BALANCE.playerHp,
      stamina: BALANCE.staminaMax, gear: new Set(), herbs: 0, torchOil: 0, torchTurns: 0,
    },
    hermit, objective, start,
    clueFound: false, questDone: false, phase: PHASE_OUT, changed: false,
    over: false, outcome: null, cause: null,
    turn: 0, kills: 0, gearFound: 0, lastHitBy: null,
  };

  function say(text) {
    log.push(text);
    if (log.length > 40) log.shift();
  }
  function enemyAt(x, y) {
    return enemies.find((e) => e.x === x && e.y === y) || null;
  }
  function itemAt(x, y) {
    return items.find((i) => i.x === x && i.y === y) || null;
  }
  function isGate(x, y) {
    return tiles[y] && tiles[y][x] === TILE.GATE;
  }
  function tileBlocks(x, y, who) {
    if (x < 0 || y < 0 || x >= MAP.width || y >= MAP.height) return 'the edge of the world';
    const t = tiles[y][x];
    if (t === TILE.WALL) return 'solid rock';
    if (t === TILE.PEAK) return 'a sheer peak';
    if (t === TILE.TREE) return 'a pine';
    if (t === TILE.CHASM) {
      if (who === 'player' && !state.player.gear.has('rope')) return 'a chasm — you need a rope';
      if (who !== 'player') return 'a chasm';
    }
    if (t === TILE.FOG) {
      if (who === 'player' && !state.player.gear.has('charm')) return 'curse-fog — you need a ward-charm';
      if (who !== 'player') return 'curse-fog';
    }
    return null;
  }
  function markSeen() {
    const p = state.player;
    const region = regionAt(p.x, p.y);
    const dark = biomes[region] === 'dark' && !p.gear.has('lantern') && p.torchTurns <= 0;
    let sight = BALANCE.sight;
    if (dark) sight = BALANCE.darkSight;
    if (state.phase === PHASE_BACK) sight = Math.max(3, sight - 2);
    for (let y = Math.max(0, p.y - sight); y <= Math.min(MAP.height - 1, p.y + sight); y += 1) {
      for (let x = Math.max(0, p.x - sight); x <= Math.min(MAP.width - 1, p.x + sight); x += 1) {
        if (Math.abs(x - p.x) + Math.abs(y - p.y) <= sight) seen[y][x] = true;
      }
    }
    // The region you stand in reads at a glance: the whole of it stays
    // mapped once you have seen it — except in the dark, where the dark wins.
    if (!dark) {
      const o = regionOrigin(region);
      for (let y = o.y; y < o.y + MAP.regionH; y += 1) {
        for (let x = o.x; x < o.x + MAP.regionW; x += 1) seen[y][x] = true;
      }
    }
  }
  function checkHermit() {
    if (state.clueFound) return;
    const p = state.player;
    if (Math.abs(p.x - hermit.x) <= 1 && Math.abs(p.y - hermit.y) <= 1) {
      state.clueFound = true;
      say(`The hermit squints at you. "${quest.clueText}"`);
    }
  }
  function checkObjective() {
    if (state.questDone) return;
    const p = state.player;
    if (quest.kind === 'beast') return; // the beast's death completes it
    if (p.x === objective.x && p.y === objective.y) {
      state.questDone = true;
      say(quest.def.completeLine);
      changePass();
    }
  }
  function changePass() {
    state.phase = PHASE_BACK;
    state.changed = true;
    // Rockfall blocks two old gates; a new cut opens in a wall that had none.
    const openGates = gates.filter((g) => !g.rocked);
    const blocked = rng.shuffle(openGates).slice(0, 2);
    blocked.forEach((g) => {
      tiles[g.y][g.x] = TILE.WALL;
      g.rocked = true;
    });
    let opened = null;
    for (let tries = 0; tries < 40 && !opened; tries += 1) {
      const a = rng.int(0, 8);
      const b = regionNeighbours(a).find((n) => n > a);
      if (b === undefined) continue;
      const oa = regionOrigin(a);
      const ob = regionOrigin(b);
      let x; let y;
      if (b === a + 1) { x = oa.x + MAP.regionW; y = oa.y + rng.int(1, MAP.regionH - 2); }
      else { x = oa.x + rng.int(1, MAP.regionW - 2); y = oa.y + MAP.regionH; }
      void ob;
      if (tiles[y][x] === TILE.WALL) {
        tiles[y][x] = TILE.GATE;
        gates.push({ x, y, a, b, rocked: false, fresh: true });
        opened = { x, y };
      }
    }
    // Three new dangers move into regions you already crossed.
    const visited = [...visitedRegions];
    for (let i = 0; i < 3; i += 1) {
      const region = rng.pick(visited.length > 0 ? visited : [0]);
      spawnEnemy(rng.pick(['bat', 'goat', 'wolf']), region);
    }
    say('THE PASS HAS CHANGED — rockfall blocks the old way; a new cut opens somewhere. Fog rolls in.');
  }
  function endRun(outcome, cause) {
    state.over = true;
    state.outcome = outcome;
    state.cause = cause;
    if (outcome === 'death') say(`You die — ${cause}. The mountain keeps you.`);
    else say('You step onto the trailhead. The mountain lets you go.');
  }
  function pickup() {
    const p = state.player;
    const item = itemAt(p.x, p.y);
    if (!item) return;
    items.splice(items.indexOf(item), 1);
    if (item.kind === 'herbs') {
      p.herbs += 1;
      say('Picked up herbs (press e to heal 6 HP).');
    } else if (item.kind === 'torch') {
      p.torchOil += BALANCE.torchOil;
      p.gear.add('torch');
      say(`Picked up a torch (+${BALANCE.torchOil} oil, press t to light it — bats fear fire).`);
    } else {
      p.gear.add(item.kind);
      state.gearFound += 1;
      say(`Picked up ${GEAR_DEFS[item.kind].name} — ${GEAR_DEFS[item.kind].blurb}.`);
    }
  }
  function playerAttack(enemy) {
    const p = state.player;
    const dmg = p.gear.has('axe') ? BALANCE.axeDmg : BALANCE.playerDmg;
    const dealt = p.stamina > 0 ? dmg : 1;
    if (p.stamina > 0) p.stamina -= BALANCE.attackStamina;
    enemy.hp -= dealt;
    say(`You hit the ${enemy.name} for ${dealt}. (${Math.max(0, enemy.hp)}/${enemy.maxHp})`);
    if (enemy.hp <= 0) {
      enemies.splice(enemies.indexOf(enemy), 1);
      state.kills += 1;
      say(`The ${enemy.name} falls.`);
      if (enemy.type === 'beast') {
        state.questDone = true;
        say(quest.def.completeLine);
        changePass();
      }
    }
  }
  function stepEnemy(e) {
    const p = state.player;
    if (e.stunned) {
      e.stunned = false;
      return;
    }
    const dist = Math.abs(e.x - p.x) + Math.abs(e.y - p.y);
    const def = ENEMY_DEFS[e.type];
    if (dist <= 1) {
      p.hp -= def.dmg;
      state.lastHitBy = e.name;
      say(`The ${e.name} hits you for ${def.dmg}. (${Math.max(0, p.hp)}/${p.maxHp} HP)`);
      if (p.hp <= 0) endRun('death', `slain by ${e.name}`);
      return;
    }
    if (dist > def.aggro) {
      if (e.type === 'bat' && rng.chance(0.5)) wander(e);
      // The Beast guards its den: stray too far from the hunt and it walks home.
      if (e.type === 'beast') {
        const home = Math.abs(e.x - state.objective.x) + Math.abs(e.y - state.objective.y);
        if (home > 0) moveToward(e, state.objective.x, state.objective.y);
      }
      return;
    }
    // Lit torch: bats keep their distance.
    if (e.type === 'bat' && p.torchTurns > 0 && dist <= 4) {
      flee(e);
      return;
    }
    if (e.type === 'wight') {
      e.slowTick = !e.slowTick;
      if (!e.slowTick) return;
    }
    if (e.type === 'goat' && dist <= 5 && (e.x === p.x || e.y === p.y)) {
      chargeGoat(e);
      return;
    }
    moveToward(e, p.x, p.y);
  }
  function wander(e) {
    const d = DIRS[rng.int(0, 3)];
    const nx = e.x + d[0];
    const ny = e.y + d[1];
    if (!tileBlocks(nx, ny, 'enemy') && !enemyAt(nx, ny) && !(nx === state.player.x && ny === state.player.y)) {
      e.x = nx;
      e.y = ny;
    }
  }
  function flee(e) {
    const p = state.player;
    let best = null;
    let bestDist = Math.abs(e.x - p.x) + Math.abs(e.y - p.y);
    for (const d of DIRS) {
      const nx = e.x + d[0];
      const ny = e.y + d[1];
      if (tileBlocks(nx, ny, 'enemy') || enemyAt(nx, ny)) continue;
      const dist = Math.abs(nx - p.x) + Math.abs(ny - p.y);
      if (dist > bestDist) { bestDist = dist; best = { x: nx, y: ny }; }
    }
    if (best) { e.x = best.x; e.y = best.y; }
  }
  function moveToward(e, tx, ty) {
    const options = DIRS.map((d) => ({ x: e.x + d[0], y: e.y + d[1] }))
      .filter((pos) => !tileBlocks(pos.x, pos.y, 'enemy') && !enemyAt(pos.x, pos.y)
        && !(pos.x === state.player.x && pos.y === state.player.y));
    if (options.length === 0) return;
    options.sort((a, b) => (Math.abs(a.x - tx) + Math.abs(a.y - ty)) - (Math.abs(b.x - tx) + Math.abs(b.y - ty)));
    const pickFrom = options.filter((o) => Math.abs(o.x - tx) + Math.abs(o.y - ty) === Math.abs(options[0].x - tx) + Math.abs(options[0].y - ty));
    const next = rng.pick(pickFrom);
    e.x = next.x;
    e.y = next.y;
    if (e.type === 'wight' && tiles[e.y][e.x] === TILE.LEDGE) {
      enemies.splice(enemies.indexOf(e), 1);
      tiles[e.y][e.x] = TILE.CHASM;
      state.kills += 1;
      say('The stone wight crashes through the crumbling ledge!');
    }
  }
  function chargeGoat(e) {
    const p = state.player;
    const dx = Math.sign(p.x - e.x);
    const dy = Math.sign(p.y - e.y);
    for (let step = 0; step < 3; step += 1) {
      const nx = e.x + dx;
      const ny = e.y + dy;
      if (nx === p.x && ny === p.y) {
        p.hp -= ENEMY_DEFS.goat.dmg;
        state.lastHitBy = 'mountain goat';
        say(`The goat charges into you for ${ENEMY_DEFS.goat.dmg}! (${Math.max(0, p.hp)}/${p.maxHp} HP)`);
        if (p.hp <= 0) endRun('death', 'gored by a charging mountain goat');
        return;
      }
      if (tileBlocks(nx, ny, 'enemy') || enemyAt(nx, ny)) {
        e.stunned = true;
        say('The goat slams into rock and is stunned!');
        return;
      }
      e.x = nx;
      e.y = ny;
      if (Math.abs(e.x - p.x) + Math.abs(e.y - p.y) <= 1) {
        p.hp -= ENEMY_DEFS.goat.dmg;
        state.lastHitBy = 'mountain goat';
        say(`The goat charges into you for ${ENEMY_DEFS.goat.dmg}! (${Math.max(0, p.hp)}/${p.maxHp} HP)`);
        if (p.hp <= 0) endRun('death', 'gored by a charging mountain goat');
        return;
      }
    }
  }
  function enemiesAct() {
    for (const e of [...enemies]) {
      if (state.over) break;
      if (!enemies.includes(e)) continue;
      stepEnemy(e);
    }
  }
  function afterPlayerAction() {
    const p = state.player;
    state.turn += 1;
    if (p.torchTurns > 0) p.torchTurns -= 1;
    p.stamina = Math.min(BALANCE.staminaMax, p.stamina + 1);
    visitedRegions.add(regionAt(p.x, p.y));
    markSeen();
    checkHermit();
    checkObjective();
    if (!state.over) enemiesAct();
    markSeen();
    if (!state.over && state.questDone && p.x === start.x && p.y === start.y) {
      endRun('victory', null);
    }
  }

  /** Breadth-first path over tiles the player can walk. With `ignoreEnemies`,
   *  enemies do not block the path (the first step may then need an attack).
   *  With `avoidIce`, ice tiles are blocked too: the autopilot never steps on
   *  ice, because a slide would carry it off the planned route. */
  function findPath(sx, sy, tx, ty, ignoreEnemies, avoidIce) {
    if (sx === tx && sy === ty) return [];
    const key = (x, y) => `${x},${y}`;
    const prev = new Map([[key(sx, sy), null]]);
    const queue = [[sx, sy]];
    while (queue.length > 0) {
      const [x, y] = queue.shift();
      for (const d of DIRS) {
        const nx = x + d[0];
        const ny = y + d[1];
        if (nx < 0 || ny < 0 || nx >= MAP.width || ny >= MAP.height) continue;
        if (prev.has(key(nx, ny))) continue;
        if (tileBlocks(nx, ny, 'player')) continue;
        if (avoidIce && tiles[ny][nx] === TILE.ICE) continue;
        if (!ignoreEnemies && enemyAt(nx, ny)) continue;
        if (nx === hermit.x && ny === hermit.y) continue;
        prev.set(key(nx, ny), [x, y]);
        if (nx === tx && ny === ty) {
          const path = [];
          let cur = [tx, ty];
          while (!(cur[0] === sx && cur[1] === sy)) {
            path.unshift(cur);
            cur = prev.get(key(cur[0], cur[1]));
          }
          return path;
        }
        queue.push([nx, ny]);
      }
    }
    return null;
  }

  const api = {
    state,
    say,
    enemyAt,
    itemAt,
    regionAt,
    findPath,
    markSeen,
    /** True when the player may step onto (x, y): no wall, peak, tree, chasm or fog in the way. */
    walkable(x, y) {
      if (x < 0 || y < 0 || x >= MAP.width || y >= MAP.height) return false;
      return tileBlocks(x, y, 'player') === null;
    },
    /** One player turn: dx/dy move (attack on bump), or an action key. Returns false when the key did nothing. */
    act(input) {
      const p = state.player;
      if (state.over) return false;
      if (input.dx !== undefined) {
        // One turn, one cardinal step: a diagonal keypress does nothing.
        if ((input.dx !== 0 && input.dy !== 0) || (input.dx === 0 && input.dy === 0)) return false;
        const nx = p.x + input.dx;
        const ny = p.y + input.dy;
        const foe = enemyAt(nx, ny);
        if (foe) {
          playerAttack(foe);
          afterPlayerAction();
          return true;
        }
        if (nx === hermit.x && ny === hermit.y) {
          if (!state.clueFound) {
            state.clueFound = true;
            say(`The hermit squints at you. "${quest.clueText}"`);
          } else {
            say('The hermit nods. "The mountain is listening. Go."');
          }
          afterPlayerAction();
          return true;
        }
        const blocked = tileBlocks(nx, ny, 'player');
        if (blocked) {
          say(`Blocked — ${blocked}.`);
          return false;
        }
        const tile = tiles[ny][nx];
        let cost = 0;
        if (tile === TILE.SNOW) cost = p.gear.has('crampons') ? 1 : 2;
        p.stamina = Math.max(0, p.stamina - cost);
        p.x = nx;
        p.y = ny;
        pickup();
        // Ice slides you one tile further in the same direction.
        if (tile === TILE.ICE) {
          const sx = nx + input.dx;
          const sy = ny + input.dy;
          if (!tileBlocks(sx, sy, 'player') && !enemyAt(sx, sy) && !(sx === hermit.x && sy === hermit.y)) {
            p.x = sx;
            p.y = sy;
            say('You slide across the ice!');
            pickup();
          }
        }
        afterPlayerAction();
        return true;
      }
      if (input.action === 'wait') {
        p.stamina = Math.min(BALANCE.staminaMax, p.stamina + BALANCE.restStamina);
        say('You catch your breath. (+stamina)');
        afterPlayerAction();
        return true;
      }
      if (input.action === 'herb') {
        if (p.herbs <= 0) { say('No herbs to eat.'); return false; }
        if (p.hp >= p.maxHp) { say('Already at full health.'); return false; }
        p.herbs -= 1;
        p.hp = Math.min(p.maxHp, p.hp + BALANCE.herbHeal);
        say(`You chew bitter herbs. (+${BALANCE.herbHeal} HP)`);
        afterPlayerAction();
        return true;
      }
      if (input.action === 'torch') {
        if (!p.gear.has('torch')) { say('You carry no torch.'); return false; }
        if (p.torchTurns > 0) { say('Your torch is already lit.'); return false; }
        if (p.torchOil <= 0) { say('Your torch has no oil left.'); return false; }
        p.torchOil -= 1;
        p.torchTurns = 20;
        say('You light the torch. Bats keep their distance.');
        afterPlayerAction();
        return true;
      }
      return false;
    },
  };

  markSeen();
  say(`Seed ${seed}. ${quest.def.verb}. Find the hermit — they know the way.`);
  say('Move: arrows / WASD / hjkl. . wait · e herbs · t torch · ? help.');
  return api;
}

export { COLOURS };
