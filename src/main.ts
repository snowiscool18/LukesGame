import './style.css';
import { APP_VERSION } from './version';
import { WorldEngine } from './game/WorldEngine';

document.querySelectorAll<HTMLElement>('[data-version]').forEach((el) => {
  el.textContent = APP_VERSION;
});

const canvas = document.getElementById('game-canvas') as HTMLCanvasElement | null;
if (canvas) {
  try {
    new WorldEngine(canvas);
  } catch (err) {
    console.error('Failed to initialize 3D engine:', err);
    const desc = document.querySelector('.title-desc');
    if (desc) {
      desc.textContent =
        'Unable to start 3D graphics in this browser view. Please try opening the live game link in a WebGL-enabled browser.';
    }
  }
}
