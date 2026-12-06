const tour = document.querySelector('[data-poster-tour]');
const controls = tour.querySelector('.poster-controls');
const image = tour.querySelector('.poster-viewport img');
const caption = tour.querySelector('[data-poster-caption]');
let currentView = controls.querySelector('[aria-pressed="true"]');

controls.hidden = false;
controls.addEventListener('click', event => {
  const view = event.target.closest('button');
  if (!view || view === currentView) return;

  const zoom = Number(view.dataset.zoom);
  const range = 1 / zoom;
  const left = Math.min(1 - range, Math.max(0, Number(view.dataset.x) - range / 2));
  const top = Math.min(1 - range, Math.max(0, Number(view.dataset.y) - range / 2));

  image.style.transform = `scale(${zoom}) translate(${-left * 100}%, ${-top * 100}%)`;
  caption.textContent = view.dataset.detail;
  currentView.setAttribute('aria-pressed', 'false');
  view.setAttribute('aria-pressed', 'true');
  currentView = view;
});
