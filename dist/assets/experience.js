for (const sequence of document.querySelectorAll('[data-sequence]')) {
  const entries = [...sequence.querySelectorAll('.sequence-rail a')].map(link => ({
    link, article: document.getElementById(link.hash.slice(1)),
  }));
  let pending;
  function update() {
    pending = undefined;
    const line = innerHeight * .37;
    const active = entries.findLast(entry => entry.article.getBoundingClientRect().top <= line) ?? entries[0];
    for (const entry of entries) {
      if (entry === active) entry.link.setAttribute('aria-current', 'step');
      else entry.link.removeAttribute('aria-current');
    }
  }
  addEventListener('scroll', () => { pending ??= requestAnimationFrame(update); }, { passive: true });
  addEventListener('resize', update);
  update();
}

const dispenseShowcase = document.querySelector('[data-dispense-showcase]');
if (dispenseShowcase) {
  const button = dispenseShowcase.querySelector('[data-dispense-play]');
  const video = dispenseShowcase.querySelector('video');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  function playVideo() {
    video.play().catch(() => {});
  }

  function seekToDispense() {
    video.currentTime = 5;
    playVideo();
  }

  button.addEventListener('animationend', () => button.removeAttribute('data-pressed'));
  button.addEventListener('click', () => {
    if (!reducedMotion.matches) button.setAttribute('data-pressed', '');
    if (matchMedia('(max-width: 720px)').matches) {
      video.scrollIntoView({ block: 'nearest', behavior: reducedMotion.matches ? 'instant' : 'smooth' });
    }
    video.loop = false;
    if (video.readyState > 0) seekToDispense();
    else video.addEventListener('loadedmetadata', seekToDispense, { once: true });
  });
  video.addEventListener('ended', seekToDispense);
  const observer = new IntersectionObserver(([entry]) => {
    if (entry.intersectionRatio >= .65 && !reducedMotion.matches) playVideo();
    else if (!entry.isIntersecting) video.pause();
  }, { threshold: [0, .65] });
  observer.observe(video);
}

const turntable = document.querySelector('[data-turntable]');
if (turntable) {
  const stage = turntable.querySelector('.turntable-stage');
  const output = stage.querySelector('img');
  const frames = new Map();
  const count = 36;
  let active = 0;
  let drag;
  let preloaded = false;
  function imageFor(index) {
    if (frames.has(index)) return frames.get(index);
    const image = new Image();
    image.addEventListener('load', () => { if (active === index) output.src = image.src; });
    image.src = `../assets/soma-turn/${String(index).padStart(2, '0')}.webp`;
    frames.set(index, image);
    return image;
  }
  function show(index) {
    active = (index % count + count) % count;
    const frame = imageFor(active);
    if (frame.complete && frame.naturalWidth) output.src = frame.src;
  }
  function warm() {
    if (preloaded) return;
    preloaded = true;
    for (let offset = 1; offset < count; offset++) imageFor(offset);
  }
  stage.addEventListener('pointerenter', warm, { once: true });
  stage.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0) return;
    warm();
    drag = { x: event.clientX, index: active };
    stage.setPointerCapture(event.pointerId);
  });
  stage.addEventListener('pointermove', event => {
    if (event.isPrimary && drag) show(drag.index - Math.round((event.clientX - drag.x) / 10));
  });
  stage.addEventListener('lostpointercapture', () => { drag = undefined; });
  for (const button of turntable.querySelectorAll('[data-turn]')) {
    button.addEventListener('click', () => show(active + Number(button.dataset.turn)));
  }
}

const walkthrough = document.querySelector('[data-myspice-walkthrough] iframe');
if (walkthrough && ['127.0.0.1', 'localhost'].includes(location.hostname)) {
  const port = new URLSearchParams(location.search).get('plannerPreview');
  if (/^\d{2,5}$/.test(port ?? '')) walkthrough.src = 'http://127.0.0.1:' + port + '/?guided=1';
}

const focusGame = document.querySelector('[data-focus-game]');
if (focusGame) {
  const grid = focusGame.querySelector('.mine-grid');
  const pet = focusGame.querySelector('.game-companion img');
  const petCaption = focusGame.querySelector('figcaption');
  const status = focusGame.querySelector('[data-mine-status]');
  const soundToggle = focusGame.querySelector('[data-sound-game]');
  const soundAssets = ['../assets/kudos-sniffle.mp3', '../assets/kudos-whimper.mp3'];
  let audioContext;
  let clips;
  let voice;
  let soundTimer = 0;
  const side = 5;
  const total = side ** 2;
  let mines = new Set();
  let opened = new Set();
  let ended = false;
  let sound = true;
  let interactionCount = 0;
  let exitTimer = 0;
  const flagged = new Set();

  const sprites = {
    happy: ['Happy baby otter carrying a sunflower', 'Kudos is focused.'],
    serious: ['Baby otter with a serious expression', 'Kudos noticed you switched tasks.'],
    sad: ['Pouting baby otter holding its sunflower', 'Kudos is waiting for you to come back.'],
    watery: ['Baby otter with a tear welling up', 'Kudos is getting teary-eyed.'],
    teary: ['Baby otter with tears on its cheeks', 'Kudos misses your focus session.'],
    cry: ['Baby otter crying', 'Kudos really misses your focus session.'],
  };
  function mood(name) {
    if (focusGame.dataset.mood === name) return;
    pet.src = `../assets/otter-${name}.webp`;
    focusGame.dataset.mood = name;
    [pet.alt, petCaption.textContent] = sprites[name];
    focusGame.classList.toggle('is-crying', name === 'cry');
  }

  function prepareSound() {
    if (!sound || !window.AudioContext) return;
    if (!audioContext) {
      audioContext = new AudioContext();
      Promise.all(soundAssets.map(async path => {
        const response = await fetch(path);
        if (!response.ok) throw new Error('Companion audio unavailable');
        return audioContext.decodeAudioData(await response.arrayBuffer());
      })).then(buffers => { clips = buffers; }, () => { clips = []; });
    }
    if (audioContext.state === 'suspended') audioContext.resume().catch(() => {});
  }

  function scheduleSound(first = false) {
    if (!sound || !audioContext || clips?.length === 0 || interactionCount < 2 || soundTimer || document.hidden) return;
    const intensity = Math.min(interactionCount - 2, 3);
    const delay = first ? 900 + Math.random() * 800 : 4300 - intensity * 800 + Math.random() * 1800;
    soundTimer = setTimeout(() => {
      soundTimer = 0;
      if (clips?.length && audioContext.state === 'running' && !voice) {
        const level = Math.min(interactionCount - 2, 3);
        const source = audioContext.createBufferSource();
        const gain = audioContext.createGain();
        source.buffer = level > 0 && Math.random() < level * .2 ? clips[1] : clips[0];
        source.playbackRate.value = .93 + Math.random() * .14;
        gain.gain.value = .32 + level * .07;
        source.connect(gain).connect(audioContext.destination);
        voice = source;
        source.onended = () => {
          source.disconnect();
          gain.disconnect();
          if (voice === source) voice = null;
        };
        source.start();
      }
      scheduleSound();
    }, delay);
  }

  function stopSound() {
    clearTimeout(soundTimer);
    soundTimer = 0;
    voice?.stop();
    voice = null;
  }

  function react() {
    const expressions = ['serious', 'sad', 'watery', 'teary', 'cry'];
    interactionCount++;
    mood(expressions[Math.min(interactionCount, expressions.length) - 1]);
    prepareSound();
    scheduleSound(true);
  }
  function returnToFocus() {
    clearTimeout(exitTimer);
    exitTimer = 0;
    interactionCount = 0;
    stopSound();
    mood('happy');
  }
  function cellIcon(name) {
    const image = new Image();
    image.src = `../assets/kudos-pixel-${name}.webp`;
    image.alt = '';
    image.draggable = false;
    return image;
  }
  const nearby = index => {
    const row = Math.floor(index / side);
    const col = index % side;
    return [-1, 0, 1].flatMap(y => [-1, 0, 1].map(x => [row + y, col + x]))
      .filter(([y, x]) => y >= 0 && y < side && x >= 0 && x < side && y * side + x !== index)
      .map(([y, x]) => y * side + x);
  };
  const cellLabel = index => `Row ${Math.floor(index / side) + 1}, column ${index % side + 1}`;
  const cells = Array.from({ length: total }, (_, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.setAttribute('aria-label', `Row ${Math.floor(index / side) + 1}, column ${index % side + 1}`);
    button.addEventListener('click', () => {
      react();
      play(index);
    });
    button.addEventListener('contextmenu', event => {
      event.preventDefault();
      react();
      toggleFlag(index);
    });
    button.addEventListener('keydown', event => {
      if (event.key.toLowerCase() !== 'f') return;
      event.preventDefault();
      react();
      toggleFlag(index);
    });
    grid.append(button);
    return button;
  });
  function toggleFlag(index) {
    if (opened.has(index) || ended) return;
    if (flagged.has(index)) flagged.delete(index);
    else flagged.add(index);
    const selected = flagged.has(index);
    const button = cells[index];
    button.toggleAttribute('data-flagged', selected);
    button.replaceChildren(...(selected ? [cellIcon('flag')] : []));
    button.setAttribute('aria-label', (selected ? 'Flagged · ' : '') + cellLabel(index));
  }
  function reveal(index) {
    if (opened.has(index) || mines.has(index) || flagged.has(index)) return;
    opened.add(index);
    const count = nearby(index).filter(cell => mines.has(cell)).length;
    cells[index].textContent = count || '·';
    cells[index].setAttribute('aria-disabled', 'true');
    cells[index].setAttribute('aria-label', count ? `${count} adjacent mines` : 'Clear cell');
    if (!count) nearby(index).forEach(reveal);
  }
  function play(index) {
    if (flagged.has(index)) return;
    if (ended || opened.has(index)) return;
    if (!mines.size) {
      while (mines.size < 5) {
        const candidate = Math.floor(Math.random() * total);
        if (candidate !== index) mines.add(candidate);
      }
    }
    if (mines.has(index)) {
      ended = true;
      for (const mine of mines) {
        cells[mine].dataset.mine = '';
        cells[mine].replaceChildren(cellIcon('mine'));
        cells[mine].setAttribute('aria-label', 'Mine');
      }
      status.textContent = 'Mine hit. Restart to play again.';
      return;
    }
    reveal(index);
    if (opened.size === total - mines.size) {
      ended = true;
      status.textContent = 'All clear. You won.';
    }
  }
  function reset() {
    flagged.clear();
    mines = new Set();
    opened = new Set();
    ended = false;
    cells.forEach((cell, index) => {
      delete cell.dataset.mine;
      delete cell.dataset.flagged;
      cell.textContent = '';
      cell.removeAttribute('aria-disabled');
      cell.setAttribute('aria-label', `Row ${Math.floor(index / side) + 1}, column ${index % side + 1}`);
    });
    status.textContent = 'New board.';
    returnToFocus();
  }
  focusGame.querySelector('[data-reset-game]').addEventListener('click', reset);
  grid.addEventListener('pointerenter', () => {
    for (const name of Object.keys(sprites)) {
      const image = new Image();
      image.src = `../assets/otter-${name}.webp`;
    }
  }, { once: true });
  window.addEventListener('pointermove', event => {
    if (event.pointerType !== 'mouse' || !interactionCount) return;
    const { left, right, top, bottom } = grid.getBoundingClientRect();
    const x = Math.max(left - event.clientX, event.clientX - right, 0);
    const y = Math.max(top - event.clientY, event.clientY - bottom, 0);
    if (Math.hypot(x, y) < 52) {
      clearTimeout(exitTimer);
      exitTimer = 0;
    } else if (!exitTimer) exitTimer = setTimeout(() => { exitTimer = 0; returnToFocus(); }, 240);
  }, { passive: true });
  document.documentElement.addEventListener('pointerleave', returnToFocus);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stopSound();
    else scheduleSound(true);
  });
  soundToggle.addEventListener('click', () => {
    sound = !sound;
    if (sound) {
      prepareSound();
      scheduleSound(true);
    } else stopSound();
    soundToggle.textContent = sound ? 'Sound on' : 'Sound off';
    soundToggle.setAttribute('aria-pressed', String(sound));
  });
}

const demoFrame = document.querySelector('.kudos-demo iframe');
if (demoFrame) {
  const copy = document.querySelector('[data-kudos-copy]');
  const heading = document.getElementById('progress-title');
  const initial = copy.textContent;
  addEventListener('message', event => {
    if (event.origin !== location.origin || event.source !== demoFrame.contentWindow || event.data?.type !== 'portfolio-kudos-view') return;
    const rewards = event.data.view === 'cosmetics-rewards';
    heading.textContent = rewards ? 'Rewards' : 'Try the Kudos dashboard';
    copy.textContent = rewards ? 'Focus earns XP. Build streaks and reach milestones to grow your Kudos and unlock outfits, effects, and habitats.' : initial;
  });
}
