const somaPlates = document.querySelector('[data-soma-magnifier]');

if (somaPlates) {
  const lens = document.createElement('div');
  const view = document.createElement('div');
  lens.className = 'assembly-lens';
  view.className = 'assembly-lens-view';
  lens.setAttribute('aria-hidden', 'true');
  lens.inert = true;
  lens.append(view);
  document.body.append(lens);

  const scale = 2.4;
  let active;
  let frame;

  function drop() {
    active?.button.setAttribute('aria-pressed', 'false');
    active = undefined;
    lens.classList.remove('is-visible');
  }

  function paint() {
    frame = undefined;
    if (!active) return;
    const {art, image, point} = active;
    const rect = art.getBoundingClientRect();
    if (rect.bottom <= 0 || rect.top >= innerHeight) {
      drop();
      return;
    }
    const x = Math.max(rect.left, Math.min(rect.right, point.x));
    const y = Math.max(rect.top, Math.min(rect.bottom, point.y));
    const center = view.clientWidth / 2;
    image.style.width = rect.width + 'px';
    image.style.transform = 'translate(' + (center - (x - rect.left) * scale) + 'px, ' +
      (center - (y - rect.top) * scale) + 'px) scale(' + scale + ')';
    lens.style.left = x + 'px';
    lens.style.top = y + 'px';
    lens.classList.add('is-visible');
  }

  function schedule() {
    frame ??= requestAnimationFrame(paint);
  }

  function pickUp(art, button, point, pointerId) {
    drop();
    const image = art.cloneNode(true);
    image.removeAttribute('data-assembly-art');
    image.querySelector('.assembly-loupe').remove();
    view.replaceChildren(image);
    active = {art, button, image, point, pointerId};
    button.setAttribute('aria-pressed', 'true');
    schedule();
  }

  for (const art of somaPlates.querySelectorAll('[data-assembly-art]')) {
    const button = art.querySelector('.assembly-loupe');
    if (!button) continue;
    button.hidden = false;
    button.addEventListener('pointerdown', event => {
      if (!event.isPrimary || event.button !== 0) return;
      button.setPointerCapture(event.pointerId);
      pickUp(art, button, {x:event.clientX, y:event.clientY}, event.pointerId);
    });
    button.addEventListener('pointermove', event => {
      if (active?.button !== button || active.pointerId !== event.pointerId) return;
      active.point = {x:event.clientX, y:event.clientY};
      schedule();
    });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      button.addEventListener(type, event => {
        if (active?.button === button && active.pointerId === event.pointerId) drop();
      });
    }
    button.addEventListener('click', event => {
      if (event.detail) return;
      if (active?.button === button) {
        drop();
        return;
      }
      const rect = art.getBoundingClientRect();
      pickUp(art, button, {x:rect.left + rect.width / 2, y:rect.top + rect.height / 2});
    });
    button.addEventListener('keydown', event => {
      if (active?.button !== button) return;
      if (event.key === 'Escape') {
        drop();
        return;
      }
      const movement = {ArrowLeft:[-1,0], ArrowRight:[1,0], ArrowUp:[0,-1], ArrowDown:[0,1]}[event.key];
      if (!movement) return;
      event.preventDefault();
      const rect = art.getBoundingClientRect();
      active.point.x = Math.max(rect.left, Math.min(rect.right, active.point.x + movement[0] * 30));
      active.point.y = Math.max(rect.top, Math.min(rect.bottom, active.point.y + movement[1] * 30));
      schedule();
    });
    button.addEventListener('blur', () => {
      if (active?.button === button) drop();
    });
  }

  window.addEventListener('scroll', () => { if (active) schedule(); }, { passive: true });
  window.addEventListener('resize', () => { if (active) schedule(); });
  window.addEventListener('blur', drop);
}