const stage = document.querySelector('[data-dream-stage]');
const loader = document.querySelector('[data-dream-loading]');
const scene = stage.querySelector('canvas').getContext('2d');
const intro = loader.querySelector('canvas').getContext('2d');
const loadingWave = loader.querySelector('[data-dream-progress]').getContext('2d');
const progress = loader.querySelector('progress');
const thought = document.querySelector('.dream-thought');
const sound = document.querySelector('[data-dream-sound]');
const audio = document.querySelector('[data-dream-audio]');
const motion = matchMedia('(prefers-reduced-motion: reduce)');
const narrow = matchMedia('(max-width: 650px)');
const fullTurn = 2 * Math.PI;
const perspective = 1100;
const camera = { vx: .00015, vy: 0, tempo: 1 };
const clamp = (number, min, max) => Math.max(min, Math.min(max, number));
const offset = (index, seed) => {
  const wave = Math.sin(index * 12.9898 + seed * 78.233) * 43758.5453;
  return wave - Math.floor(wave);
};

const buttons = [...stage.querySelectorAll('.dream-tile')];
const tiles = buttons.map((button, index) => {
  const lat = Math.asin(1 - (2 * index + 1) / buttons.length) + (offset(index, 1) - .5) * .09;
  const lon = index * 2.3999632 + (offset(index, 2) - .5) * .14;
  const sinLat = Math.sin(lat);
  const cosLat = Math.cos(lat);
  const sinLon = Math.sin(lon);
  const cosLon = Math.cos(lon);
  button.style.setProperty('--tile-ratio', 1.04 + offset(index, 5) * .55);
  button.style.setProperty('--tile-tilt', (offset(index, 6) - .5) * 20 + 'deg');
  return {
    button,
    east: [cosLon, 0, -sinLon],
    down: [-sinLon * sinLat, cosLat, -cosLon * sinLat],
    normal: [sinLon * cosLat, sinLat, cosLon * cosLat],
    depth: .95 + offset(index, 3) * .16,
    width: .335 * (.40 + offset(index, 4) * .28),
    visible: false,
    facing: 0,
  };
});
const tileByButton = new Map(tiles.map(tile => [tile.button, tile]));
const stars = Array.from({ length: 660 }, (_, index) => {
  const y = (index + .5) / 330 - 1;
  const angle = index * 2.3999632;
  const distance = Math.sqrt(1 - y * y);
  return [distance * Math.cos(angle), y, distance * Math.sin(angle)];
});
const thoughts = [
  thought.textContent,
  'What could a gentler transition into sleep feel like?',
  'Softness is part of the interface.',
  'A quieter moment between waking and dreaming.',
  'SOMA explores ways to make the moment before sleep feel gentler.',
  'Give the body a moment to settle.',
];

let dimensions;
let frame = 0;
let lastFrame = 0;
let entered = false;
let enteredAt = 0;
let drag;
let dragged = false;
let hoverBlockedUntil = 0;
let hoverPoint;
let expanded;
let audioWanted = true;

function resize() {
  const width = stage.clientWidth;
  const height = stage.clientHeight;
  if (!width || !height) return;
  const mobile = narrow.matches;
  const ratio = Math.min(devicePixelRatio, 1.75);
  const radius = Math.min(width * (mobile ? .385 : .34), height * .397, 435);
  dimensions = { width, height, radius, x: width * .5, y: height * (mobile ? .48 : .52) };
  stage.style.setProperty('--magnification', mobile ? 5.3 : 6.15);
  for (const tile of tiles) tile.button.style.setProperty('--tile-width', radius * tile.width + 'px');
  const canvas = stage.querySelector('canvas');
  canvas.width = Math.round(width * ratio);
  canvas.height = Math.round(height * ratio);
  scene?.setTransform(ratio, 0, 0, ratio, 0, 0);
  queueFrame();
}

function locationOnScreen(x, y, z) {
  const scale = perspective / (perspective - z * dimensions.radius);
  return [
    dimensions.x + x * dimensions.radius * scale,
    dimensions.y + y * dimensions.radius * scale,
  ];
}

const streaks = [
  [1450, 1160, -.08, .19, .79, .39, '#e5edff'],
  [9300, 1360, 1.08, .29, .27, .76, '#ded7ff'],
  [17300, 1220, .06, .91, .86, .52, '#e1f7d9'],
  [24200, 980, .96, -.04, .57, .67, '#d4e6ff'],
];

function drawStreak(time, width, height) {
  if (time <= 0) return;
  const cycle = time % 31000;
  for (const [at, duration, fromX, fromY, toX, toY, color] of streaks) {
    const progress = (cycle - at) / duration;
    if (progress <= 0 || progress >= 1) continue;
    const tail = Math.max(0, progress - .24);
    const x = (fromX + (toX - fromX) * progress) * width;
    const y = (fromY + (toY - fromY) * progress) * height;
    const tailX = (fromX + (toX - fromX) * tail) * width;
    const tailY = (fromY + (toY - fromY) * tail) * height;
    const glow = scene.createLinearGradient(tailX, tailY, x, y);
    glow.addColorStop(0, color + '00');
    glow.addColorStop(.68, color + '55');
    glow.addColorStop(1, color);
    scene.save();
    scene.globalAlpha = Math.sin(progress * Math.PI) * .8;
    scene.strokeStyle = glow;
    scene.lineWidth = 1.15;
    scene.beginPath();
    scene.moveTo(tailX, tailY);
    scene.lineTo(x, y);
    scene.stroke();
    scene.restore();
  }
}


function drawField(time, pose) {
  if (!scene) return;
  const { width, height, x, y, radius } = dimensions;
  scene.clearRect(0, 0, width, height);
  const halo = scene.createRadialGradient(x, y, radius * .77, x, y, radius * 1.5);
  halo.addColorStop(0, '#030607ee');
  halo.addColorStop(.25, '#0b131e97');
  halo.addColorStop(.42, '#7897a529');
  halo.addColorStop(.57, '#526e6d22');
  halo.addColorStop(1, '#16251b00');
  scene.fillStyle = halo;
  scene.fillRect(x - radius * 1.5, y - radius * 1.5, radius * 3, radius * 3);

  scene.strokeStyle = '#d8fa8b0e';
  scene.lineWidth = 1;
  scene.beginPath();
  for (let gx = x % 34; gx < width; gx += 34) {
    scene.moveTo(gx, 0);
    scene.lineTo(gx, height);
  }
  for (let gy = y % 34; gy < height; gy += 34) {
    scene.moveTo(0, gy);
    scene.lineTo(width, gy);
  }
  scene.stroke();

  const orbits = [[-.43, 1.52, .37, .00019], [.59, 1.43, .58, -.00015], [1.12, 1.67, .46, .00011]];
  for (const [index, [tilt, major, minor, speed]] of orbits.entries()) {
    const ct = Math.cos(tilt);
    const st = Math.sin(tilt);
    scene.fillStyle = ['#c9d6f5', '#d5e5be', '#b1abc9'][index];
    for (let dot = 0; dot < 124; dot++) {
      const angle = dot * fullTurn / 124 + time * speed;
      const px = Math.cos(angle) * radius * major;
      const py = Math.sin(angle) * radius * minor;
      const light = .5 + .5 * Math.cos(dot * .051 + time * speed * 4 + index);
      scene.globalAlpha = .075 + light * light * .29;
      const size = dot % 13 ? 1.5 : 2.2;
      scene.fillRect(x + px * ct - py * st, y + px * st + py * ct, size, size);
    }
  }
  scene.globalAlpha = 1;
  drawStreak(time - enteredAt, width, height);

  for (const [i, star] of stars.entries()) {
    const drift = 1.035 + (i % 23) * .012;
    const [starX, starY, starZ] = transform(pose, star).map(component => component * drift);
    const [px, py] = locationOnScreen(starX, starY, starZ);
    const size = i % 17 === 0 ? 2 : 1;
    const opacity = clamp(.24 + starZ * .23, .08, .59);
    scene.globalAlpha = opacity;
    scene.fillStyle = i % 5 ? '#bbc8ec' : '#e0ffa4';
    scene.fillRect(px, py, size, size);
  }
  scene.globalAlpha = 1;

  const ruler = Math.min(radius * 1.3, width * .43);
  scene.beginPath();
  for (let tick = -18; tick <= 18; tick++) {
    const tx = x + tick * ruler / 18;
    const ty = Math.min(height - 18, y + radius * 1.18);
    scene.moveTo(tx, ty);
    scene.lineTo(tx, ty + (tick % 6 === 0 ? 11 : 4));
  }
  scene.strokeStyle = '#d8fa8b63';
  scene.stroke();
}

const pose = [1, 0, 0, 0, 1, 0, 0, 0, 1];
const wobblePose = pose.slice();

function transform(matrix, [x, y, z]) {
  return [
    matrix[0] * x + matrix[1] * y + matrix[2] * z,
    matrix[3] * x + matrix[4] * y + matrix[5] * z,
    matrix[6] * x + matrix[7] * y + matrix[8] * z,
  ];
}

function rotatePose(matrix, yaw, pitch) {
  const sy = Math.sin(yaw);
  const cy = Math.cos(yaw);
  const sp = Math.sin(pitch);
  const cp = Math.cos(pitch);
  for (let column = 0; column < 3; column++) {
    const x = matrix[column];
    const y = matrix[column + 3];
    const z = matrix[column + 6];
    const across = cy * z - sy * x;
    matrix[column] = cy * x + sy * z;
    matrix[column + 3] = cp * y - sp * across;
    matrix[column + 6] = sp * y + cp * across;
  }
}

function projectTiles(matrix, delta) {
  for (const tile of tiles) {
    const { button, depth } = tile;
    const normal = transform(matrix, tile.normal);
    const pointingAtViewer = normal[2];
    const isExpanded = expanded?.tile === tile;
    const front = pointingAtViewer > .14 || isExpanded;
    if (front !== tile.visible) {
      button.style.visibility = front ? 'visible' : 'hidden';
      tile.visible = front;
    }
    const tabIndex = pointingAtViewer > .54 ? 0 : -1;
    if (button.tabIndex !== tabIndex) button.tabIndex = tabIndex;
    if (!front) continue;
    const east = transform(matrix, tile.east);
    const down = transform(matrix, tile.down);
    const radius = dimensions.radius * depth;
    const faceTarget = Number(isExpanded);
    tile.facing = motion.matches ? faceTarget : tile.facing + (faceTarget - tile.facing) * (1 - Math.exp(-delta / 66));
    const perspectiveWeight = 1 - tile.facing;
    const orient = [east, down, normal].flatMap((axis, column) => [
      ...axis.map((value, row) => value * perspectiveWeight + (row === column ? tile.facing : 0)), 0,
    ]);
    const basis = [...orient, ...normal.map(value => value * radius), 1];
    button.style.transform = 'matrix3d(' + basis.join(',') + ') translate(-50%, -50%)';
    button.style.zIndex = String(isExpanded ? 450 : Math.round((pointingAtViewer + 1) * 200));
    button.style.opacity = String(isExpanded ? 1 : clamp(.16 + pointingAtViewer * .92, 0, 1));
  }
}

function tick(now) {
  frame = 0;
  if (!entered || !dimensions || document.hidden) return;
  const delta = lastFrame ? Math.min(40, now - lastFrame) : 16;
  lastFrame = now;
  if (expanded) {
    const age = now - expanded.start;
    if (expanded.source === 'pointer') camera.tempo += (.72 - camera.tempo) * (1 - Math.exp(-delta / 170));
    else camera.tempo = expanded.speed * Math.exp(-age / 188) * Math.cos(age / 122);
  } else {
    camera.tempo += (1 - camera.tempo) * (1 - Math.exp(-delta / 230));
  }

  if (!drag && !motion.matches) {
    rotatePose(pose, camera.vx * camera.tempo * delta, camera.vy * camera.tempo * delta);
    const magnitude = Math.hypot(camera.vx, camera.vy);
    if (magnitude > 0 && !expanded) {
      const decay = Math.max(Math.min(1, .00013 / magnitude), Math.exp(-delta / 1250));
      camera.vx *= decay;
      camera.vy *= decay;
    }
  }
  let displayPose = pose;
  if (expanded && expanded.source !== 'pointer' && !motion.matches) {
    for (const [index, value] of pose.entries()) wobblePose[index] = value;
    const age = now - expanded.start;
    const settle = 1 - Math.exp(-age / 250);
    rotatePose(wobblePose,
      settle * (.013 * Math.sin(age / 540) + .017 * Math.sin(age / 140) * Math.exp(-age / 490)),
      settle * .009 * Math.sin(age / 610));
    displayPose = wobblePose;
  }
  drawField(motion.matches ? 0 : now, displayPose);
  projectTiles(displayPose, delta);
  if (expanded?.source === 'pointer' && hoverPoint && now - expanded.start > 200) {
    const { depth, normal, width } = expanded.tile;
    const projected = transform(displayPose, normal);
    const [x, y] = locationOnScreen(...projected.map(value => value * depth));
    const reach = dimensions.radius * width * 2.5 + 8;
    if (projected[2] < .16 || Math.abs(x - hoverPoint.x) > reach || Math.abs(y - hoverPoint.y) > reach) setExpanded();
  }
  if (!motion.matches) queueFrame();
}

function queueFrame() {
  if (!frame) frame = requestAnimationFrame(tick);
}

function setExpanded(tile, source) {
  if (expanded?.tile === tile && expanded?.source === source) return;
  if (expanded) {
    expanded.tile.button.classList.remove('is-expanded');
    expanded.tile.button.removeAttribute('data-zoom');
    expanded.tile.button.setAttribute('aria-pressed', 'false');
  }
  const speed = clamp(camera.tempo, 0, Math.min(1, .0015 / Math.hypot(camera.vx, camera.vy)));
  expanded = tile && { tile, source, start: performance.now(), speed };
  if (tile) {
    tile.button.classList.add('is-expanded');
    tile.button.dataset.zoom = source === 'pointer' ? 'peek' : 'inspect';
    tile.button.setAttribute('aria-pressed', 'true');
  }
  queueFrame();
}

function hover(event) {
  if (!['mouse', 'pen'].includes(event.pointerType)) return;
  const previous = hoverPoint;
  hoverPoint = { x: event.clientX, y: event.clientY };
  if (expanded && expanded.source !== 'pointer') return;
  const tile = tileByButton.get(event.target.closest('.dream-tile'));
  if (tile && expanded?.tile === tile) return;
  const { x, y } = hoverPoint;
  if (previous?.x === x && previous?.y === y) return;
  if (!tile) { if (expanded) setExpanded(); return; }
  if (performance.now() < hoverBlockedUntil) return;
  if (!motion.matches && Math.hypot(camera.vx, camera.vy) > .00065) return;
  setExpanded(tile, 'pointer');
}

stage.addEventListener('pointerdown', event => {
  if (!event.isPrimary || event.button !== 0) return;
  event.preventDefault();
  dragged = false;
  drag = {
    id: event.pointerId, x: event.clientX, y: event.clientY, time: event.timeStamp, vx: 0, vy: 0,
    tile: tileByButton.get(event.target.closest('.dream-tile')),
  };
  stage.setPointerCapture(event.pointerId);
});
stage.addEventListener('dragstart', event => event.preventDefault());
stage.addEventListener('pointermove', event => {
  if (drag?.id !== event.pointerId) {
    hover(event);
    return;
  }
  const dx = event.clientX - drag.x;
  const dy = event.clientY - drag.y;
  if (!dragged && Math.hypot(dx, dy) < 5) return;
  if (!dragged) {
    stage.classList.add('is-dragging');
    dragged = true;
    setExpanded();
  }
  const scale = .94 / dimensions.radius;
  const yaw = dx * scale;
  const pitch = -dy * scale;
  const step = Math.max(8, event.timeStamp - drag.time);
  rotatePose(pose, yaw, pitch);
  drag = {
    ...drag, x: event.clientX, y: event.clientY, time: event.timeStamp,
    vx: drag.vx * .33 + yaw / step * .67,
    vy: drag.vy * .33 + pitch / step * .67,
  };
  queueFrame();
});
function releaseDrag(event) {
  if (drag?.id !== event.pointerId) return;
  if (dragged) {
    const momentum = event.type === 'pointerup' && event.timeStamp - drag.time < 140 ? .86 : .06;
    camera.vx = clamp(drag.vx * momentum, -.006, .006);
    camera.vy = clamp(drag.vy * momentum, -.006, .006);
    camera.tempo = 1;
    hoverBlockedUntil = performance.now() + 480;
  } else if (event.type === 'pointerup') {
    const dismiss = drag.tile === expanded?.tile && expanded?.source === 'press';
    setExpanded(dismiss ? undefined : drag.tile, 'press');
  }
  drag = null;
  stage.classList.remove('is-dragging');
  queueFrame();
}
window.addEventListener('pointerup', releaseDrag);
stage.addEventListener('pointercancel', releaseDrag);
stage.addEventListener('lostpointercapture', releaseDrag);
stage.addEventListener('pointerleave', () => {
  hoverPoint = null;
  if (expanded?.source === 'pointer') setExpanded();
});
stage.addEventListener('click', event => {
  if (event.detail !== 0) return;
  const tile = tileByButton.get(event.target.closest('.dream-tile'));
  setExpanded(tile === expanded?.tile ? undefined : tile, 'press');
});
stage.addEventListener('focusin', event => {
  if (!event.target.matches('.dream-tile:focus-visible')) return;
  setExpanded(tileByButton.get(event.target), 'keyboard');
});
stage.addEventListener('focusout', event => {
  if (expanded?.source === 'keyboard' && expanded.tile.button === event.target) setExpanded();
});
document.addEventListener('keydown', event => {
  if (event.key !== 'Escape') return;
  setExpanded();
});
stage.addEventListener('keydown', event => {
  const turn = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[event.key];
  if (!turn) return;
  event.preventDefault();
  stage.focus({ preventScroll: true });
  setExpanded();
  const [x, y] = turn;
  rotatePose(pose, x * .21, y * .21);
  camera.vx = x * .0006;
  camera.vy = y * .0006;
  camera.tempo = 1;
  queueFrame();
});

audio.volume = .46;
function updateSound() {
  const playing = !audio.paused;
  sound.classList.toggle('is-playing', playing);
  const label = playing ? 'Mute music' : 'Play music';
  sound.setAttribute('aria-label', label);
  sound.title = label;
}
function play() {
  if (audioWanted && audio.paused) audio.play().catch(updateSound);
}
audio.addEventListener('play', updateSound);
audio.addEventListener('pause', updateSound);
sound.addEventListener('click', () => {
  audioWanted = audio.paused;
  if (audioWanted) play();
  else audio.pause();
});
document.addEventListener('pointerdown', event => {
  if (!event.target.closest('.dream-corner')) play();
});
document.addEventListener('keydown', event => {
  if (event.target === stage || event.target.closest?.('.dream-tile')) play();
});

let thoughtIndex = 0;
let position = 2;
function fadeThought() {
  thought.classList.remove('is-drifting');
  thought.textContent = thoughts[thoughtIndex];
  thought.dataset.position = String(position);
  requestAnimationFrame(() => requestAnimationFrame(() => thought.classList.add('is-drifting')));
  thoughtIndex = (thoughtIndex + 1 + Math.floor(Math.random() * (thoughts.length - 1))) % thoughts.length;
  position = (position + 1 + Math.floor(Math.random() * 3)) % 4;
  setTimeout(fadeThought, 11700);
}

function enter() {
  entered = true;
  enteredAt = performance.now();
  stage.inert = false;
  stage.classList.add('is-entering');
  loader.classList.add('is-leaving');
  setTimeout(() => { loader.hidden = true; }, motion.matches ? 0 : 1350);
  setTimeout(fadeThought, 2200);
  queueFrame();
}

function drawLoadingWave(fraction) {
  if (!loadingWave || motion.matches) return;
  const { width, height } = loadingWave.canvas;
  loadingWave.clearRect(0, 0, width, height);
  const ramp = clamp((fraction - .14) / .57, 0, 1);
  const curl = clamp((fraction - .8) / .2, 0, 1);
  const circle = curl * curl * (3 - 2 * curl);
  const count = 120;
  let previous;
  for (let index = 0; index <= count; index++) {
    const t = index / count;
    const phase = t * 28 - fraction * 23;
    const linearX = 17 + t * (width - 34);
    const linearY = height / 2 + (Math.sin(phase) + .26 * Math.sin(phase * 2.4)) * ramp * 19 * Math.sin(t * Math.PI);
    const angle = -Math.PI / 2 + t * fullTurn + circle * 1.12;
    const radius = 55 + 4 * Math.sin(t * fullTurn * 3 - fraction * 10);
    const x = linearX * (1 - circle) + (width / 2 + Math.cos(angle) * radius) * circle;
    const y = linearY * (1 - circle) + (height / 2 + Math.sin(angle) * radius) * circle;
    const lit = t <= fraction;
    if (previous && circle < .98) {
      loadingWave.beginPath();
      loadingWave.moveTo(...previous);
      loadingWave.lineTo(x, y);
      loadingWave.lineWidth = lit ? 1.8 : 1;
      loadingWave.strokeStyle = lit ? '#dce9c3' : '#45495c';
      loadingWave.globalAlpha = (lit ? 1 : .68) * (1 - circle);
      loadingWave.stroke();
    }
    if (circle > 0) {
      loadingWave.globalAlpha = circle * (lit ? .64 + .36 * Math.sin(phase) : .29);
      loadingWave.fillStyle = lit ? '#e2edca' : '#848da9';
      loadingWave.beginPath();
      loadingWave.arc(x, y, (index % 7 === 0 ? 2.1 : 1.28) * (.52 + circle * .48), 0, fullTurn);
      loadingWave.fill();
    }
    previous = [x, y];
  }
  loadingWave.globalAlpha = 1;
}

if (loadingWave) loader.classList.add('has-animated-progress');
const start = performance.now();
function drawIntro(now) {
  const fraction = clamp((now - start) / 5150, 0, 1);
  progress.value = Math.round(fraction * 100);
  drawLoadingWave(fraction);
  if (intro && !motion.matches) {
    const { width, height } = intro.canvas;
    intro.clearRect(0, 0, width, height);
    const unfold = clamp((fraction - .15) / .77, 0, 1);
    const ease = unfold * unfold * (3 - 2 * unfold);
    for (const [index, [sx, sy, sz]] of stars.entries()) {
      const t = index / (stars.length - 1);
      const line = (t - .5) * width * .97;
      const wave = Math.sin(t * 46 + fraction * 16) * 29 * Math.sin(t * Math.PI);
      const phi = fraction * 4.3;
      const u = sx * Math.cos(phi) + sz * Math.sin(phi);
      const v = sz * Math.cos(phi) - sx * Math.sin(phi);
      const radius = 193 + index % 9 * 4.3;
      const x = width * .5 + line * (1 - ease) + u * radius * ease * 1.14;
      const y = height * .5 + wave * (1 - ease) + sy * radius * ease;
      intro.globalAlpha = t <= fraction ? .27 + Math.max(0, v) * .57 : .17;
      intro.fillStyle = index % 7 === 0 ? '#e4eec5' : '#b8c6f0';
      const dot = index % 11 === 0 ? 2.7 : 1.4;
      intro.fillRect(x, y, dot, dot);
    }
    intro.globalAlpha = 1;
  }
  if (fraction < 1) requestAnimationFrame(drawIntro);
  else enter();
}

rotatePose(pose, -.34, -.13);
new ResizeObserver(resize).observe(stage);
motion.addEventListener('change', queueFrame);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) audio.pause();
  else {
    queueFrame();
    play();
  }
});
window.addEventListener('pageshow', event => { if (event.persisted) location.reload(); });
requestAnimationFrame(drawIntro);
play();
