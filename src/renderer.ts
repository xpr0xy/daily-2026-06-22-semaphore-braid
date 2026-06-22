import type { Controls, SimState } from './simulation';

type Size = { width: number; height: number; dpr: number };

export class BraidRenderer {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private size: Size = { width: 1, height: 1, dpr: 1 };
  private traces: Array<{ x: number; y: number; life: number; hue: number }> = [];

  constructor(canvas: HTMLCanvasElement) {
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('Canvas2D unavailable');
    this.canvas = canvas;
    this.ctx = ctx;
  }

  resize() {
    const rect = this.canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = Math.max(320, Math.floor(rect.width));
    const height = Math.max(420, Math.floor(rect.height));
    if (this.canvas.width !== width * dpr || this.canvas.height !== height * dpr) {
      this.canvas.width = Math.floor(width * dpr);
      this.canvas.height = Math.floor(height * dpr);
      this.size = { width, height, dpr };
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
  }

  render(state: SimState, controls: Controls, reduceMotion: boolean) {
    const { width, height } = this.size;
    const ctx = this.ctx;
    ctx.fillStyle = '#15140f';
    ctx.fillRect(0, 0, width, height);

    this.drawPaper(ctx, width, height, state.time);
    this.drawTitleBlock(ctx, width, height, state);
    this.drawEdges(ctx, state, controls, width, height);
    this.drawPackets(ctx, state, width, height, reduceMotion);
    this.drawQueues(ctx, state, width, height);
    this.drawCollapseGauge(ctx, state, width, height);
    this.drawLegend(ctx, width, height, controls);
  }

  private toScreen(x: number, y: number, width: number, height: number) {
    const left = width < 700 ? 28 : 72;
    const right = width < 700 ? 28 : 300;
    const top = width < 700 ? 118 : 86;
    const bottom = width < 700 ? 168 : 86;
    return {
      x: left + x * (width - left - right),
      y: top + y * (height - top - bottom)
    };
  }

  private drawPaper(ctx: CanvasRenderingContext2D, width: number, height: number, time: number) {
    ctx.save();
    ctx.fillStyle = '#1c1a13';
    ctx.fillRect(18, 18, width - 36, height - 36);
    ctx.strokeStyle = '#70654a';
    ctx.lineWidth = 1;
    ctx.strokeRect(18.5, 18.5, width - 37, height - 37);
    ctx.globalAlpha = 0.16;
    ctx.strokeStyle = '#c7b98a';
    for (let y = 42; y < height - 42; y += 34) {
      ctx.beginPath();
      ctx.moveTo(34, y + Math.sin(y * 0.02 + time * 0.12) * 1.6);
      ctx.lineTo(width - 34, y + Math.cos(y * 0.015) * 1.2);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawTitleBlock(ctx: CanvasRenderingContext2D, width: number, height: number, state: SimState) {
    ctx.save();
    ctx.fillStyle = '#f2e6bd';
    ctx.font = width < 700 ? '700 24px ui-serif, Georgia, serif' : '700 36px ui-serif, Georgia, serif';
    ctx.fillText('semaphore braid', 36, width < 700 ? 58 : 64);
    ctx.fillStyle = '#b9ad82';
    ctx.font = '12px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText('adaptive queue routing / congestion collapse loom', 38, width < 700 ? 82 : 86);
    ctx.textAlign = 'right';
    ctx.fillText(`t+${state.time.toFixed(1)}s  delivered ${state.delivered}  dropped ${state.dropped}`, width - 38, width < 700 ? 106 : 64);
    ctx.restore();
  }

  private drawEdges(ctx: CanvasRenderingContext2D, state: SimState, controls: Controls, width: number, height: number) {
    ctx.save();
    ctx.lineCap = 'round';
    for (const edge of state.edges) {
      const a = this.toScreen(state.nodes[edge.from].x, state.nodes[edge.from].y, width, height);
      const b = this.toScreen(state.nodes[edge.to].x, state.nodes[edge.to].y, width, height);
      const congestion = Math.min(1, edge.load / 4 + edge.fault * 0.7);
      const sag = (b.y - a.y) * 0.15 + Math.sin(edge.from * 1.8 + state.time * 0.7) * controls.braid * 8;
      const midX = (a.x + b.x) * 0.5;
      const midY = (a.y + b.y) * 0.5 + sag;
      ctx.strokeStyle = `rgba(${132 + congestion * 110}, ${122 - congestion * 42}, ${82 - congestion * 46}, ${0.42 + congestion * 0.42})`;
      ctx.lineWidth = 2 + congestion * 8;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.quadraticCurveTo(midX, midY, b.x, b.y);
      ctx.stroke();
      ctx.strokeStyle = `rgba(244, 223, 166, ${0.12 + edge.capacity * 0.08})`;
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 10 + edge.capacity * 8]);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.quadraticCurveTo(midX, midY, b.x, b.y);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.restore();
  }

  private drawPackets(ctx: CanvasRenderingContext2D, state: SimState, width: number, height: number, reduceMotion: boolean) {
    ctx.save();
    for (const packet of state.packets) {
      const edge = state.edges[packet.edge];
      const a = this.toScreen(state.nodes[edge.from].x, state.nodes[edge.from].y, width, height);
      const b = this.toScreen(state.nodes[edge.to].x, state.nodes[edge.to].y, width, height);
      const t = packet.progress;
      const x = a.x + (b.x - a.x) * t;
      const y = a.y + (b.y - a.y) * t + Math.sin(t * Math.PI) * (b.y - a.y) * 0.13;
      if (!reduceMotion && packet.id % 7 === 0) this.traces.push({ x, y, life: 1, hue: packet.hue });
      const angle = Math.atan2(b.y - a.y, b.x - a.x);
      ctx.fillStyle = packet.priority ? '#f4d06f' : '#d7e1bd';
      ctx.strokeStyle = '#17140d';
      ctx.lineWidth = 1.5;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angle);
      ctx.beginPath();
      ctx.roundRect(-7, -4, packet.priority ? 18 : 14, 8, 4);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#17140d';
      ctx.beginPath();
      ctx.moveTo(packet.priority ? 15 : 12, 0);
      ctx.lineTo(packet.priority ? 9 : 7, -3);
      ctx.lineTo(packet.priority ? 9 : 7, 3);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    for (let i = this.traces.length - 1; i >= 0; i--) {
      const trace = this.traces[i];
      trace.life -= 0.025;
      if (trace.life <= 0 || this.traces.length > 280) {
        this.traces.splice(i, 1);
        continue;
      }
      ctx.globalAlpha = trace.life * 0.28;
      ctx.fillStyle = `hsl(${trace.hue}, 45%, 68%)`;
      ctx.fillRect(trace.x - 1, trace.y - 1, 2, 2);
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  }

  private drawQueues(ctx: CanvasRenderingContext2D, state: SimState, width: number, height: number) {
    ctx.save();
    for (const node of state.nodes) {
      const p = this.toScreen(node.x, node.y, width, height);
      const q = Math.min(1, node.queue / 32);
      const radius = 8 + q * 18;
      ctx.fillStyle = q > 0.72 ? '#a4422f' : '#303524';
      ctx.strokeStyle = q > 0.72 ? '#f1b37a' : '#d8c995';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#f4eccd';
      ctx.font = '10px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(String(node.id).padStart(2, '0'), p.x, p.y + 3);
      if (node.queue > 2) {
        ctx.fillStyle = '#c7b98a';
        ctx.fillText(node.queue.toFixed(0), p.x, p.y + radius + 13);
      }
      if (node.dropped > 0) {
        ctx.fillStyle = '#d78960';
        ctx.fillRect(p.x - radius, p.y - radius - 7, Math.min(radius * 2, node.dropped * 0.9), 3);
      }
    }
    this.drawEndpointBadge(ctx, state, width, height, 14, 'egress a', state.delivered);
    this.drawEndpointBadge(ctx, state, width, height, 15, 'egress b', state.dropped);
    ctx.restore();
  }

  private drawEndpointBadge(ctx: CanvasRenderingContext2D, state: SimState, width: number, height: number, nodeId: number, label: string, value: number) {
    const node = state.nodes[nodeId];
    const p = this.toScreen(node.x, node.y, width, height);
    const x = Math.min(width - 178, p.x + 18);
    const y = p.y - 18;
    ctx.fillStyle = 'rgba(23, 21, 15, 0.9)';
    ctx.strokeStyle = '#8a7a55';
    ctx.fillRect(x, y, 112, 34);
    ctx.strokeRect(x + 0.5, y + 0.5, 111, 33);
    ctx.fillStyle = '#a99d78';
    ctx.font = '9px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText(label, x + 8, y + 13);
    ctx.fillStyle = '#f4e8bd';
    ctx.font = '700 14px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText(String(value), x + 8, y + 28);
  }

  private drawCollapseGauge(ctx: CanvasRenderingContext2D, state: SimState, width: number, height: number) {
    const panelW = width < 700 ? width - 56 : 230;
    const x = width < 700 ? 28 : width - 262;
    const y = width < 700 ? height - 134 : 108;
    ctx.save();
    ctx.fillStyle = 'rgba(28, 26, 19, 0.9)';
    ctx.strokeStyle = '#756a4d';
    ctx.lineWidth = 1;
    ctx.fillRect(x, y, panelW, 102);
    ctx.strokeRect(x + 0.5, y + 0.5, panelW - 1, 101);
    this.stat(ctx, x + 16, y + 28, 'queue pressure', state.averageQueue.toFixed(1));
    this.stat(ctx, x + 16, y + 54, 'braid stress', state.braidStress.toFixed(2));
    this.stat(ctx, x + 16, y + 80, 'route flips', String(state.routeFlips));
    ctx.fillStyle = '#342c1c';
    ctx.fillRect(x + panelW - 28, y + 14, 10, 74);
    ctx.fillStyle = state.collapse > 0.72 ? '#be5139' : '#b6c68b';
    ctx.fillRect(x + panelW - 28, y + 88 - 74 * state.collapse, 10, 74 * state.collapse);
    ctx.restore();
  }

  private stat(ctx: CanvasRenderingContext2D, x: number, y: number, label: string, value: string) {
    ctx.fillStyle = '#a99d78';
    ctx.font = '11px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText(label, x, y);
    ctx.fillStyle = '#f3e8c1';
    ctx.textAlign = 'right';
    ctx.fillText(value, x + 158, y);
    ctx.textAlign = 'left';
  }

  private drawLegend(ctx: CanvasRenderingContext2D, width: number, height: number, controls: Controls) {
    if (width < 700) return;
    ctx.save();
    const x = width - 262;
    const y = height - 190;
    ctx.fillStyle = 'rgba(28, 26, 19, 0.86)';
    ctx.strokeStyle = '#756a4d';
    ctx.fillRect(x, y, 230, 132);
    ctx.strokeRect(x + 0.5, y + 0.5, 229, 131);
    ctx.fillStyle = '#f2e6bd';
    ctx.font = '700 13px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText('routing law', x + 16, y + 26);
    ctx.font = '11px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = '#c8bb8d';
    ctx.fillText(`injection ${(controls.injection * 100).toFixed(0)}%`, x + 16, y + 52);
    ctx.fillText(`discipline ${(controls.discipline * 100).toFixed(0)}%`, x + 16, y + 74);
    ctx.fillText(`fault tide ${(controls.fault * 100).toFixed(0)}%`, x + 16, y + 96);
    ctx.fillText(`braid bias ${(controls.braid * 100).toFixed(0)}%`, x + 16, y + 118);
    ctx.restore();
  }
}
