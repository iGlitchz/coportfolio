const previewDialog = document.querySelector('.image-viewer');

if (typeof previewDialog?.showModal === 'function') {
  const expandedImage = document.createElement('img');
  const closePreview = previewDialog.querySelector('button');
  let trigger = null;
  let startedOnBackdrop = false;

  function openPreview(control, src) {
    if (previewDialog.open) return;
    trigger = control;
    expandedImage.alt = control.querySelector('img').alt;
    expandedImage.src = src;
    previewDialog.append(expandedImage);
    previewDialog.showModal();
  }

  document.addEventListener('click', event => {
    const control = event.target.closest('[data-image-preview]');
    if (control && !event.defaultPrevented) openPreview(control, control.dataset.imagePreview);
  });

  document.addEventListener('portfolio:expand-image', event => {
    openPreview(event.target, event.detail);
  });

  closePreview.addEventListener('click', () => previewDialog.close());

  previewDialog.addEventListener('pointerdown', event => {
    startedOnBackdrop = event.target === previewDialog;
  });

  previewDialog.addEventListener('click', event => {
    if (startedOnBackdrop && event.target === previewDialog) previewDialog.close();
  });

  previewDialog.addEventListener('close', () => {
    if (previewDialog.open) return;
    expandedImage.remove();
    startedOnBackdrop = false;
    trigger?.focus({ preventScroll: true });
    trigger = null;
  });
}
