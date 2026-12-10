// main.js — one job: boot the game and run its one loop.
// Input is read as keys, the world advances one turn per key, the renderer
// paints what is there. Screens: title, play, help (overlay), game over.
//
// ?seed=N fixes the pass. ?shot=start|encounter|return|end (with &seed=N)
// stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { createRandom } from './random.js';
import { createWorld } from './world.js';
import { createInput } from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
let world = createWorld(seed);
const renderer = createRenderer(canvas);

function announce(message) {
  status.textContent = message;
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world, scene.screen, false);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  let screen = SCREEN_TITLE;
  let showHelp = false;

  function startGame() {
    screen = SCREEN_PLAY;
    showHelp = false;
    announce(`Playing. ${world.state.quest.def.verb}. Seed ${world.state.seed}.`);
  }

  function newRun(newSeed) {
    world = createWorld(newSeed);
    screen = SCREEN_TITLE;
    showHelp = false;
    renderer.draw(world, screen, showHelp);
  }

  createInput((input) => {
    if (input.action === 'help') {
      if (screen === SCREEN_PLAY) {
        showHelp = !showHelp;
        renderer.draw(world, screen, showHelp);
      }
      return;
    }
    if (input.action === 'confirm') {
      if (screen === SCREEN_TITLE) startGame();
      else if (screen === SCREEN_OVER) newRun(Math.floor(Math.random() * 4294967296));
      return;
    }
    if (input.action === 'retry') {
      if (screen === SCREEN_OVER) newRun(world.state.seed);
      return;
    }
    if (screen !== SCREEN_PLAY || showHelp) return;
    if (input.dx !== undefined || input.action) {
      const before = world.state.log.length;
      world.act(input);
      if (world.state.over) {
        screen = SCREEN_OVER;
        announce(world.state.outcome === 'victory'
          ? `Victory. ${world.state.quest.def.verb} — done in ${world.state.turn} turns.`
          : `You died — ${world.state.cause || 'the mountain'}. ${world.state.turn} turns.`);
      } else if (world.state.log.length > before) {
        announce(world.state.log[world.state.log.length - 1]);
      }
      renderer.draw(world, screen, showHelp);
    }
  });

  announce('When the Mountain Calls. Press Enter to begin.');
  renderer.draw(world, screen, showHelp);
  void createRandom;
}

if (shot) runShot(shot);
else runGame();
