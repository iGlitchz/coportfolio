const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const visuals = new Map();
const visible = new Set();
let frame = 0;

function noise(index) {
  const value = Math.sin(index * 78.233 + 19.19) * 43758.5453;
  return value - Math.floor(value);
}

function headScene(ctx) {
  const silhouette = new Path2D('M612 341 C555 327 522 310 519 276 C516 244 548 219 572 183 C597 145 592 101 562 68 C530 33 481 25 433 29 C365 34 320 63 302 107 C294 127 293 149 286 165 L257 197 C253 203 257 212 268 214 L282 218 L280 235 L287 242 L286 251 C284 257 290 264 301 266 L323 270 C320 297 335 308 357 310 L392 308 C404 341 396 362 366 385 L614 385 Z');
  const points = [];
  for (let i = 0; i < 5700; i += 1) {
    const x = 245 + noise(i * 3) * 380;
    const y = 20 + noise(i * 3 + 1) * 368;
    if (ctx.isPointInPath(silhouette, x, y)) points.push([x, y, noise(i * 3 + 2)]);
  }

  return time => {
    ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    ctx.save();
    if (ctx.canvas.width === 640) ctx.translate(-140, -7);
    ctx.strokeStyle = '#555';
    ctx.stroke(silhouette);
    for (const [x, y, seed] of points) {
      const light = .15 + seed * .24 + Math.sin(x * .031 + y * .024 + time) * .1;
      ctx.fillStyle = `rgba(235,235,235,${light})`;
      ctx.fillRect(x, y, .7 + seed * 1.3, .7 + seed * 1.3);
    }
    ctx.strokeStyle = '#ff8153';
    ctx.setLineDash([3, 6]);
    for (const radius of [8, 23, 38]) {
      ctx.beginPath();
      ctx.arc(478, 215, radius + Math.sin(time) * 2.2, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.moveTo(503, 215);
    ctx.lineTo(566, 215);
    ctx.stroke();
    ctx.restore();
  };
}

for (const canvas of document.querySelectorAll('canvas[data-points="head"]')) {
  const context = canvas.getContext('2d');
  if (!context) continue;
  const draw = headScene(context);
  visuals.set(canvas, draw);
  draw(0);
}

for (const figure of document.querySelectorAll('[data-signal]')) {
  const path = figure.querySelector('.signal-line');
  const options = figure.querySelector('.signal-options');
  const description = figure.querySelector('[data-band-description]');
  const cues = figure.querySelector('.signal-cues');
  const cueNote = figure.querySelector('.signal-cue-note');
  let activeBand = 0;
  let cycles = options ? 2 : 9;
  const draw = time => {
    const coordinates = [];
    for (let x = 0; x <= 720; x += 3) {
      const phase = x / 720 * cycles * Math.PI * 2;
      const y = 84 + 29 * Math.sin(phase + time) + 6 * Math.cos(phase * 2.2 - time);
      coordinates.push(`${x},${y.toFixed(1)}`);
    }
    path.setAttribute('d', `M${coordinates.join(' L')}`);
    if (activeBand === 2 && cues) {
      const positions = [2, 5, 8].map(cycle => (cycle + .75 - time / (2 * Math.PI)) * 720 / cycles);
      cues.firstElementChild.setAttribute('d', positions.filter(x => x > 0 && x < 720).map(x => `M${x.toFixed(1)} 26v110`).join(' '));
    }
  };
  if (options) {
    options.hidden = false;
    options.addEventListener('change', event => {
      const input = event.target;
      activeBand = Number(input.value);
      cycles = [2, 6, 10, 19][activeBand];
      cues?.toggleAttribute('hidden', activeBand !== 2);
      cueNote?.toggleAttribute('hidden', activeBand !== 2);
      description.textContent = `${input.labels[0].textContent.trim()}. ${input.dataset.description}`;
      draw(0);
    });
  }
  visuals.set(figure, draw);
  draw(0);
}

function tick(now) {
  frame = 0;
  for (const element of visible) visuals.get(element)(now * .0015);
  syncMotion();
}

function syncMotion() {
  const animate = visible.size > 0 && !reducedMotion.matches && !document.hidden;
  if (animate && !frame) frame = requestAnimationFrame(tick);
  if (!animate && frame) {
    cancelAnimationFrame(frame);
    frame = 0;
  }
}

const observer = new IntersectionObserver(entries => {
  for (const entry of entries) {
    if (entry.isIntersecting) visible.add(entry.target);
    else visible.delete(entry.target);
  }
  syncMotion();
});
for (const element of visuals.keys()) observer.observe(element);
document.addEventListener('visibilitychange', syncMotion);
reducedMotion.addEventListener('change', () => {
  if (reducedMotion.matches) for (const draw of visuals.values()) draw(0);
  syncMotion();
});

for (const demo of document.querySelectorAll('[data-rocking-demo]')) {
  const bed = demo.querySelector('[data-rocking-bed]');
  const render = bed.querySelector('img');
  const minutes = demo.querySelector('[data-rocking-minutes]');
  const status = demo.querySelector('[data-rocking-status]');
  let progress = 0;
  let direction = 1;
  let drag;
  let suppressClick = false;
  let bounce;
  bed.disabled = false;

  function rock(amount) {
    progress = Math.min(19, progress + amount);
    minutes.textContent = String(33 - Math.floor(progress));
  }

  function announce() {
    status.textContent = 'Example time to fall asleep: ' + minutes.textContent + ' minutes.';
  }

  bed.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0) return;
    suppressClick = false;
    bounce?.cancel();
    drag = {id:event.pointerId, start:event.clientX, last:event.clientX, moved:false};
    bed.setPointerCapture(event.pointerId);
  });
  bed.addEventListener('pointermove', event => {
    if (event.pointerId !== drag?.id) return;
    const offset = event.clientX - drag.start;
    if (!drag.moved && Math.abs(offset) < 7) return;
    drag.moved = true;
    bed.classList.add('is-rocking');
    bed.style.setProperty('--bed-tilt', Math.max(-8, Math.min(8, offset / 10)) + 'deg');
    rock(Math.abs(event.clientX - drag.last) / 36);
    drag.last = event.clientX;
  });
  function release(event) {
    if (event.pointerId !== drag?.id) return;
    suppressClick = drag.moved;
    drag = undefined;
    bed.classList.remove('is-rocking');
    bed.style.removeProperty('--bed-tilt');
    if (suppressClick) announce();
  }
  bed.addEventListener('pointerup', release);
  bed.addEventListener('pointercancel', release);
  bed.addEventListener('lostpointercapture', release);
  bed.addEventListener('click', event => {
    if (event.detail && suppressClick) return;
    rock(2);
    announce();
    if (reducedMotion.matches) return;
    direction *= -1;
    bounce?.cancel();
    bounce = render.animate([
      {transform:'rotate(0deg)'},
      {transform:'rotate(' + direction * 8 + 'deg)', offset:.30},
      {transform:'rotate(' + direction * -4 + 'deg)', offset:.67},
      {transform:'rotate(0deg)'},
    ], {duration:620, easing:'ease-in-out'});
  });
}
