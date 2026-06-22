import './styles.css';
import { ControlPanel } from './controls';
import { BraidRenderer } from './renderer';
import { createSimulation, stepSimulation, type Controls, type SimState } from './simulation';

const app = document.querySelector<HTMLDivElement>('#app');
if (!app) throw new Error('app root missing');

app.innerHTML = `
  <main class="shell">
    <section class="stage" aria-label="semaphore braid simulation">
      <canvas id="braid-canvas" role="img" aria-label="network packets moving through a braided queue routing diagram"></canvas>
    </section>
    <aside id="panel" class="panel"></aside>
  </main>
`;

const canvas = document.querySelector<HTMLCanvasElement>('#braid-canvas');
const panelRoot = document.querySelector<HTMLElement>('#panel');
if (!canvas || !panelRoot) throw new Error('canvas or panel missing');

let state: SimState = createSimulation();
let controls: Controls;
const panel = new ControlPanel(panelRoot);
controls = { ...panel.controls };
const renderer = new BraidRenderer(canvas);
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

panel.onChange((next) => {
  controls = next;
});
panel.bindReset(() => {
  state = createSimulation();
});

let last = performance.now();
function frame(now: number) {
  const rawDt = (now - last) / 1000;
  last = now;
  const dt = Math.min(rawDt, 0.05);
  const steps = reduceMotion ? 1 : 2;
  for (let i = 0; i < steps; i++) stepSimulation(state, controls, dt / steps);
  renderer.resize();
  renderer.render(state, controls, reduceMotion);
  panel.update(state);
  requestAnimationFrame(frame);
}

const resizeObserver = new ResizeObserver(() => renderer.resize());
resizeObserver.observe(canvas);
renderer.resize();
requestAnimationFrame(frame);
