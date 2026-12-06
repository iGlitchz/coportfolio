const exit = document.querySelector('[data-spice-return]');
if (exit) {
  exit.addEventListener('click', event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || !document.referrer || history.length < 2) return;
    const previous = new URL(document.referrer);
    if (previous.origin !== location.origin || !/^\/myspice\/(?:index\.html|interaction\.html)?$/.test(previous.pathname)) return;
    event.preventDefault();
    history.back();
  });
}

const stage = document.querySelector('[data-spice-stage]');
const canvas = stage?.querySelector('[data-spice-canvas]');
const context = canvas?.getContext('2d');
if (context) {
  const bank = stage.querySelector('.spice-bank');
  const tubes = [...bank.querySelectorAll('[data-spice]')];
  const tubeIndexes = new Map(tubes.map((tube, index) => [tube, index]));
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const shapes = ['flake', 'rock', 'seed', 'round', 'flake', 'rock', 'root', 'leaf', 'leaf', 'pepper', 'root', 'round', 'flake', 'leaf', 'rock', 'salt'];
  const outlines = {
    flake: new Path2D('M-16 0Q-14-4-10-7L-5-12Q-2-15 0-10L5-8Q11-9 14-4Q18-1 14 3L9 6Q7 12 3 10L-4 8Q-11 10-12 5Z'),
    rock: new Path2D('M-14-4Q-17-9-10-11Q-5-15 0-13Q7-15 11-9Q17-7 16-1Q17 5 11 8Q9 14 4 13Q-1 15-6 11Q-13 10-15 5Q-18 2-14-4Z'),
    seed: new Path2D('M-17 1C-11-8-4-11 5-8Q14-7 17-3C15 1 7 8 0 8Q-11 8-17 1Z'),
    round: new Path2D('M-15-1C-15-9-9-14-2-15C7-16 13-11 15-5C17 3 13 11 6 14C-2 17-12 13-14 7Q-16 2-15-1Z'),
    root: new Path2D('M-16 0Q-14-5-9-9Q-7-12-2-12Q3-15 7-10Q12-11 14-6Q18-3 15 1Q14 6 9 7Q7 12 1 10Q-2 13-7 9Q-13 10-14 5Z'),
    leaf: new Path2D('M-16 6C-13 1-15-3-9-6Q-8-9-4-8Q-1-13 5-10Q9-12 17-10Q14-5 13-1Q12 3 7 3Q6 9 1 8Q-3 12-8 9Z'),
    pepper: new Path2D('M-15-4C-15-10-11-13-6-13Q-2-17 3-14Q10-16 12-9Q17-6 15 0Q18 7 11 10Q8 16 1 14Q-5 17-9 12Q-16 10-15 4Q-18 0-15-4Z'),
    salt: new Path2D('M-16-2L-10-12L3-15L15-8L17 4L8 14L-4 11L-13 7Z'),
  };
  const surfaceLines = {
    leaf: new Path2D('M-14 6Q-1 1 14-8M-7 3L-9-3M-3 1L-3-6M1-1L2 5M6-4L7-8M8-5L11-1'),
    seed: new Path2D('M-14 1Q-4-8 13-3M-14 1Q-3-2 13-3M-13 2Q1 6 13-3'),
    round: new Path2D('M-8-11C-4-8-5-3-2-1S2 5 1 12M1-13Q7-11 8-6M-10 2Q-7 4-7 9'),
    pepper: new Path2D('M-10-10Q-6-8-7-3T-10 6M-2-12Q3-10 3-6T8-1M-5 0Q0-2 3 3T2 11M8 3Q6 6 9 10'),
    salt: new Path2D('M-10-12L-3-4L3-15M-3-4L15-8M-3-4L1 4L-4 11M1 4L17 4M1 4L8 14'),
  };
  const spritePixels = 104;
  const orientations = 12;
  const palettes = tubes.map(tube => {
    const channels = tube.dataset.spice.slice(1).match(/../g).map(value => parseInt(value, 16));
    return [.42, .71, 1, 1.48].map(light => 'rgb(' + channels.map(value => Math.min(255, Math.round(value * light))).join(',') + ')');
  });
  const grains = [];
  const jets = [];
  const sprites = new Map();
  const cellSize = 52;
  const neighbors = new Int16Array(500);
  let cells = new Int16Array(0);
  let columns = 0;
  let rows = 0;
  let width = 0;
  let height = 0;
  let floor = 0;
  let limit = 0;
  let frame = 0;
  let last = 0;
  let lag = 0;
  let settleBy = 0;
  let pointer;
  let lastStir = 0;
  let held;
  let lastReleasedTube;
  let lastReleaseWasDrag = false;
  let lastReleaseTime = 0;

  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

  function resize() {
    const previousWidth = width;
    const previousFloor = floor;
    const ratio = Math.min(devicePixelRatio, 1.5);
    const bounds = canvas.getBoundingClientRect();
    width = bounds.width;
    height = bounds.height;
    floor = bank.querySelector('.spice-tube').getBoundingClientRect().top - bounds.top - 4;
    if (width < 1 || floor < 1) return;
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    columns = Math.ceil(width / cellSize);
    rows = Math.ceil(floor / cellSize);
    cells = new Int16Array(columns * rows);
    limit = Math.round(clamp(width * .26, 135, 390));
    if (grains.length > limit) grains.splice(0, grains.length - limit);
    if (previousWidth > 0) {
      jets.length = 0;
      for (const grain of grains) {
        grain.x *= width / previousWidth;
        grain.y += floor - previousFloor;
        contain(grain);
      }
    }
    draw();
  }

  function spriteFor(grain) {
    const turn = Math.PI * 2;
    const orientation = (Math.round(grain.angle * orientations / turn) % orientations + orientations) % orientations;
    const key = grain.index * orientations + orientation;
    if (sprites.has(key)) return sprites.get(key);
    const sprite = document.createElement('canvas');
    sprite.width = sprite.height = spritePixels;
    const paint = sprite.getContext('2d');
    const [shadow, low, color, shine] = palettes[grain.index];
    const shape = shapes[grain.index];
    const angle = orientation * turn / orientations;
    const contour = new Path2D();
    contour.addPath(outlines[shape], new DOMMatrix().rotate(angle * 180 / Math.PI));
    paint.translate(spritePixels / 2, spritePixels / 2);
    paint.scale(spritePixels / 42, spritePixels / 42);

    const light = paint.createRadialGradient(-6, -8, .7, 2, 3, 21);
    light.addColorStop(0, shine);
    light.addColorStop(.34, color);
    light.addColorStop(.71, low);
    light.addColorStop(1, shadow);
    paint.fillStyle = light;
    paint.strokeStyle = shadow;
    paint.lineWidth = .7;
    paint.fill(contour);
    paint.stroke(contour);
    paint.clip(contour);
    paint.rotate(angle);
    if (surfaceLines[shape]) {
      paint.lineCap = 'round';
      paint.strokeStyle = shape === 'salt' ? shine : shadow;
      paint.globalAlpha = shape === 'salt' ? .52 : .40;
      paint.lineWidth = shape === 'pepper' ? .52 : .7;
      paint.stroke(surfaceLines[shape]);
    }
    for (let speck = 0; speck < 12; speck++) {
      const x = ((speck * 13 + grain.index * 7) % 29) - 14;
      const y = ((speck * 17 + grain.index * 11) % 25) - 12;
      paint.beginPath();
      paint.ellipse(x, y, .27 + (speck % 4) * .16, .21 + (speck % 3) * .13, .5, 0, turn);
      paint.fillStyle = speck % 3 ? shadow : shine;
      paint.globalAlpha = .11 + (speck % 4) * .045;
      paint.fill();
    }
    sprites.set(key, sprite);
    return sprite;
  }

  function draw() {
    context.clearRect(0, 0, Math.ceil(width) + 1, Math.ceil(floor) + 1);
    context.save();
    context.beginPath();
    context.rect(0, 0, width, floor);
    context.clip();
    for (const grain of grains) {
      const size = grain.radius * 2.45;
      context.drawImage(spriteFor(grain), grain.x - size / 2, grain.y - size / 2, size, size);
    }
    context.restore();
  }

  function contain(grain) {
    const { radius } = grain;
    if (grain.x < radius || grain.x > width - radius) {
      if ((grain.x < radius && grain.vx < 0) || (grain.x > width - radius && grain.vx > 0)) grain.vx *= -.35;
      grain.x = clamp(grain.x, radius, width - radius);
    }
    if (grain.y > floor - radius) {
      grain.y = floor - radius;
      if (grain.vy > 0) grain.vy = grain.vy > 1.4 ? grain.vy * -.28 : 0;
      grain.vx *= .86;
      grain.spin *= .84;
    } else if (grain.y < radius) {
      grain.y = radius;
      if (grain.vy < 0) grain.vy *= -.35;
    }
  }

  function collide(a, b) {
    const dx = a.x - b.x;
    const dy = a.y - b.y;
    const spacing = a.radius + b.radius;
    const squared = dx * dx + dy * dy;
    if (squared >= spacing * spacing) return;
    const distance = Math.sqrt(squared);
    const nx = distance > .001 ? dx / distance : 1;
    const ny = distance > .001 ? dy / distance : 0;
    const inverseA = 1 / (a.radius * a.radius);
    const inverseB = 1 / (b.radius * b.radius);
    const weight = inverseA / (inverseA + inverseB);
    const offset = Math.max(0, spacing - distance - .35) * .84;
    a.x += nx * offset * weight;
    a.y += ny * offset * weight;
    b.x -= nx * offset * (1 - weight);
    b.y -= ny * offset * (1 - weight);
    const closing = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
    if (closing < 0) {
      const impulse = closing * (closing < -3.5 ? 1.18 : 1);
      a.vx -= nx * impulse * weight;
      a.vy -= ny * impulse * weight;
      b.vx += nx * impulse * (1 - weight);
      b.vy += ny * impulse * (1 - weight);
    }
  }

  function solveContacts() {
    cells.fill(-1);
    for (let index = 0; index < grains.length; index++) {
      const grain = grains[index];
      const cx = clamp(Math.floor(grain.x / cellSize), 0, columns - 1);
      const cy = clamp(Math.floor(grain.y / cellSize), 0, rows - 1);
      for (let y = Math.max(0, cy - 1); y <= Math.min(rows - 1, cy + 1); y++) {
        const row = y * columns;
        for (let x = Math.max(0, cx - 1); x <= Math.min(columns - 1, cx + 1); x++) {
          for (let other = cells[row + x]; other !== -1; other = neighbors[other]) collide(grain, grains[other]);
        }
      }
      const key = cy * columns + cx;
      neighbors[index] = cells[key];
      cells[key] = index;
      contain(grain);
    }
  }

  function emit(jet) {
    const radius = width < 660 ? 10.5 + Math.random() * 8.5 : 14 + Math.random() * 9.5;
    if (grains.length >= limit) grains.shift();
    grains.push({
      index: jet.index, radius, x: jet.x + (Math.random() - .5) * jet.spread,
      y: floor - radius - 2, angle: Math.random() * Math.PI * 2,
      vx: (Math.random() - .5) * 21,
      vy: -(13 + Math.random() * 18) * Math.sqrt(clamp(floor / 550, .42, 1.4)),
      spin: (Math.random() - .5) * .24,
    });
    jet.remaining--;
  }

  function advanceStep() {
    for (const jet of jets) {
      if (jet.remaining > 0) emit(jet);
    }
    for (let i = jets.length - 1; i >= 0; i--) {
      if (!jets[i].remaining) jets.splice(i, 1);
    }
    for (let pass = 0; pass < 2; pass++) {
      for (const grain of grains) {
        grain.vy += .35;
        grain.x += grain.vx * .5;
        grain.y += grain.vy * .5;
        grain.vx *= .992;
        grain.angle += grain.spin * .5;
        grain.spin *= .992;
        contain(grain);
      }
      solveContacts();
      solveContacts();
    }
  }

  function wake(duration) {
    settleBy = Math.max(settleBy, performance.now() + duration);
    if (!frame && !document.hidden) frame = requestAnimationFrame(animate);
  }

  function animate(now) {
    frame = 0;
    if (held?.tube && now >= held.repeatAt) {
      fireTube(held.tube);
      held.repeatAt = now + 135;
    }
    lag += last ? Math.min(now - last, 33.4) : 16.7;
    last = now;
    if (lag >= 16.6) {
      do {
        advanceStep();
        lag -= 16.6;
      } while (lag >= 16.6);
      draw();
    }
    if (now < settleBy || jets.length || held?.tube) {
      if (!frame) frame = requestAnimationFrame(animate);
    } else {
      last = 0;
      lag = 0;
    }
  }

  function disturb(event) {
    if (reduced.matches || event.target.closest('button')) { pointer = undefined; return; }
    const bounds = canvas.getBoundingClientRect();
    const next = { x: event.clientX - bounds.left, y: event.clientY - bounds.top };
    const dx = pointer ? next.x - pointer.x : 0;
    const dy = pointer ? next.y - pointer.y : 0;
    pointer = next;
    if (dx * dx + dy * dy < 9 || next.y >= floor || event.timeStamp - lastStir < 19) return;
    lastStir = event.timeStamp;
    let stirred = false;
    for (const grain of grains) {
      const across = grain.x - next.x;
      const vertical = grain.y - next.y;
      const distance = across * across + vertical * vertical;
      if (distance >= 60 * 60) continue;
      const strength = 1 - distance / (60 * 60);
      grain.vx = clamp(grain.vx + (dx * .18 + across * .055) * strength, -13, 13);
      grain.vy = clamp(grain.vy + (dy * .08 - 6) * strength, -14, 14);
      grain.spin += dx * .003 * strength;
      stirred = true;
    }
    if (stirred) wake(3400);
  }

  function scatterAt(x, y) {
    if (!grains.length || y >= floor) return;
    const reach = clamp(Math.min(width, floor) * .31, 100, 230);
    for (const grain of grains) {
      const dx = grain.x - x;
      const dy = grain.y - y;
      const distance = Math.hypot(dx, dy);
      const strength = 26 / (1 + (distance / reach) ** 2);
      const awayX = distance > 1 ? dx / distance : Math.cos(grain.angle);
      const awayY = distance > 1 ? dy / distance : Math.sin(grain.angle);
      const lift = grain.y >= floor - grain.radius - 3
        ? Math.min(awayY - .15, -.22) : awayY;
      grain.vx = clamp(grain.vx + awayX * strength, -25, 25);
      grain.vy = clamp(grain.vy + lift * strength, -29, 23);
      grain.spin += awayX * strength * .006;
    }
    if (reduced.matches) {
      for (let step = 0; step < 80; step++) advanceStep();
      draw();
    } else wake(4200);
  }

  function fireTube(tube) {
    const index = tubeIndexes.get(tube);
    const barrel = tube.querySelector('.spice-tube').getBoundingClientRect();
    const x = barrel.left + barrel.width / 2 - canvas.getBoundingClientRect().left;
    const spread = Math.max(14, barrel.width * .6);
    const shove = spread + 33;
    for (const grain of grains) {
      const offset = grain.x - x;
      const reach = 1 - Math.abs(offset) / shove;
      if (reach <= 0 || floor - grain.y > 118) continue;
      const direction = Math.sign(offset) || (Math.random() < .5 ? -1 : 1);
      grain.vx = clamp(grain.vx + direction * 9 * reach, -15, 15);
      grain.vy = Math.min(grain.vy, -6 * reach);
    }
    const remaining = width < 660 ? 14 : 18;
    const queued = jets.find(jet => jet.index === index);
    if (queued) {
      queued.x = x;
      queued.remaining = Math.min(remaining + 6, queued.remaining + 9);
    } else jets.push({ index, x, spread, remaining });
    if (reduced.matches) {
      for (let step = 0; step < 145; step++) advanceStep();
      draw();
    } else wake(5600);
  }

  function aimHeldTube(x, y) {
    const target = document.elementFromPoint(x, y)?.closest('[data-spice]');
    const tube = tubeIndexes.has(target) ? target : undefined;
    if (tube === held.tube) return;
    held.tube?.classList.remove('is-firing');
    held.tube = tube;
    if (!tube) return;
    tube.classList.add('is-firing');
    fireTube(tube);
    held.repeatAt = performance.now() + 135;
  }

  function finishHold() {
    if (!held) return;
    lastReleasedTube = held.tube;
    lastReleaseWasDrag = held.moved;
    lastReleaseTime = performance.now();
    held.tube?.classList.remove('is-firing');
    held = undefined;
  }

  stage.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0 || event.pointerType === 'touch' ||
        reduced.matches || event.target.closest('.spice-tools')) return;
    held = { id: event.pointerId, x: event.clientX, y: event.clientY, travel: 0, moved: false };
    aimHeldTube(held.x, held.y);
  });
  window.addEventListener('pointermove', event => {
    if (event.pointerId !== held?.id) return;
    if (!(event.buttons & 1)) { finishHold(); return; }
    const dx = event.clientX - held.x;
    const dy = event.clientY - held.y;
    const distance = Math.hypot(dx, dy);
    held.travel += distance;
    held.moved ||= held.travel > 9;
    const samples = clamp(Math.ceil(distance / 14), 1, 30);
    for (let i = 1; i <= samples; i++) aimHeldTube(held.x + dx * i / samples, held.y + dy * i / samples);
    held.x = event.clientX;
    held.y = event.clientY;
  }, { passive: true });
  for (const eventName of ['pointerup', 'pointercancel']) {
    window.addEventListener(eventName, event => { if (event.pointerId === held?.id) finishHold(); });
  }
  window.addEventListener('blur', finishHold);
  for (const tube of tubes) {
    tube.addEventListener('click', event => {
      if (event.detail !== 0 && tube === lastReleasedTube && performance.now() - lastReleaseTime < 350) return;
      fireTube(tube);
    });
  }
  stage.addEventListener('click', event => {
    if (event.target.closest('.spice-bank,.spice-tools')) return;
    if (event.pointerType !== 'touch' && lastReleaseWasDrag && performance.now() - lastReleaseTime < 350) return;
    const bounds = canvas.getBoundingClientRect();
    scatterAt(event.clientX - bounds.left, event.clientY - bounds.top);
  });
  stage.addEventListener('pointermove', disturb, { passive: true });
  stage.addEventListener('pointerleave', () => { pointer = undefined; });
  stage.querySelector('[data-clear-spice]').addEventListener('click', () => {
    finishHold();
    cancelAnimationFrame(frame);
    frame = last = lag = settleBy = 0;
    grains.length = jets.length = 0;
    context.clearRect(0, 0, Math.ceil(width) + 1, Math.ceil(height) + 1);
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      finishHold();
      cancelAnimationFrame(frame);
      frame = last = lag = 0;
    } else if (jets.length || grains.length && performance.now() < settleBy) wake(0);
  });
  new ResizeObserver(resize).observe(stage);
  resize();
}
