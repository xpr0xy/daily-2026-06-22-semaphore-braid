import type { Controls, SimState } from './simulation';

type Listener = (controls: Controls) => void;

const defaults: Controls = {
  injection: 0.72,
  discipline: 0.62,
  fault: 0.32,
  braid: 0.54
};

export class ControlPanel {
  controls: Controls = { ...defaults };
  private listeners: Listener[] = [];
  private root: HTMLElement;

  constructor(root: HTMLElement) {
    this.root = root;
    this.root.innerHTML = `
      <section class="brief" aria-label="creative brief">
        <p><strong>brief:</strong> a packet-switching loom where semaphore-like queues braid around failures. it shows how local routing discipline either absorbs burst traffic or lets congestion collapse stain the whole cloth.</p>
      </section>
      <section class="controls" aria-label="simulation controls">
        ${this.slider('injection', 'packet injection', 0, 1, defaults.injection)}
        ${this.slider('discipline', 'queue discipline', 0, 1, defaults.discipline)}
        ${this.slider('fault', 'fault tide', 0, 1, defaults.fault)}
        ${this.slider('braid', 'braid bias', 0, 1, defaults.braid)}
        <button id="reset" type="button">reset loom</button>
      </section>
      <section class="readout" aria-live="polite" aria-label="network readout">
        <div><span>delivered</span><strong id="delivered">0</strong></div>
        <div><span>dropped</span><strong id="dropped">0</strong></div>
        <div><span>pressure</span><strong id="pressure">0.0</strong></div>
        <div><span>collapse</span><strong id="collapse">0%</strong></div>
      </section>
    `;
    this.root.querySelectorAll<HTMLInputElement>('input[type="range"]').forEach((input) => {
      input.addEventListener('input', () => {
        const key = input.dataset.key as keyof Controls;
        this.controls[key] = Number(input.value);
        const output = this.root.querySelector<HTMLOutputElement>(`output[for="${input.id}"]`);
        if (output) output.value = `${Math.round(Number(input.value) * 100)}%`;
        this.emit();
      });
    });
  }

  onChange(listener: Listener) {
    this.listeners.push(listener);
  }

  bindReset(callback: () => void) {
    const button = this.root.querySelector<HTMLButtonElement>('#reset');
    button?.addEventListener('click', callback);
  }

  update(state: SimState) {
    this.setText('delivered', String(state.delivered));
    this.setText('dropped', String(state.dropped));
    this.setText('pressure', state.averageQueue.toFixed(1));
    this.setText('collapse', `${Math.round(state.collapse * 100)}%`);
  }

  private emit() {
    for (const listener of this.listeners) listener({ ...this.controls });
  }

  private setText(id: string, text: string) {
    const el = this.root.querySelector<HTMLElement>(`#${id}`);
    if (el) el.textContent = text;
  }

  private slider(key: keyof Controls, label: string, min: number, max: number, value: number) {
    const id = `ctrl-${key}`;
    return `
      <label class="control" for="${id}">
        <span>${label}</span>
        <input id="${id}" data-key="${key}" type="range" min="${min}" max="${max}" step="0.01" value="${value}" />
        <output for="${id}">${Math.round(value * 100)}%</output>
      </label>
    `;
  }
}
