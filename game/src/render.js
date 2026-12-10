// render.js — one job: paint the game on a canvas in pure ASCII.
// The map (camera on the @), the HUD panel (seed, region, quest, clue, gear,
// minimap, log), the encounter banner, and the title / end / help screens.

import { BALANCE, COLOURS, ENEMY_DEFS, GEAR_DEFS, MAP, REGION_NAMES, TILE, VIEW } from './config.js';
import { regionAt } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_OVER = 'over';

const GLYPH_COLOUR = {
  [TILE.WALL]: COLOURS.wall,
  [TILE.FLOOR]: COLOURS.floor,
  [TILE.GRASS]: COLOURS.grass,
  [TILE.SCREE]: COLOURS.scree,
  [TILE.SNOW]: COLOURS.snow,
  [TILE.CHASM]: COLOURS.chasm,
  [TILE.ICE]: COLOURS.ice,
  [TILE.FOG]: COLOURS.fog,
  [TILE.TREE]: COLOURS.tree,
  [TILE.PEAK]: COLOURS.peak,
  [TILE.LEDGE]: COLOURS.ledge,
  [TILE.GATE]: COLOURS.gate,
  [TILE.STREAM]: COLOURS.stream,
  [TILE.START]: COLOURS.gate,
  [TILE.RELIC]: COLOURS.relic,
  [TILE.SHRINE]: COLOURS.shrine,
  [TILE.HERMIT]: COLOURS.hermit,
  [TILE.CLUE]: COLOURS.relic,
};

function wrap(text, width) {
  const words = text.split(' ');
  const lines = [];
  let cur = '';
  for (const w of words) {
    if ((cur + ' ' + w).trim().length > width) {
      lines.push(cur.trim());
      cur = w;
    } else {
      cur = `${cur} ${w}`;
    }
  }
  if (cur.trim()) lines.push(cur.trim());
  return lines;
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');

  function fit() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = canvas.clientWidth || 1280;
    const h = canvas.clientHeight || 480;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    // Pin the display size to the layout size: in a headless screenshot a
    // percentage height can resolve against the window instead of the
    // viewport and stretch the picture vertically.
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { w, h };
  }

  function text(str, x, y, colour, font, align = 'left') {
    ctx.fillStyle = colour;
    ctx.font = font;
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    ctx.fillText(str, x, y);
  }

  function bar(label, value, max, x, y, w, colour) {
    const filled = Math.round((value / max) * 20);
    const blocks = '█'.repeat(Math.max(0, filled)) + '░'.repeat(Math.max(0, 20 - filled));
    text(`${label} ${blocks} ${value}/${max}`, x, y, colour, '13px monospace');
    void w;
  }

  function drawMap(world) {
    const s = world.state;
    const p = s.player;
    const cell = VIEW.cell;
    const cols = VIEW.cols;
    const rows = VIEW.rows;
    const ox = 8;
    const oy = VIEW.topBar + 4;
    let camX = Math.max(0, Math.min(MAP.width - cols, p.x - Math.floor(cols / 2)));
    let camY = Math.max(0, Math.min(MAP.height - rows, p.y - Math.floor(rows / 2)));
    const sight = (() => {
      let v = BALANCE.sight;
      const region = regionAt(p.x, p.y);
      if (s.biomes[region] === 'dark' && !p.gear.has('lantern') && p.torchTurns <= 0) v = BALANCE.darkSight;
      if (s.phase === 'back') v = Math.max(3, v - 2);
      return v;
    })();

    ctx.fillStyle = COLOURS.bg;
    ctx.fillRect(ox - 4, oy - 4, cols * cell + 8, rows * cell + 8);
    for (let vy = 0; vy < rows; vy += 1) {
      for (let vx = 0; vx < cols; vx += 1) {
        const x = camX + vx;
        const y = camY + vy;
        if (x >= MAP.width || y >= MAP.height) continue;
        if (!s.seen[y][x]) continue;
        const inSight = Math.abs(x - p.x) + Math.abs(y - p.y) <= sight;
        const glyph = s.tiles[y][x];
        const colour = inSight ? (GLYPH_COLOUR[glyph] || COLOURS.floor) : COLOURS.faint;
        text(glyph, ox + vx * cell + cell / 2, oy + vy * cell + cell / 2, colour, '16px monospace', 'center');
      }
    }
    // Items on the ground.
    for (const item of s.items) {
      if (!s.seen[item.y][item.x]) continue;
      const vx = item.x - camX;
      const vy = item.y - camY;
      if (vx < 0 || vy < 0 || vx >= cols || vy >= rows) continue;
      const inSight = Math.abs(item.x - p.x) + Math.abs(item.y - p.y) <= sight;
      text(GEAR_DEFS[item.kind].glyph, ox + vx * cell + cell / 2, oy + vy * cell + cell / 2,
        inSight ? COLOURS.gear : COLOURS.faint, 'bold 16px monospace', 'center');
    }
    // The hermit.
    if (s.seen[s.hermit.y][s.hermit.x]) {
      const vx = s.hermit.x - camX;
      const vy = s.hermit.y - camY;
      if (vx >= 0 && vy >= 0 && vx < cols && vy < rows) {
        text(TILE.HERMIT, ox + vx * cell + cell / 2, oy + vy * cell + cell / 2, COLOURS.hermit, 'bold 16px monospace', 'center');
      }
    }
    // Enemies.
    for (const e of s.enemies) {
      if (!s.seen[e.y][e.x]) continue;
      const vx = e.x - camX;
      const vy = e.y - camY;
      if (vx < 0 || vy < 0 || vx >= cols || vy >= rows) continue;
      const inSight = Math.abs(e.x - p.x) + Math.abs(e.y - p.y) <= sight;
      const def = ENEMY_DEFS[e.type];
      text(def.glyph, ox + vx * cell + cell / 2, oy + vy * cell + cell / 2,
        inSight ? (e.type === 'beast' ? COLOURS.beast : COLOURS.enemy) : COLOURS.faint, 'bold 16px monospace', 'center');
    }
    // The adventurer.
    const pvx = p.x - camX;
    const pvy = p.y - camY;
    text('@', ox + pvx * cell + cell / 2, oy + pvy * cell + cell / 2, COLOURS.player, 'bold 18px monospace', 'center');
    return { ox, oy, cols, rows, cell };
  }

  function drawHud(world) {
    const s = world.state;
    const p = s.player;
    const x = VIEW.hudX;
    const w = VIEW.hudW;
    let y = VIEW.topBar + 2;
    ctx.strokeStyle = COLOURS.panelEdge;
    ctx.strokeRect(x - 8, y - 6, w, 440);
    ctx.fillStyle = COLOURS.panel;
    ctx.fillRect(x - 8, y - 6, w, 440);

    text('WHEN THE MOUNTAIN CALLS', x, y + 8, COLOURS.title, 'bold 14px monospace');
    y += 26;
    text(`SEED ${s.seed}  ·  TURN ${s.turn}  ·  ${s.phase === 'back' ? 'RETURN — THE PASS HAS CHANGED' : 'OUTWARD'}`, x, y, COLOURS.dim, '12px monospace');
    y += 20;
    const region = regionAt(p.x, p.y);
    text(`REGION ${region + 1}/9 — ${REGION_NAMES[region].toUpperCase()}`, x, y, COLOURS.text, 'bold 13px monospace');
    y += 18;
    text(`QUEST: ${s.quest.def.verb}`, x, y, COLOURS.good, '12px monospace');
    y += 16;
    const questState = s.questDone ? 'DONE — walk home to the trailhead <' : s.clueFound ? 'Follow the clue.' : 'Find the hermit (H) for the true clue.';
    text(questState, x, y, s.questDone ? COLOURS.good : COLOURS.warn, '12px monospace');
    y += 20;
    text('CLUE', x, y, COLOURS.dim, '11px monospace');
    y += 14;
    const clueLines = wrap(s.clueFound ? s.quest.clueText : '??? — no clue yet. The hermit knows the way.', 52);
    for (const line of clueLines.slice(0, 3)) {
      text(line, x, y, s.clueFound ? COLOURS.text : COLOURS.dim, '12px monospace');
      y += 15;
    }
    y += 6;
    text('GEAR', x, y, COLOURS.dim, '11px monospace');
    y += 14;
    const gearNames = [...p.gear].map((g) => GEAR_DEFS[g].name);
    if (p.herbs > 0) gearNames.push(`herbs x${p.herbs}`);
    if (p.torchOil > 0) gearNames.push(`torch oil x${p.torchOil}`);
    if (p.torchTurns > 0) gearNames.push(`torch LIT (${p.torchTurns})`);
    const gearText = gearNames.length > 0 ? gearNames.join(' · ') : 'empty hands — gear opens the way';
    for (const line of wrap(gearText, 52).slice(0, 2)) {
      text(line, x, y, gearNames.length > 0 ? COLOURS.gear : COLOURS.dim, '12px monospace');
      y += 15;
    }
    y += 7;
    bar('HP ', p.hp, p.maxHp, x, y, w, p.hp <= 5 ? COLOURS.bad : COLOURS.good);
    y += 18;
    bar('STM', p.stamina, BALANCE.staminaMax, x, y, w, COLOURS.text);
    y += 22;
    // Minimap of the nine regions.
    text('THE PASS — 9 REGIONS', x, y, COLOURS.dim, '11px monospace');
    y += 8;
    const cell = 26;
    for (let r = 0; r < 9; r += 1) {
      const mx = x + (r % 3) * (cell + 4);
      const my = y + Math.floor(r / 3) * (cell + 4);
      ctx.fillStyle = r === region ? '#2a2f1e' : COLOURS.panel;
      ctx.fillRect(mx, my, cell, cell);
      ctx.strokeStyle = r === region ? COLOURS.title : COLOURS.panelEdge;
      ctx.strokeRect(mx, my, cell, cell);
      const mark = r === region ? '@' : (s.clueFound && r === s.quest.objectiveRegion ? '!' : String(r + 1));
      text(mark, mx + cell / 2, my + cell / 2 + 1,
        r === region ? COLOURS.title : (s.visitedRegions.has(r) ? COLOURS.text : COLOURS.dim), 'bold 13px monospace', 'center');
    }
    y += 3 * (cell + 4) + 8;
    text('LOG', x, y, COLOURS.dim, '11px monospace');
    y += 14;
    // The last few log lines, one line each, cut short before the panel's foot.
    const lines = s.log.slice(-4);
    for (const line of lines) {
      if (y > 418) break;
      text(line.length > 50 ? line.slice(0, 49) + '…' : line, x, y, COLOURS.text, '12px monospace');
      y += 14;
    }
    text('Arrows/WASD/hjkl move · . wait · e herbs · t torch · ? help', x, 440, COLOURS.dim, '11px monospace');
    text('Original ASCII roguelike — no borrowed art, no borrowed code.', x, 456, COLOURS.faint, '11px monospace');
  }

  function drawEncounterBanner(world) {
    const s = world.state;
    const p = s.player;
    const foe = s.enemies.find((e) => Math.abs(e.x - p.x) + Math.abs(e.y - p.y) <= 1);
    if (!foe) return;
    const y = VIEW.topBar + 4 + VIEW.rows * VIEW.cell + 8;
    let advice = 'FIGHT: bump into it  ·  or step back through a gate.';
    if (foe.type === 'wight') advice = 'TACTICS: fight head-on, or LURE it onto a ledge (:) — it falls through.';
    if (foe.type === 'goat') advice = 'TACTICS: goats charge straight — sidestep so it slams into rock, stunned.';
    if (foe.type === 'bat') advice = 'TACTICS: bats fear fire — light a torch (t) and they flee.';
    if (foe.type === 'wolf') advice = 'TACTICS: wolves hunt in pairs — kill it fast, or retreat.';
    if (foe.type === 'beast') advice = 'TACTICS: it hits hard — fight at full HP, or lure it onto a ledge.';
    ctx.fillStyle = '#241a12';
    ctx.fillRect(4, y - 12, VIEW.cols * VIEW.cell + 8, 30);
    ctx.strokeStyle = COLOURS.warn;
    ctx.strokeRect(4, y - 12, VIEW.cols * VIEW.cell + 8, 30);
    let line = `ENCOUNTER: ${foe.name} (${foe.hp}/${foe.maxHp}) — ${advice}`;
    ctx.font = 'bold 12px monospace';
    const maxW = VIEW.cols * VIEW.cell - 8;
    while (ctx.measureText(line).width > maxW && line.length > 12) {
      line = line.slice(0, -4) + '…';
    }
    text(line, 12, y + 3, COLOURS.warn, 'bold 12px monospace');
  }

  function drawTitle(world) {
    const s = world.state;
    const { w, h } = fit();
    ctx.fillStyle = COLOURS.bg;
    ctx.fillRect(0, 0, w, h);
    const cx = w / 2;
    text('WHEN THE MOUNTAIN CALLS', cx, 110, COLOURS.title, 'bold 34px monospace', 'center');
    text('an ASCII roguelike  ·  nine regions  ·  one @  ·  one quest', cx, 148, COLOURS.dim, '15px monospace', 'center');
    text(`SEED ${s.seed} — ${s.quest.def.verb}`, cx, 190, COLOURS.good, 'bold 16px monospace', 'center');
    text('A true clue points the way. Gear opens the way. The pass changes behind you.', cx, 216, COLOURS.text, '14px monospace', 'center');
    text('Death ends the run — and the run reports its outcome.', cx, 238, COLOURS.text, '14px monospace', 'center');
    text('PRESS ENTER TO BEGIN', cx, 300, COLOURS.player, 'bold 18px monospace', 'center');
    text('Move: arrows / WASD / hjkl   ·   . wait   ·   e eat herbs   ·   t light torch   ·   ? help', cx, 340, COLOURS.dim, '13px monospace', 'center');
    text('Fight by bumping into things. Lure wights onto crumbling ledges (:). Sidestep charging goats.', cx, 364, COLOURS.dim, '13px monospace', 'center');
    text('Original work — ASCII only, no borrowed art, no borrowed code.', cx, 420, COLOURS.faint, '12px monospace', 'center');
  }

  function drawOver(world) {
    const s = world.state;
    const { w, h } = fit();
    ctx.fillStyle = 'rgba(8, 10, 14, 0.88)';
    ctx.fillRect(0, 0, w, h);
    const cx = w / 2;
    const victory = s.outcome === 'victory';
    text(victory ? 'THE MOUNTAIN LETS YOU GO' : 'YOU DIED', cx, 90,
      victory ? COLOURS.good : COLOURS.bad, 'bold 30px monospace', 'center');
    text(victory ? 'Quest done. You walked home.' : (s.cause || 'The mountain keeps you.'), cx, 130,
      COLOURS.text, '15px monospace', 'center');
    const rows = [
      `Outcome: ${victory ? 'VICTORY — ' + s.quest.def.verb : 'DEATH — ' + (s.cause || 'the pass')}`,
      `Quest: ${s.quest.def.verb} — ${s.questDone ? 'COMPLETE' : 'unfinished'}`,
      `Seed ${s.seed}  ·  Turns ${s.turn}  ·  Regions visited ${s.visitedRegions.size}/9  ·  Foes slain ${s.kills}`,
      `Gear found: ${s.gearFound}  ·  Clue ${s.clueFound ? 'found' : 'never found'}  ·  The pass ${s.changed ? 'changed behind you' : 'unchanged'}`,
    ];
    rows.forEach((line, i) => text(line, cx, 180 + i * 26, COLOURS.text, '14px monospace', 'center'));
    text('PRESS ENTER for a new mountain (new seed)  ·  R to retry this seed', cx, 320, COLOURS.player, 'bold 15px monospace', 'center');
  }

  function drawHelp(world) {
    const { w, h } = fit();
    ctx.fillStyle = 'rgba(8, 10, 14, 0.92)';
    ctx.fillRect(0, 0, w, h);
    const lines = [
      'HOW TO PLAY',
      '',
      'Move  arrows / WASD / hjkl — one key, one turn. Enemies move after you.',
      'Fight  bump into a foe. Attacks cost stamina; . waits and recovers it.',
      'Herbs  e eats herbs (+6 HP).   Torch  t lights it (bats flee, dark is lit).',
      '',
      'THE PASS — nine regions, joined by gates (+).',
      '  @ you      H hermit (the true clue)   * relic   & shrine   B the Beast',
      '  b bat — fears fire    g goat — charges straight, sidestep it into rock',
      '  w wight — slow and strong, lure it onto a crumbling ledge (:)',
      '  W wolf — hunts in pairs   ≈ chasm — needs rope   ░ curse-fog — needs ward-charm',
      '  ▒ deep snow — needs crampons   = ice — you slide on   < trailhead (home)',
      '',
      'Finish the quest, then walk home: the pass will have changed behind you.',
      'Death ends the run, and the run reports its outcome.',
      '',
      'Press ? to close this help.',
    ];
    lines.forEach((line, i) => {
      text(line, 120, 70 + i * 22, line === 'HOW TO PLAY' ? COLOURS.title : COLOURS.text,
        line === 'HOW TO PLAY' ? 'bold 18px monospace' : '14px monospace');
    });
    void world;
  }

  return {
    draw(world, screen, showHelp) {
      const { w, h } = fit();
      ctx.fillStyle = COLOURS.bg;
      ctx.fillRect(0, 0, w, h);
      if (screen === SCREEN_TITLE) {
        drawTitle(world);
        return;
      }
      const s = world.state;
      text('WHEN THE MOUNTAIN CALLS', 8, 16, COLOURS.title, 'bold 15px monospace');
      text(`seed ${s.seed} · turn ${s.turn}`, 560, 16, COLOURS.dim, '12px monospace');
      drawMap(world);
      drawHud(world);
      if (screen === SCREEN_PLAY) drawEncounterBanner(world);
      if (showHelp) drawHelp(world);
      if (screen === SCREEN_OVER) drawOver(world);
    },
  };
}
