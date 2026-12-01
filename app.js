'use strict';

// Local folders have no HTTP server to resolve their directory indexes.
if (location.protocol === 'file:') {
  const templates = [...document.querySelectorAll('template')];
  for (const root of [document, ...templates.map(template => template.content)]) {
    for (const link of root.querySelectorAll('.play-link')) {
      link.setAttribute('href', link.getAttribute('href') + 'index.html');
    }
  }
}

const cards = [...document.querySelectorAll('.card')];
for (const list of document.querySelectorAll('[role="tablist"]')) {
  const tabs = [...list.querySelectorAll('[role="tab"]')];
  const gallery = list.classList.contains('filters');
  function select(selected) {
    for (const tab of tabs) {
      const active = tab === selected;
      tab.setAttribute('aria-selected', String(active));
      tab.tabIndex = active ? 0 : -1;
      if (!gallery) document.getElementById(tab.getAttribute('aria-controls')).hidden = !active;
    }
    if (gallery) {
      for (const card of cards) card.hidden = selected.dataset.key !== 'all' && card.dataset.lens !== selected.dataset.key;
      const count = cards.filter(card => !card.hidden).length;
      document.querySelector('.result-count').textContent = count + (count === 1 ? ' project' : ' projects');
      document.getElementById('gallery').setAttribute('aria-labelledby', selected.id);
    }
  }
  tabs.forEach((tab, i) => {
    tab.addEventListener('click', () => select(tab));
    tab.addEventListener('keydown', event => {
      const targets = {ArrowRight:(i+1)%tabs.length, ArrowLeft:(i+tabs.length-1)%tabs.length, Home:0, End:tabs.length-1};
      if (!(event.key in targets)) return;
      event.preventDefault();
      tabs[targets[event.key]].focus();
      select(tabs[targets[event.key]]);
    });
  });
}

const slides = [...document.querySelectorAll('.slide')];
let current = 0;
function step(direction) {
  slides[current].hidden = true;
  current = (current + direction + slides.length) % slides.length;
  slides[current].hidden = false;
  document.querySelector('.plate-count').textContent = [current + 1, slides.length].map(v => String(v).padStart(2, '0')).join(' / ');
}
document.querySelector('[aria-label="Previous flagship"]').addEventListener('click', () => step(-1));
document.querySelector('[aria-label="Next flagship"]').addEventListener('click', () => step(1));

const dialog = document.querySelector('dialog');
const note = dialog.querySelector('.note-body');
let opener;
let revision;
function openNote(button, id) {
  opener = button;
  revision = 1;
  note.replaceChildren(document.getElementById(id).content.cloneNode(true));
  dialog.showModal();
  dialog.scrollTop = 0;
  dialog.querySelector('.close').focus({preventScroll:true});
}
for (const button of document.querySelectorAll('[data-project]')) {
  button.addEventListener('click', () => openNote(button, 'note-' + button.dataset.project));
}
document.querySelector('.film-open').addEventListener('click', event => {
  openNote(event.currentTarget, 'film');
  note.querySelector('video').play().catch(() => {});
});
dialog.querySelector('.close').addEventListener('click', () => dialog.close());
dialog.addEventListener('click', event => {
  if (event.target === dialog) {
    const r = dialog.getBoundingClientRect();
    if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) dialog.close();
  }
  const view = event.target.closest('[data-view]');
  if (view) {
    for (const button of note.querySelectorAll('[data-view]')) button.setAttribute('aria-pressed', String(button === view));
    const img = note.querySelector('.evidence-pic img');
    img.src = view.dataset.view;
    img.alt = view.dataset.caption;
    note.querySelector('figcaption').textContent = view.dataset.caption;
  }
  if (event.target.closest('.rework')) {
    revision++;
    note.querySelector('.revision').textContent = 'Example revision ' + revision;
    for (const check of note.querySelectorAll('[data-check]')) check.checked = false;
    updateHandoff();
  }
});
dialog.addEventListener('close', () => {
  if (dialog.open) return;
  note.replaceChildren();
  opener?.focus({preventScroll:true});
});
function updateHandoff() {
  const reviewed = note.querySelector('[data-check="review"]').checked;
  const permission = note.querySelector('[data-check="human"]');
  permission.disabled = !reviewed;
  if (!reviewed) permission.checked = false;
  const approved = permission.checked;
  note.querySelector('output').textContent = !reviewed ? 'Held for independent review.' : approved ? 'Revision ' + revision + ' cleared for the example release.' : 'Reviewed. Awaiting release approval.';
}
dialog.addEventListener('input', event => {
  if (event.target.matches('input[type="range"]')) event.target.parentElement.style.setProperty('--split', event.target.value + '%');
  if (event.target.matches('[data-check]')) updateHandoff();
});
document.querySelector('.print').addEventListener('click', () => window.print());
