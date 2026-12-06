const somaPlates = document.querySelector('[data-soma-magnifier]');

if (somaPlates && matchMedia('(any-pointer: fine)').matches) {
  const plates = [...somaPlates.querySelectorAll('[data-assembly-art]')];
  const lens = document.createElement('div');
  lens.className = 'assembly-lens';
  lens.setAttribute('aria-hidden', 'true');
  lens.inert = true;
  document.body.append(lens);

  const scale = 2.4;
  let plate;
  let image;
  let point;
  let frame;

  function hide() {
    plate?.classList.remove('is-magnified');
    lens.classList.remove('is-visible');
  }

  function paint() {
    frame = undefined;
    const next = point && !document.querySelector('dialog[open]') && plates.find(candidate => {
      const rect = candidate.querySelector('img').getBoundingClientRect();
      return point.x >= rect.left && point.x <= rect.right && point.y >= rect.top && point.y <= rect.bottom;
    });
    if (!next) {
      hide();
      return;
    }
    const rect = next.getBoundingClientRect();
    if (plate !== next) {
      hide();
      plate = next;
      image = next.cloneNode(true);
      image.removeAttribute('data-assembly-art');
      lens.replaceChildren(image);
    }
    image.style.width = rect.width + 'px';
    const center = lens.clientWidth / 2;
    image.style.transform = `translate(${center - (point.x - rect.left) * scale}px, ${center - (point.y - rect.top) * scale}px) scale(${scale})`;
    lens.style.left = point.x + 'px';
    lens.style.top = point.y + 'px';
    lens.classList.add('is-visible');
    plate.classList.add('is-magnified');
  }

  function schedule() {
    frame ??= requestAnimationFrame(paint);
  }

  for (const art of plates) {
    art.addEventListener('pointermove', event => {
      if (event.pointerType === 'touch') return;
      point = { x: event.clientX, y: event.clientY };
      schedule();
    }, { passive: true });
    art.addEventListener('pointerleave', () => { point = undefined; hide(); });
    art.addEventListener('click', hide);
  }
  window.addEventListener('scroll', () => { if (point) schedule(); }, { passive: true });
  window.addEventListener('resize', () => { if (point) schedule(); });
  window.addEventListener('blur', () => { point = undefined; hide(); });
}
