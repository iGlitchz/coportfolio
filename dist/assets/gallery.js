const galleryMotion = matchMedia('(prefers-reduced-motion: reduce)');

for (const gallery of document.querySelectorAll('[data-carousel]')) {
  const track = gallery.querySelector('[data-gallery-track]');
  const momentum = gallery.hasAttribute('data-gallery-momentum');
  const slides = [...track.querySelectorAll('[data-gallery-slide]')];
  const navigation = gallery.querySelector('.gallery-nav');
  const marks = [...navigation.querySelectorAll('[data-gallery-index]')];
  const [previous, next] = navigation.querySelectorAll('[data-gallery-step]');
  const count = navigation.querySelector('[data-gallery-count]');
  const last = slides.length - 1;
  const formattedTotal = String(slides.length).padStart(2, '0');
  const dial = navigation.querySelector('[data-gallery-dial]');
  let current = -1;
  let requested = null;
  let scrollFrame = 0;
  let drag = null;
  let ignoreClick = false;
  let coastFrame = 0;
  let slidePositions = [];

  function measure() {
    const first = slides[0].offsetLeft;
    const limit = track.scrollWidth - track.clientWidth;
    slidePositions = slides.map(slide => Math.min(slide.offsetLeft - first, limit));
  }

  function position(index) {
    return slidePositions[index];
  }

  function nearestSlide() {
    let closest = 0;
    let closestDistance = Infinity;
    for (let index = 0; index <= last; index++) {
      const distance = Math.abs(position(index) - track.scrollLeft);
      if (distance >= closestDistance) continue;
      closest = index;
      closestDistance = distance;
    }
    return closest;
  }

  function update(index) {
    if (index === current) return;
    if (current >= 0) {
      slides[current].classList.remove('is-current');
      marks[current]?.removeAttribute('aria-current');
    }
    current = index;
    slides[current].classList.add('is-current');
    marks[current]?.setAttribute('aria-current', 'true');
    count.textContent = String(current + 1).padStart(2, '0') + ' / ' + formattedTotal;
    previous.setAttribute('aria-disabled', String(current === 0));
    next.setAttribute('aria-disabled', String(current === last));
  }

  function go(index) {
    stopCoasting();
    requested = Math.max(0, Math.min(last, index));
    const left = position(requested);
    if (Math.abs(track.scrollLeft - left) < 2) {
      update(requested);
      requested = null;
      return;
    }
    track.scrollTo({ left, behavior: galleryMotion.matches ? 'instant' : 'smooth' });
  }

  track.addEventListener('scroll', () => {
    if (scrollFrame) return;
    scrollFrame = requestAnimationFrame(() => {
      scrollFrame = 0;
      update(nearestSlide());
      if (requested !== null && Math.abs(track.scrollLeft - position(requested)) < 2) requested = null;
    });
  }, { passive: true });
  track.addEventListener('wheel', () => { requested = null; stopCoasting(); }, { passive: true });

  navigation.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button || button === dial) return;
    const index = button.dataset.galleryIndex;
    go(index === undefined ? (requested ?? current) + Number(button.dataset.galleryStep) : Number(index));
  });
  if (dial) {
    let wheelDistance = 0;
    let angle;
    let remainder = 0;
    let turn = 0;
    let dialDrag;
    let turned = false;
    const radiansPerImage = Math.PI / 4;
    const rotateBy = delta => {
      turn += delta;
      dial.style.setProperty('--dial-turn', turn + 'rad');
    };
    const step = (direction, spin = true) => {
      if (spin) rotateBy(direction * radiansPerImage);
      go(((requested ?? current) + direction % slides.length + slides.length) % slides.length);
    };
    const pointerAngle = event => {
      const bounds = dial.getBoundingClientRect();
      return Math.atan2(event.clientY - bounds.top - bounds.height * .375, event.clientX - bounds.left - bounds.width * .364);
    };
    dial.addEventListener('wheel', event => {
      event.preventDefault();
      wheelDistance += (event.deltaY || event.deltaX) * (event.deltaMode === 1 ? 16 : 1);
      if (Math.abs(wheelDistance) < 48) return;
      step(Math.sign(wheelDistance));
      wheelDistance = 0;
    }, { passive: false });
    dial.addEventListener('pointerdown', event => {
      if (!event.isPrimary || event.button !== 0) return;
      dialDrag = event.pointerId;
      angle = pointerAngle(event);
      remainder = 0;
      turned = false;
      dial.classList.add('is-turning');
      dial.setPointerCapture(event.pointerId);
    });
    dial.addEventListener('pointermove', event => {
      if (event.pointerId !== dialDrag) return;
      const nextAngle = pointerAngle(event);
      const difference = nextAngle - angle;
      const delta = Math.atan2(Math.sin(difference), Math.cos(difference));
      angle = nextAngle;
      rotateBy(delta);
      remainder += delta;
      if (Math.abs(remainder) > .08) turned = true;
      const steps = Math.trunc(remainder / radiansPerImage);
      if (!steps) return;
      remainder -= steps * radiansPerImage;
      step(steps, false);
    });
    function finishDial() {
      dialDrag = undefined;
      dial.classList.remove('is-turning');
    }
    dial.addEventListener('pointerup', finishDial);
    dial.addEventListener('lostpointercapture', finishDial);
    dial.addEventListener('click', event => {
      if (!turned || !event.detail) step(1);
      turned = false;
    });
    dial.addEventListener('keydown', event => {
      if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
      event.preventDefault();
      step(event.key === 'ArrowRight' ? 1 : -1);
    });
  }
  track.addEventListener('keydown', event => {
    if (event.target !== track) return;
    const index = { Home: 0, End: last, ArrowLeft: (requested ?? current) - 1, ArrowRight: (requested ?? current) + 1 }[event.key];
    if (index === undefined) return;
    event.preventDefault();
    go(index);
  });

  track.addEventListener('pointerdown', event => {
    requested = null;
    ignoreClick = false;
    if (!event.isPrimary || event.button !== 0 || event.pointerType !== 'mouse') return;
    stopCoasting();
    if (momentum) {
      event.preventDefault();
      track.focus({ preventScroll: true });
      track.setPointerCapture(event.pointerId);
    }
    drag = { id: event.pointerId, x: event.clientX, left: track.scrollLeft, lastX: event.clientX, lastTime: event.timeStamp, speed: 0, active: false };
  });
  track.addEventListener('pointermove', event => {
    if (event.pointerId !== drag?.id) return;
    const distance = event.clientX - drag.x;
    if (!drag.active) {
      if (Math.abs(distance) < 7) return;
      if (!momentum) track.setPointerCapture(event.pointerId);
      track.classList.add('is-dragging');
      drag.active = true;
      ignoreClick = true;
    }
    track.scrollLeft = drag.left - distance;
    if (momentum) {
      const elapsed = Math.max(8, event.timeStamp - drag.lastTime);
      const speed = Math.max(-3.8, Math.min(3.8, (drag.lastX - event.clientX) / elapsed));
      drag.speed = drag.speed * .25 + speed * .75;
      drag.lastX = event.clientX;
      drag.lastTime = event.timeStamp;
    }
  });

  function stopCoasting() {
    cancelAnimationFrame(coastFrame);
    coastFrame = 0;
  }

  function coast(speed) {
    let previousTime = performance.now();
    let left = track.scrollLeft;
    function tick(time) {
      const elapsed = Math.min(time - previousTime, 32);
      previousTime = time;
      left += speed * elapsed;
      const end = slidePositions[last];
      track.scrollLeft = Math.max(0, Math.min(end, left));
      speed *= Math.exp(-elapsed / 305);
      if (Math.abs(speed) > .025 && left > 0 && left < end) coastFrame = requestAnimationFrame(tick);
      else coastFrame = 0;
    }
    if (Math.abs(speed) > .06) coastFrame = requestAnimationFrame(tick);
  }

  function finishDrag(event) {
    if (event.pointerId !== drag?.id) return;
    if (drag.active) {
      track.classList.remove('is-dragging');
      if (!momentum) go(nearestSlide());
      else if (!galleryMotion.matches && event.type === 'pointerup' && event.timeStamp - drag.lastTime < 110) coast(drag.speed);
    }
    drag = null;
  }
  window.addEventListener('pointerup', finishDrag);
  track.addEventListener('pointercancel', finishDrag);
  track.addEventListener('lostpointercapture', finishDrag);
  track.addEventListener('dragstart', event => event.preventDefault());
  track.addEventListener('click', event => {
    if (ignoreClick && event.detail !== 0) event.preventDefault();
  }, { capture: true });

  measure();
  update(nearestSlide());
  new ResizeObserver(() => { measure(); update(nearestSlide()); }).observe(track);
  navigation.hidden = false;
}
