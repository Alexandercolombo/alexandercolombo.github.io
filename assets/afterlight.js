const comparison = document.querySelector('.af-compare');
const splitter = comparison.querySelector('input');
function reveal() {
  const x = splitter.valueAsNumber;
  comparison.style.setProperty('--af-at', x + '%');
  splitter.setAttribute('aria-valuetext', x + '% instant, ' + (100 - x) + '% three hours');
}
splitter.addEventListener('input', reveal);
reveal();
