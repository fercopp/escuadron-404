import { GameEngine } from './core/GameEngine.js';

const root = document.getElementById('app');

function showFatal (message) {
  const fatal = document.getElementById('fatal');
  document.getElementById('fatal-text').textContent = message;
  fatal.classList.add('is-active');
}

try {
  const engine = new GameEngine(root);
  window.escuadron404 = engine;
  engine.boot().catch((error) => {
    console.error(error);
    showFatal(`No se pudo iniciar el juego: ${error.message}`);
  });
} catch (error) {
  console.error(error);
  showFatal(`Tu navegador no pudo iniciar WebGL: ${error.message}`);
}
