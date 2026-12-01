// A local folder needs an explicit index filename when there is no web server.
if (location.protocol === 'file:') {
  document.querySelector('.portfolio-return').href = '../../index.html';
}
