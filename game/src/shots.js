// shots.js — one job: stage the four screenshot scenes by playing the real
// rules forward from a fresh world with a deterministic autopilot, so each
// frame is what a short real game looks like and the same seed always
// gives the same frame. No teleports, no cheats: every move is a legal turn.

import { TILE } from './config.js';
import { SCREEN_OVER, SCREEN_PLAY } from './render.js';

/** One step toward the target: walk the BFS path, attack what blocks it, wait if stuck. */
function stepToward(world, tx, ty) {
  const s = world.state;
  const p = s.player;
  if (p.x === tx && p.y === ty) return true;
  const path = world.findPath(p.x, p.y, tx, ty, false, true)
    || world.findPath(p.x, p.y, tx, ty, true, true);
  if (path && path.length > 0) {
    const [nx, ny] = path[0];
    return world.act({ dx: Math.sign(nx - p.x), dy: Math.sign(ny - p.y) });
  }
  // No path: something stands in the way. Hit it if it is next to us, else wait for it.
  const foe = s.enemies.find((e) => Math.abs(e.x - p.x) + Math.abs(e.y - p.y) === 1);
  if (foe) {
    world.act({ dx: Math.sign(foe.x - p.x), dy: Math.sign(foe.y - p.y) });
    return true;
  }
  world.act({ action: 'wait' });
  return true;
}

/** Walk to a floor tile next to (x, y); returns false when it never gets there. */
function walkAdjacent(world, x, y, maxSteps) {
  const s = world.state;
  for (let i = 0; i < maxSteps; i += 1) {
    if (s.over) return true;
    if (Math.abs(s.player.x - x) + Math.abs(s.player.y - y) <= 1) return true;
    const spots = [];
    for (const d of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + d[0];
      const ny = y + d[1];
      if (s.tiles[ny] && s.tiles[ny][nx] !== TILE.WALL) spots.push([nx, ny]);
    }
    let moved = false;
    for (const [tx, ty] of spots) {
      const path = world.findPath(s.player.x, s.player.y, tx, ty, false, true);
      if (path) {
        stepToward(world, tx, ty);
        moved = true;
        break;
      }
    }
    if (!moved) stepToward(world, x, y);
  }
  return Math.abs(s.player.x - x) + Math.abs(s.player.y - y) <= 1;
}

/** Fight off whatever is standing next to the player, except `keep`. */
function clearAdjacent(world, keep) {
  const s = world.state;
  for (let i = 0; i < 12 && !s.over; i += 1) {
    const adj = s.enemies
      .filter((e) => e !== keep && Math.abs(e.x - s.player.x) + Math.abs(e.y - s.player.y) === 1)
      .sort((a, b) => a.hp - b.hp);
    if (adj.length === 0) return;
    world.act({ dx: Math.sign(adj[0].x - s.player.x), dy: Math.sign(adj[0].y - s.player.y) });
  }
}

/** Walk onto the nearest item of `kind`, if the pass allows it. */
function fetchGear(world, kind, maxSteps) {
  const s = world.state;
  const item = s.items
    .filter((i) => i.kind === kind)
    .sort((a, b) => (Math.abs(a.x - s.player.x) + Math.abs(a.y - s.player.y)) - (Math.abs(b.x - s.player.x) + Math.abs(b.y - s.player.y)))[0];
  if (!item) return;
  for (let i = 0; i < maxSteps && !s.over; i += 1) {
    if (!s.items.includes(item)) return;
    if (s.player.x === item.x && s.player.y === item.y) return;
    stepToward(world, item.x, item.y);
  }
}

/** Heal when hurt and herbs are in hand. */
function healIfNeeded(world) {
  const s = world.state;
  if (s.player.hp <= 8 && s.player.herbs > 0) world.act({ action: 'herb' });
}

/**
 * Play the whole run: hermit, then every gear that can be reached, then the
 * objective, then home. Returns the screen the game is on when it stops.
 */
export function autopilotRun(world, maxTurns) {
  const s = world.state;
  const skippedItems = new Map();
  let turns = 0;
  let lastPos = null;
  let stuckTurns = 0;
  let retreatStreak = 0;
  while (!s.over && turns < maxTurns) {
    turns += 1;
    healIfNeeded(world);
    if (s.over) break;
    const p = s.player;
    // A run that stops moving has hit a dead end: forget what was skipped and retry.
    const posKey = `${p.x},${p.y}`;
    if (posKey === lastPos) stuckTurns += 1;
    else { stuckTurns = 0; lastPos = posKey; }
    if (stuckTurns > 40) {
      skippedItems.clear();
      stuckTurns = 0;
    }
    // Never take a free hit: an adjacent foe gets fought first — unless the
    // adventurer is nearly dead and the foe is strong, then step away.
    const adjacent = s.enemies
      .filter((e) => Math.abs(e.x - p.x) + Math.abs(e.y - p.y) === 1)
      .sort((a, b) => a.hp - b.hp);
    if (adjacent.length > 0 && !(s.questDone && p.x === s.start.x && p.y === s.start.y)) {
      const foe = adjacent[0];
      if (foe.type === 'bat' && p.gear.has('torch') && p.torchOil > 0 && p.torchTurns <= 0) {
        world.act({ action: 'torch' });
        retreatStreak = 0;
        continue;
      }
      // Step away from a strong foe when nearly dead — but never from the
      // quest's Beast, which has to be fought, and never forever: after three
      // retreats in a row, stand and fight.
      if (p.hp <= 6 && foe.type !== 'beast' && retreatStreak < 3
        && (foe.type === 'wight' || foe.type === 'wolf')) {
        const away = [[1, 0], [-1, 0], [0, 1], [0, -1]]
          .map((d) => ({ dx: d[0], dy: d[1], x: p.x + d[0], y: p.y + d[1] }))
          .filter((o) => world.walkable(o.x, o.y) && !world.enemyAt(o.x, o.y))
          .sort((a, b) => (Math.abs(b.x - foe.x) + Math.abs(b.y - foe.y)) - (Math.abs(a.x - foe.x) + Math.abs(a.y - foe.y)));
        if (away.length > 0 && (Math.abs(away[0].x - foe.x) + Math.abs(away[0].y - foe.y)) > 1) {
          world.act({ dx: away[0].dx, dy: away[0].dy });
          retreatStreak += 1;
          continue;
        }
      }
      world.act({ dx: Math.sign(foe.x - p.x), dy: Math.sign(foe.y - p.y) });
      retreatStreak = 0;
      continue;
    }
    let target = null;
    if (!s.clueFound) {
      target = { x: s.hermit.x, y: s.hermit.y, adjacent: true, label: 'hermit' };
    } else if (!s.questDone) {
      const remaining = s.items.filter((i) => !(skippedItems.get(i) > 25));
      if (remaining.length > 0) {
        remaining.sort((a, b) => (Math.abs(a.x - p.x) + Math.abs(a.y - p.y)) - (Math.abs(b.x - p.x) + Math.abs(b.y - p.y)));
        const item = remaining[0];
        if (world.findPath(p.x, p.y, item.x, item.y, true, true)) {
          target = { x: item.x, y: item.y, adjacent: false, label: 'gear', item };
        } else {
          skippedItems.set(item, (skippedItems.get(item) || 0) + 1);
          world.act({ action: 'wait' });
          continue;
        }
      } else if (s.quest.kind === 'beast') {
        const beast = s.enemies.find((e) => e.type === 'beast');
        if (beast) target = { x: beast.x, y: beast.y, adjacent: true, label: 'beast' };
      } else {
        target = { x: s.objective.x, y: s.objective.y, adjacent: false, label: 'objective' };
      }
    } else {
      target = { x: s.start.x, y: s.start.y, adjacent: false, label: 'home' };
    }
    if (!target) break;
    if (target.adjacent) {
      if (Math.abs(p.x - target.x) + Math.abs(p.y - target.y) <= 1) {
        if (target.label === 'beast') {
          const beast = s.enemies.find((e) => e.type === 'beast');
          if (beast) world.act({ dx: Math.sign(beast.x - p.x), dy: Math.sign(beast.y - p.y) });
          else break;
        } else if (target.label === 'hermit') {
          const dx = target.x !== p.x ? Math.sign(target.x - p.x) : 0;
          const dy = dx === 0 ? Math.sign(target.y - p.y) : 0;
          world.act({ dx, dy });
        } else {
          world.act({ action: 'wait' });
        }
      } else {
        walkAdjacent(world, target.x, target.y, 1);
      }
    } else {
      stepToward(world, target.x, target.y);
    }
  }
  return s.over ? SCREEN_OVER : SCREEN_PLAY;
}

/**
 * Set `world` to the named scene and return the screen to draw over it.
 * start: the fresh pass, turn 0. encounter: face to face with a wight by a
 * ledge (or a goat), the tactical choice on screen. return: the quest done,
 * partway home through the changed pass. end: the run's outcome.
 */
export function stageShot(name, world) {
  const s = world.state;
  if (name === 'encounter') {
    // First find the hermit, so the HUD shows the true clue; then take a
    // torch, so the fire option is real; then face a wight standing near a
    // crumbling ledge: the lure is the tactic.
    walkAdjacent(world, s.hermit.x, s.hermit.y, 300);
    fetchGear(world, 'torch', 250);
    const wights = s.enemies.filter((e) => e.type === 'wight');
    let foe = null;
    for (const w of wights) {
      for (let dy = -2; dy <= 2; dy += 1) {
        for (let dx = -2; dx <= 2; dx += 1) {
          if (s.tiles[w.y + dy] && s.tiles[w.y + dy][w.x + dx] === TILE.LEDGE) foe = w;
        }
      }
      if (foe) break;
    }
    if (!foe) foe = wights[0] || s.enemies.find((e) => e.type === 'goat') || s.enemies[0];
    if (foe) {
      // Bats crowd the walk: clear them off, then close with the wight.
      for (let attempt = 0; attempt < 3 && !s.over; attempt += 1) {
        walkAdjacent(world, foe.x, foe.y, 400);
        if (Math.abs(s.player.x - foe.x) + Math.abs(s.player.y - foe.y) <= 1) break;
        clearAdjacent(world, foe);
      }
    }
    return { screen: s.over ? SCREEN_OVER : SCREEN_PLAY };
  }
  if (name === 'return') {
    // Play in slices until the quest is done, then walk partway home: the
    // frame must show the changed pass mid-journey, not the victory screen.
    for (let i = 0; i < 80 && !s.over && !s.questDone; i += 1) autopilotRun(world, 25);
    if (s.over) return { screen: SCREEN_OVER };
    for (let i = 0; i < 15 && !s.over; i += 1) stepToward(world, s.start.x, s.start.y);
    return { screen: s.over ? SCREEN_OVER : SCREEN_PLAY };
  }
  if (name === 'end') {
    autopilotRun(world, 2500);
    return { screen: s.over ? SCREEN_OVER : SCREEN_PLAY };
  }
  return { screen: SCREEN_PLAY };
}
