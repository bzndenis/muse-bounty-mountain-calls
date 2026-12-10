// input.js — one job: turn key presses into game actions.
// Arrows / WASD / hjkl move (one key, one turn), . waits, e eats herbs,
// t lights a torch, ? toggles help, Enter confirms, R retries the seed.

const MOVES = {
  ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0],
  w: [0, -1], s: [0, 1], a: [-1, 0], d: [1, 0],
  W: [0, -1], S: [0, 1], A: [-1, 0], D: [1, 0],
  k: [0, -1], j: [0, 1], h: [-1, 0], l: [1, 0],
  K: [0, -1], J: [0, 1], H: [-1, 0], L: [1, 0],
};

export function createInput(onAction) {
  function handler(event) {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    const key = event.key;
    if (MOVES[key]) {
      event.preventDefault();
      const [dx, dy] = MOVES[key];
      onAction({ dx, dy });
      return;
    }
    if (key === '.' || key === '5') {
      onAction({ action: 'wait' });
      return;
    }
    if (key === 'e' || key === 'E') {
      onAction({ action: 'herb' });
      return;
    }
    if (key === 't' || key === 'T') {
      onAction({ action: 'torch' });
      return;
    }
    if (key === '?') {
      onAction({ action: 'help' });
      return;
    }
    if (key === 'Enter') {
      onAction({ action: 'confirm' });
      return;
    }
    if (key === 'r' || key === 'R') {
      onAction({ action: 'retry' });
    }
  }
  window.addEventListener('keydown', handler);
  return { detach() { window.removeEventListener('keydown', handler); } };
}
