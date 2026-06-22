export type Controls = {
  injection: number;
  discipline: number;
  fault: number;
  braid: number;
};

export type NodeState = {
  id: number;
  x: number;
  y: number;
  layer: number;
  queue: number;
  dropped: number;
  servicePhase: number;
};

export type EdgeState = {
  from: number;
  to: number;
  capacity: number;
  load: number;
  fault: number;
  latency: number;
};

export type Packet = {
  id: number;
  src: number;
  dst: number;
  edge: number;
  progress: number;
  age: number;
  hue: number;
  priority: number;
};

export type SimState = {
  nodes: NodeState[];
  edges: EdgeState[];
  packets: Packet[];
  time: number;
  delivered: number;
  dropped: number;
  collapse: number;
  routeFlips: number;
  averageQueue: number;
  braidStress: number;
};

const nodeLayout = [
  [0.08, 0.30], [0.08, 0.70],
  [0.24, 0.16], [0.24, 0.50], [0.24, 0.84],
  [0.44, 0.25], [0.44, 0.58], [0.44, 0.78],
  [0.64, 0.14], [0.64, 0.44], [0.64, 0.72],
  [0.84, 0.26], [0.84, 0.58], [0.84, 0.82],
  [0.96, 0.38], [0.96, 0.72]
];

const edgePairs: Array<[number, number, number]> = [
  [0, 2, 0.8], [0, 3, 0.9], [1, 3, 0.8], [1, 4, 0.9],
  [2, 5, 0.8], [2, 6, 0.7], [3, 5, 0.9], [3, 6, 0.9], [3, 7, 0.8], [4, 6, 0.8], [4, 7, 0.9],
  [5, 8, 0.7], [5, 9, 0.9], [6, 9, 0.8], [6, 10, 0.8], [7, 10, 0.9],
  [8, 11, 0.7], [8, 12, 0.6], [9, 11, 0.9], [9, 12, 1.0], [10, 12, 0.8], [10, 13, 0.8],
  [11, 14, 0.9], [12, 14, 0.8], [12, 15, 0.9], [13, 15, 0.8]
];

export function createSimulation(): SimState {
  const nodes = nodeLayout.map(([x, y], id) => ({ id, x, y, layer: Math.floor(id / 3), queue: 0, dropped: 0, servicePhase: id * 0.31 }));
  const edges = edgePairs.map(([from, to, capacity]) => ({ from, to, capacity, load: 0, fault: 0, latency: 0.65 + Math.abs(nodes[from].y - nodes[to].y) * 1.2 }));
  return { nodes, edges, packets: [], time: 0, delivered: 0, dropped: 0, collapse: 0, routeFlips: 0, averageQueue: 0, braidStress: 0 };
}

let nextPacketId = 1;

export function stepSimulation(state: SimState, controls: Controls, dt: number) {
  dt = Math.min(dt, 0.05);
  state.time += dt;

  for (const edge of state.edges) {
    const pulse = Math.sin(state.time * 0.55 + edge.from * 1.7 + edge.to * 0.3) * 0.5 + 0.5;
    edge.fault = Math.max(0, controls.fault * (0.22 + 0.78 * pulse) - 0.08);
    edge.load *= Math.pow(0.35, dt);
  }

  const spawnBudget = controls.injection * dt * 16;
  const whole = Math.floor(spawnBudget);
  const fraction = spawnBudget - whole;
  const count = whole + (Math.random() < fraction ? 1 : 0);
  for (let i = 0; i < count; i++) spawnPacket(state, controls);

  for (const node of state.nodes) {
    const drain = (0.8 + controls.discipline * 2.8) * dt;
    node.servicePhase += dt;
    node.queue = Math.max(0, node.queue - drain);
  }

  for (let i = state.packets.length - 1; i >= 0; i--) {
    const packet = state.packets[i];
    const edge = state.edges[packet.edge];
    const congestion = edge.load + state.nodes[edge.to].queue * 0.025;
    const speed = (0.9 + controls.discipline * 1.05) * edge.capacity * (1 - edge.fault * 0.62) / (edge.latency + congestion * 0.42);
    packet.progress += dt * speed;
    packet.age += dt;
    edge.load += dt * 0.28;

    if (packet.age > 22 || edge.fault > 0.82 && Math.random() < dt * 0.42) {
      dropPacket(state, i, edge.to);
      continue;
    }

    if (packet.progress >= 1) {
      const at = edge.to;
      if (at === packet.dst) {
        state.delivered++;
        state.nodes[at].queue = Math.max(0, state.nodes[at].queue - 0.45);
        state.packets.splice(i, 1);
      } else {
        state.nodes[at].queue += 0.8 + packet.priority * 0.9;
        const next = chooseEdge(state, at, packet.dst, controls, packet.priority);
        if (next < 0 || state.nodes[at].queue > 42) {
          dropPacket(state, i, at);
        } else {
          if (next !== packet.edge) state.routeFlips++;
          packet.edge = next;
          packet.progress = 0;
        }
      }
    }
  }

  const queueSum = state.nodes.reduce((sum, node) => sum + node.queue, 0);
  state.averageQueue = queueSum / state.nodes.length;
  state.collapse = Math.min(1, state.averageQueue / 34 + state.packets.length / 460);
  state.braidStress = state.edges.reduce((sum, edge) => sum + edge.load * (1 + edge.fault), 0) / state.edges.length;
}

function spawnPacket(state: SimState, controls: Controls) {
  const src = Math.random() < 0.5 ? 0 : 1;
  const dst = Math.random() < 0.52 ? 14 : 15;
  const priority = Math.random() < 0.18 ? 1 : 0;
  const edge = chooseEdge(state, src, dst, controls, priority);
  if (edge < 0) return;
  state.nodes[src].queue += 0.4;
  state.packets.push({ id: nextPacketId++, src, dst, edge, progress: Math.random() * 0.18, age: 0, hue: 35 + Math.random() * 145, priority });
}

function chooseEdge(state: SimState, from: number, dst: number, controls: Controls, priority: number) {
  const candidates = state.edges
    .map((edge, index) => ({ edge, index }))
    .filter(({ edge }) => edge.from === from && edge.to <= dst);
  if (!candidates.length) return -1;
  let best = candidates[0];
  let bestScore = Infinity;
  for (const candidate of candidates) {
    const edge = candidate.edge;
    const downstream = state.nodes[edge.to].queue;
    const braidBias = Math.abs(state.nodes[edge.to].y - 0.5) * controls.braid;
    const deterministicJitter = Math.sin((state.time + candidate.index) * 3.1) * 0.12 * (1 - controls.discipline);
    const priorityBias = priority ? -edge.capacity * 0.6 : 0;
    const score = downstream * (1.2 + controls.discipline) + edge.load * 16 + edge.fault * 24 + braidBias + deterministicJitter + priorityBias;
    if (score < bestScore) {
      bestScore = score;
      best = candidate;
    }
  }
  return best.index;
}

function dropPacket(state: SimState, packetIndex: number, nodeId: number) {
  state.dropped++;
  state.nodes[nodeId].dropped++;
  state.nodes[nodeId].queue = Math.max(0, state.nodes[nodeId].queue - 0.25);
  state.packets.splice(packetIndex, 1);
}
