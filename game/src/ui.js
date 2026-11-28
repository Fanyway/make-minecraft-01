// The HUD: the clock that is really a budget, the hotbar, the beacon counter, and the
// title / pause / end cards. It reads game state; it never changes it.
import { BLOCK, BLOCK_DEFS } from './world.js';
import { TILE } from './textures.js';

const GOAL = 9;
const DAY_START = 8;
const DUSK = 18;
const NIGHTFALL = 21.5;

function clockText(hours) {
  const wrapped = ((hours % 24) + 24) % 24;
  const h = Math.floor(wrapped);
  const m = Math.floor((wrapped - h) * 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function spanText(hours) {
  const mins = Math.max(0, Math.round(hours * 60));
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return h > 0 ? `${h}h ${String(m).padStart(2, '0')}m` : `${m}m`;
}

function phaseName(hours) {
  if (hours < 5.5) return 'NIGHT';
  if (hours < 8) return 'DAWN';
  if (hours < 12) return 'MORNING';
  if (hours < 17) return 'AFTERNOON';
  if (hours < 19.5) return 'DUSK';
  if (hours < NIGHTFALL) return 'LAST LIGHT';
  return 'NIGHTFALL';
}

export class UI {
  constructor(atlasCanvas, slots, handlers) {
    this.handlers = handlers;
    this.el = {
      hud: document.getElementById('hud'),
      clock: document.getElementById('clock'),
      phase: document.getElementById('phase'),
      dayFill: document.getElementById('dayline-fill'),
      dayLabel: document.getElementById('dayline-label'),
      mined: document.getElementById('mined'),
      sunstone: document.getElementById('sunstone'),
      goalCount: document.getElementById('goal-count'),
      goalFill: document.getElementById('goal-fill'),
      hotbar: document.getElementById('hotbar'),
      target: document.getElementById('target-name'),
      mineMeter: document.getElementById('mine-meter'),
      mineFill: document.getElementById('mine-fill'),
      toast: document.getElementById('toast'),
      timePop: document.getElementById('time-pop'),
      veil: document.getElementById('veil'),
      title: document.getElementById('title'),
      pause: document.getElementById('pause'),
      end: document.getElementById('end'),
      endEyebrow: document.getElementById('end-eyebrow'),
      endTitle: document.getElementById('end-title'),
      endLine: document.getElementById('end-line'),
      endStats: document.getElementById('end-stats'),
      loading: document.getElementById('loading'),
    };
    this.toastTimer = 0;
    this.lastToast = '';
    this.buildHotbar(atlasCanvas, slots);
  }

  buildHotbar(atlasCanvas, slots) {
    this.slots = slots;
    this.slotNodes = [];
    this.el.hotbar.innerHTML = '';
    slots.forEach((slot, index) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = `slot${slot.id === BLOCK.LIGHTSTONE ? ' ore' : ''}`;
      button.title = slot.name;
      const icon = document.createElement('canvas');
      icon.width = TILE;
      icon.height = TILE;
      const ctx = icon.getContext('2d');
      ctx.imageSmoothingEnabled = false;
      const tile = BLOCK_DEFS[slot.id].tiles[0];
      const sx = (tile % 4) * TILE;
      const sy = Math.floor(tile / 4) * TILE;
      ctx.drawImage(atlasCanvas, sx, sy, TILE, TILE, 0, 0, TILE, TILE);
      const key = document.createElement('span');
      key.className = 'key';
      key.textContent = String(index + 1);
      const count = document.createElement('span');
      count.className = 'count';
      button.append(icon, key, count);
      button.addEventListener('click', (event) => {
        event.stopPropagation();
        this.handlers.onSlot?.(index);
      });
      this.el.hotbar.append(button);
      this.slotNodes.push({ button, count });
    });
  }

  setSelected(index) {
    this.slotNodes.forEach((node, i) => node.button.classList.toggle('sel', i === index));
  }

  setInventory(slots, counts, selected, sunstone) {
    this.slots.forEach((slot, index) => {
      const node = this.slotNodes[index];
      const count = slot.id === BLOCK.LIGHTSTONE ? sunstone : counts[slot.id] ?? 0;
      node.count.textContent = count > 0 ? String(count) : '';
      node.button.classList.toggle('empty', count <= 0);
    });
    this.setSelected(selected);
  }

  setTime(hours, mined, sunstone, placed) {
    const clock = clockText(hours);
    if (this.el.clock.textContent !== clock) this.el.clock.textContent = clock;
    this.el.phase.textContent = phaseName(hours);
    const progress = Math.max(0, Math.min(1, (hours - DAY_START) / (NIGHTFALL - DAY_START)));
    this.el.dayFill.style.width = `${(progress * 100).toFixed(1)}%`;
    if (hours < DUSK) {
      this.el.dayLabel.textContent = `sunset in ${spanText(DUSK - hours)}`;
    } else if (hours < NIGHTFALL) {
      this.el.dayLabel.textContent = `nightfall in ${spanText(NIGHTFALL - hours)}`;
    } else {
      this.el.dayLabel.textContent = 'the night is here';
    }
    this.el.mined.textContent = String(mined);
    this.el.sunstone.textContent = String(sunstone);
    this.el.goalCount.textContent = `${placed} / ${GOAL}`;
    this.el.goalFill.style.width = `${Math.min(100, (placed / GOAL) * 100)}%`;
  }

  spendCost() {
    const pop = this.el.timePop;
    if (!pop) return;
    pop.classList.remove('pop');
    void pop.offsetWidth;
    pop.classList.add('pop');
  }

  setVeil(opacity) {
    this.el.veil.style.opacity = opacity.toFixed(3);
  }

  setTarget(name) {
    if (this.el.target.textContent !== name) this.el.target.textContent = name;
  }

  setMining(progress, active) {
    this.el.mineMeter.classList.toggle('on', active && progress > 0);
    this.el.mineFill.style.width = `${Math.max(0, Math.min(1, progress)) * 100}%`;
  }

  toast(text, ms = 2400) {
    this.el.toast.textContent = text;
    this.el.toast.classList.add('on');
    this.lastToast = text;
    this.toastTimer = ms / 1000;
  }

  tickToast(dt) {
    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) this.el.toast.classList.remove('on');
    }
  }

  showScreen(name) {
    this.el.title.classList.toggle('hidden', name !== 'title');
    this.el.pause.classList.toggle('hidden', name !== 'pause');
    this.el.end.classList.toggle('hidden', name !== 'end');
    this.el.hud.classList.toggle('hidden', name === 'title');
  }

  showEnd(win, stats) {
    this.el.endEyebrow.textContent = win ? 'nine stones, still burning' : 'the valley went dark';
    this.el.endTitle.textContent = win ? 'The beacon holds' : 'Nightfall';
    this.el.endLine.textContent = win
      ? 'Dawn finds your lightstone crown still warm. The valley spent a day for it, and the day was worth it.'
      : 'The sun ran out while you were still digging. The valley keeps what you found; try spending the light more carefully.';
    this.el.endStats.innerHTML = `
      <div>blocks mined<b>${stats.mined}</b></div>
      <div>sunstone<b>${stats.sunstone}</b></div>
      <div>beacon<b>${stats.placed} / 9</b></div>
      <div>clock<b>${clockText(stats.hours)}</b></div>`;
    this.showScreen('end');
  }

  ready() {
    this.el.loading.classList.add('done');
  }
}

export { GOAL, DUSK, NIGHTFALL, DAY_START };
