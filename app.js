'use strict';

// Local folders have no HTTP server to resolve their directory indexes.
if (location.protocol === 'file:') {
  const templates = [...document.querySelectorAll('template')];
  for (const root of [document, ...templates.map(template => template.content)]) {
    for (const link of root.querySelectorAll('.play-link')) {
      if (link.protocol !== 'file:') continue;
      link.setAttribute('href', link.getAttribute('href').replace(/\/(?=#|$)/, '/index.html'));
    }
  }
}

if (location.protocol === 'file:') {
  const link = document.querySelector('.suite-record a[data-record]');
  if (link) link.href = URL.createObjectURL(new Blob([link.dataset.record], {type:'application/json'}));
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
    if (!gallery && location.hash === '#resume-motion' && selected.dataset.key !== 'motion') {
      history.replaceState(history.state, '', '#resume');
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
const strip = document.querySelector('.ticks');
strip.removeAttribute('aria-hidden');
strip.setAttribute('role','group');
strip.setAttribute('aria-label','Jump to a flagship');
let current = 0;
const selectors = slides.map((slide, i) => {
  const button = document.createElement('button');
  const thumb = slide.querySelector('img').cloneNode();
  const title = slide.querySelector('h2').textContent;
  thumb.alt = '';
  thumb.loading = 'eager';
  button.title = title;
  button.setAttribute('aria-label', 'Show ' + title);
  button.setAttribute('aria-pressed', String(i === 0));
  button.addEventListener('click', () => showSlide(i));
  button.addEventListener('keydown', event => {
    const next = {ArrowLeft:(i + slides.length - 1) % slides.length, ArrowRight:(i + 1) % slides.length, Home:0, End:slides.length - 1}[event.key];
    if (next === undefined) return;
    event.preventDefault();
    showSlide(next);
    selectors[next].focus();
  });
  button.append(thumb);
  strip.append(button);
  return button;
});
function showSlide(i) {
  slides[current].hidden = true;
  selectors[current].setAttribute('aria-pressed','false');
  current = i;
  slides[current].hidden = false;
  selectors[current].setAttribute('aria-pressed','true');
  const box = selectors[current].getBoundingClientRect();
  const rail = strip.getBoundingClientRect();
  if (box.left < rail.left) strip.scrollLeft -= rail.left - box.left + 2;
  else if (box.right > rail.right) strip.scrollLeft += box.right - rail.right + 2;
  document.querySelector('.plate-count').textContent = [current + 1, slides.length].map(v => String(v).padStart(2, '0')).join(' / ');
}
function step(direction) {
  showSlide((current + direction + slides.length) % slides.length);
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
  // Native dialogs restore focus before the queued close event. Respect
  // a tab or another control the visitor has already moved to.
  if (document.activeElement === document.body) opener?.focus({preventScroll:true});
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

// A shared role link should reveal the right résumé before printing or downloading.
function showLinkedResume() {
  if (location.hash !== '#resume-motion') return;
  document.getElementById('role-tab-motion').click();
  document.getElementById('resume').scrollIntoView({behavior:'instant'});
}
window.addEventListener('hashchange', showLinkedResume);
showLinkedResume();

const productFilm = document.querySelector('.product-player video');
const startProductFilm = productFilm.nextElementSibling;
productFilm.controls = false;
startProductFilm.hidden = false;
startProductFilm.addEventListener('click', () => {
  productFilm.controls = true;
  startProductFilm.hidden = true;
  productFilm.focus({preventScroll:true});
  productFilm.play().catch(() => productFilm.focus({preventScroll:true}));
});
// Keep the project reel and other films from talking over each other.
document.addEventListener('play', event => {
  if (!(event.target instanceof HTMLVideoElement) || event.target.closest('.viewer')) return;
  document.querySelectorAll('video').forEach(other => {
    if (other !== event.target && !other.paused) other.pause();
  });
}, true);
