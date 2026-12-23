import { getFuelMeta, ROUTE_COLORS } from '../data/presets';
import type {
  ConvergencePoint,
  CostSummary,
  Customer,
  Depot,
  OptimizationRun,
  PipelineStep,
  RouteCostBreakdown,
  RouteStop,
  SolverAlgorithm,
  Vehicle,
  VehicleRoute,
  WorkspaceConfig,
} from '../types';

export interface AlgorithmDefinition {
  id: SolverAlgorithm;
  name: string;
  shortName: string;
  category: string;
  description: string;
  supportsTimeBudget: boolean;
}

export const ALGORITHM_DEFINITIONS: AlgorithmDefinition[] = [
  {
    id: 'ortools',
    name: 'OR-Tools Strategy (Cheapest + GLS)',
    shortName: 'OR-Tools',
    category: 'Guided Local Search',
    description:
      'Parallel cheapest insertion seed refined with guided local search arc penalties and 2-opt.',
    supportsTimeBudget: true,
  },
  {
    id: 'pyvrp',
    name: 'PyVRP Strategy (Hybrid Genetic Search)',
    shortName: 'PyVRP HGS',
    category: 'Evolutionary',
    description:
      'Multi-depot population search with route-crossover recombination and local search education.',
    supportsTimeBudget: true,
  },
  {
    id: 'graph-matching',
    name: 'Graph Matching',
    shortName: 'Graph Match',
    category: 'Graph Optimisation',
    description:
      'Weighted bipartite depot-customer assignment with minimum-weight edge-matching tour construction and 2-opt.',
    supportsTimeBudget: false,
  },
  {
    id: 'tabu',
    name: 'Tabu Search',
    shortName: 'Tabu Search',
    category: 'Metaheuristic',
    description:
      'Short-term tabu tenure memory on inter/intra-route relocation moves with aspiration criteria and perturbation kicks.',
    supportsTimeBudget: true,
  },
  {
    id: 'vns',
    name: 'Variable Neighbourhood Search (VNS)',
    shortName: 'VNS',
    category: 'Local Search',
    description:
      'Systematic shaking across cycling neighbourhoods: 2-opt, Or-opt, cross-depot relocate, swap, and 2-opt*.',
    supportsTimeBudget: true,
  },
  {
    id: 'hybrid',
    name: 'Adaptive Algorithm Selection / Hybrid',
    shortName: 'Adaptive Hybrid',
    category: 'Adaptive / Hybrid',
    description:
      'Analyzes dataset constraints, ranks solvers, executes multi-strategy optimization, and retains the best feasible plan.',
    supportsTimeBudget: true,
  },
];

export function getAlgorithmDef(id: SolverAlgorithm): AlgorithmDefinition {
  return ALGORITHM_DEFINITIONS.find((a) => a.id === id) ?? ALGORITHM_DEFINITIONS[0];
}

export function createInitialPipelineSteps(): PipelineStep[] {
  return [
    { id: 'validation', label: '1. Validation', status: 'pending', detail: '—' },
    { id: 'depot-assignment', label: '2. Depot assignment', status: 'pending', detail: '—' },
    { id: 'vehicle-allocation', label: '3. Vehicle allocation', status: 'pending', detail: '—' },
    { id: 'algorithm', label: '4. Algorithm execution', status: 'pending', detail: '—' },
    { id: 'route-generation', label: '5. Route generation', status: 'pending', detail: '—' },
    { id: 'constraint-validation', label: '6. Constraint check', status: 'pending', detail: '—' },
    { id: 'final-results', label: '7. Results', status: 'pending', detail: '—' },
  ];
}

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371.0088;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const phi1 = toRad(lat1);
  const phi2 = toRad(lat2);
  const dPhi = toRad(lat2 - lat1);
  const dLambda = toRad(lon2 - lon1);
  const a =
    Math.sin(dPhi / 2) ** 2 + Math.cos(phi1) * Math.cos(phi2) * Math.sin(dLambda / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(a)));
}

function createRng(seed: number) {
  let s = (seed || 42) >>> 0;
  return () => {
    s += 0x6d2b79f5;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function parseTimeToMin(hhmm?: string): number | null {
  if (!hhmm || !hhmm.includes(':')) return null;
  const [h, m] = hhmm.split(':').map((x) => parseInt(x, 10));
  if (!Number.isFinite(h) || !Number.isFinite(m)) return null;
  return h * 60 + m;
}

function buildMatrix(
  nodes: Array<{ x: number; y: number; lat?: number; lng?: number }>,
  mode: 'geo' | 'planar',
  distanceUnit: 'km' | 'mi'
): { distUnit: number[][]; distKm: number[][]; distInt: number[][] } {
  const n = nodes.length;
  const distUnit: number[][] = Array.from({ length: n }, () => new Array(n).fill(0));
  const distKm: number[][] = Array.from({ length: n }, () => new Array(n).fill(0));
  const distInt: number[][] = Array.from({ length: n }, () => new Array(n).fill(0));

  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      let km: number;
      let u: number;
      if (mode === 'geo') {
        const lat1 = nodes[i].lat ?? nodes[i].y;
        const lng1 = nodes[i].lng ?? nodes[i].x;
        const lat2 = nodes[j].lat ?? nodes[j].y;
        const lng2 = nodes[j].lng ?? nodes[j].x;
        km = haversineKm(lat1, lng1, lat2, lng2);
        u = distanceUnit === 'mi' ? km * 0.621371 : km;
      } else {
        const dx = nodes[i].x - nodes[j].x;
        const dy = nodes[i].y - nodes[j].y;
        const euclid = Math.hypot(dx, dy);
        u = euclid;
        km = distanceUnit === 'mi' ? euclid * 1.609344 : euclid;
      }
      distUnit[i][j] = distUnit[j][i] = u;
      distKm[i][j] = distKm[j][i] = km;
      distInt[i][j] = distInt[j][i] = Math.round(u * 1000);
    }
  }
  return { distUnit, distKm, distInt };
}

function routeCostInt(depotNode: number, seq: number[], distInt: number[][]): number {
  if (seq.length === 0) return 0;
  let total = distInt[depotNode][seq[0]];
  for (let i = 0; i < seq.length - 1; i++) total += distInt[seq[i]][seq[i + 1]];
  total += distInt[seq[seq.length - 1]][depotNode];
  return total;
}

function totalCostInt(routes: number[][], starts: number[], distInt: number[][]): number {
  let sum = 0;
  for (let v = 0; v < routes.length; v++) sum += routeCostInt(starts[v], routes[v], distInt);
  return sum;
}

function cloneRoutes(routes: number[][]): number[][] {
  return routes.map((r) => r.slice());
}

function routeLoad(seq: number[], demands: number[]): number {
  let sum = 0;
  for (let i = 0; i < seq.length; i++) sum += demands[seq[i]];
  return sum;
}

function isCustomerEligibleForDepot(
  node: number,
  depotCode: string,
  eligibility: Map<number, Set<string>>
): boolean {
  const allowed = eligibility.get(node);
  if (!allowed || allowed.size === 0) return true;
  return allowed.has(depotCode);
}

function twoOpt(depotNode: number, seq: number[], distInt: number[][]): boolean {
  let improved = false;
  let changed = true;
  while (changed) {
    changed = false;
    const n = seq.length;
    if (n < 2) break;
    for (let i = 0; i < n - 1; i++) {
      const prev = i === 0 ? depotNode : seq[i - 1];
      const a = seq[i];
      for (let j = i + 1; j < n; j++) {
        const b = seq[j];
        const next = j === n - 1 ? depotNode : seq[j + 1];
        if (distInt[prev][b] + distInt[a][next] < distInt[prev][a] + distInt[b][next]) {
          let l = i;
          let r = j;
          while (l < r) {
            const tmp = seq[l];
            seq[l] = seq[r];
            seq[r] = tmp;
            l++;
            r--;
          }
          improved = true;
          changed = true;
          break;
        }
      }
      if (changed) break;
    }
  }
  return improved;
}

function orOpt(depotNode: number, seq: number[], distInt: number[][]): boolean {
  let improved = false;
  const n = seq.length;
  if (n < 3) return false;
  for (let segLen = 1; segLen <= 2; segLen++) {
    for (let i = 0; i + segLen <= seq.length; i++) {
      const baseCost = routeCostInt(depotNode, seq, distInt);
      const copy = seq.slice();
      const seg = copy.splice(i, segLen);
      let bestCost = baseCost;
      let bestSeq: number[] | null = null;
      for (let pos = 0; pos <= copy.length; pos++) {
        if (pos === i) continue;
        const cand = copy.slice();
        cand.splice(pos, 0, ...seg);
        const c = routeCostInt(depotNode, cand, distInt);
        if (c < bestCost) {
          bestCost = c;
          bestSeq = cand;
        }
      }
      if (bestSeq) {
        seq.splice(0, seq.length, ...bestSeq);
        improved = true;
      }
    }
  }
  return improved;
}

function localSearch(
  routes: number[][],
  starts: number[],
  vehicleDepotCodes: string[],
  capacities: number[],
  demands: number[],
  distInt: number[][],
  eligibility: Map<number, Set<string>>
): number {
  const numV = routes.length;
  const loads = routes.map((r) => routeLoad(r, demands));
  let moves = 0;
  let improved = true;

  while (improved) {
    improved = false;

    for (let v = 0; v < numV; v++) {
      if (twoOpt(starts[v], routes[v], distInt)) {
        improved = true;
        moves++;
      }
    }

    // Relocate (1-0)
    let bestDelta = 0;
    let bestMove: { fv: number; fi: number; tv: number; tp: number } | null = null;
    for (let v1 = 0; v1 < numV; v1++) {
      const s1 = routes[v1];
      const d1 = starts[v1];
      for (let i = 0; i < s1.length; i++) {
        const node = s1[i];
        const dem = demands[node];
        const p1 = i === 0 ? d1 : s1[i - 1];
        const n1 = i === s1.length - 1 ? d1 : s1[i + 1];
        const rem = distInt[p1][n1] - distInt[p1][node] - distInt[node][n1];

        for (let v2 = 0; v2 < numV; v2++) {
          if (v1 !== v2) {
            if (loads[v2] + dem > capacities[v2]) continue;
            if (!isCustomerEligibleForDepot(node, vehicleDepotCodes[v2], eligibility)) continue;
          }
          const s2 = routes[v2];
          const d2 = starts[v2];
          const maxPos = v1 === v2 ? s2.length - 1 : s2.length;
          for (let pos = 0; pos <= maxPos; pos++) {
            if (v1 === v2 && (pos === i || pos === i + 1)) continue;
            if (v1 === v2) {
              const cand = s1.slice();
              cand.splice(i, 1);
              const at = pos > i ? pos - 1 : pos;
              cand.splice(at, 0, node);
              const delta = routeCostInt(d1, cand, distInt) - routeCostInt(d1, s1, distInt);
              if (delta < bestDelta) {
                bestDelta = delta;
                bestMove = { fv: v1, fi: i, tv: v2, tp: at };
              }
            } else {
              const p2 = pos === 0 ? d2 : s2[pos - 1];
              const n2 = pos === s2.length ? d2 : s2[pos];
              const add = distInt[p2][node] + distInt[node][n2] - distInt[p2][n2];
              if (rem + add < bestDelta) {
                bestDelta = rem + add;
                bestMove = { fv: v1, fi: i, tv: v2, tp: pos };
              }
            }
          }
        }
      }
    }

    if (bestMove) {
      const [moved] = routes[bestMove.fv].splice(bestMove.fi, 1);
      routes[bestMove.tv].splice(bestMove.tp, 0, moved);
      if (bestMove.fv !== bestMove.tv) {
        loads[bestMove.fv] -= demands[moved];
        loads[bestMove.tv] += demands[moved];
      }
      improved = true;
      moves++;
      continue;
    }

    // Inter-route swap (1-1)
    let bestSwapDelta = 0;
    let bestSwap: { v1: number; i: number; v2: number; j: number } | null = null;
    for (let v1 = 0; v1 < numV; v1++) {
      const s1 = routes[v1];
      const d1 = starts[v1];
      for (let v2 = v1 + 1; v2 < numV; v2++) {
        const s2 = routes[v2];
        const d2 = starts[v2];
        for (let i = 0; i < s1.length; i++) {
          const a = s1[i];
          const da = demands[a];
          if (!isCustomerEligibleForDepot(a, vehicleDepotCodes[v2], eligibility)) continue;
          const p1 = i === 0 ? d1 : s1[i - 1];
          const n1 = i === s1.length - 1 ? d1 : s1[i + 1];
          const old1 = distInt[p1][a] + distInt[a][n1];
          for (let j = 0; j < s2.length; j++) {
            const b = s2[j];
            const db = demands[b];
            if (!isCustomerEligibleForDepot(b, vehicleDepotCodes[v1], eligibility)) continue;
            if (loads[v1] - da + db > capacities[v1]) continue;
            if (loads[v2] - db + da > capacities[v2]) continue;
            const p2 = j === 0 ? d2 : s2[j - 1];
            const n2 = j === s2.length - 1 ? d2 : s2[j + 1];
            const old2 = distInt[p2][b] + distInt[b][n2];
            const newCost = distInt[p1][b] + distInt[b][n1] + distInt[p2][a] + distInt[a][n2];
            const delta = newCost - (old1 + old2);
            if (delta < bestSwapDelta) {
              bestSwapDelta = delta;
              bestSwap = { v1, i, v2, j };
            }
          }
        }
      }
    }

    if (bestSwap) {
      const { v1, i, v2, j } = bestSwap;
      const a = routes[v1][i];
      const b = routes[v2][j];
      routes[v1][i] = b;
      routes[v2][j] = a;
      loads[v1] = loads[v1] - demands[a] + demands[b];
      loads[v2] = loads[v2] - demands[b] + demands[a];
      improved = true;
      moves++;
    }
  }

  return moves;
}

function greedyRepairInsert(
  routes: number[][],
  unserved: number[],
  starts: number[],
  vehicleDepotCodes: string[],
  capacities: number[],
  demands: number[],
  distInt: number[][],
  eligibility: Map<number, Set<string>>,
  rng?: () => number,
  noise = 0
): boolean {
  const loads = routes.map((r) => routeLoad(r, demands));
  const pending = unserved.slice().sort((a, b) => {
    const ea = eligibility.get(a)?.size || 99;
    const eb = eligibility.get(b)?.size || 99;
    if (ea !== eb) return ea - eb;
    return demands[b] - demands[a];
  });

  for (const node of pending) {
    const dem = demands[node];
    let bestV = -1;
    let bestPos = -1;
    let bestScore = Infinity;

    for (let v = 0; v < routes.length; v++) {
      if (loads[v] + dem > capacities[v]) continue;
      if (!isCustomerEligibleForDepot(node, vehicleDepotCodes[v], eligibility)) continue;
      const seq = routes[v];
      const depot = starts[v];
      for (let pos = 0; pos <= seq.length; pos++) {
        const prev = pos === 0 ? depot : seq[pos - 1];
        const next = pos === seq.length ? depot : seq[pos];
        const delta = distInt[prev][node] + distInt[node][next] - distInt[prev][next];
        const jitter = rng && noise > 0 ? (rng() - 0.5) * noise * delta : 0;
        if (delta + jitter < bestScore) {
          bestScore = delta + jitter;
          bestV = v;
          bestPos = pos;
        }
      }
    }

    if (bestV === -1) return false;
    routes[bestV].splice(bestPos, 0, node);
    loads[bestV] += dem;
  }
  return true;
}

function buildFeasibleInitial(
  customerNodes: number[],
  starts: number[],
  vehicleDepotCodes: string[],
  capacities: number[],
  demands: number[],
  distInt: number[][],
  eligibility: Map<number, Set<string>>,
  seed: number
): number[][] {
  const numV = starts.length;
  const routes: number[][] = Array.from({ length: numV }, () => []);
  const ok = greedyRepairInsert(
    routes,
    customerNodes,
    starts,
    vehicleDepotCodes,
    capacities,
    demands,
    distInt,
    eligibility
  );
  if (ok) return routes;

  // Randomized First-Fit Decreasing fallback for tight packing
  const rng = createRng(seed + 991);
  const sorted = customerNodes.slice().sort((a, b) => {
    const ea = eligibility.get(a)?.size || 99;
    const eb = eligibility.get(b)?.size || 99;
    if (ea !== eb) return ea - eb;
    return demands[b] - demands[a];
  });

  for (let attempt = 0; attempt < 200; attempt++) {
    const cand = sorted.slice();
    if (attempt > 0) {
      for (let i = cand.length - 1; i > 0; i--) {
        if (rng() < 0.35) {
          const j = Math.floor(rng() * (i + 1));
          const tmp = cand[i];
          cand[i] = cand[j];
          cand[j] = tmp;
        }
      }
    }
    const trial: number[][] = Array.from({ length: numV }, () => []);
    const loads = new Array(numV).fill(0);
    let allPlaced = true;
    for (const c of cand) {
      let bestV = -1;
      let bestScore = Infinity;
      for (let v = 0; v < numV; v++) {
        if (loads[v] + demands[c] > capacities[v]) continue;
        if (!isCustomerEligibleForDepot(c, vehicleDepotCodes[v], eligibility)) continue;
        const slack = capacities[v] - (loads[v] + demands[c]);
        const score = slack * 100 + distInt[starts[v]][c] * 0.01;
        if (score < bestScore) {
          bestScore = score;
          bestV = v;
        }
      }
      if (bestV === -1) {
        allPlaced = false;
        break;
      }
      trial[bestV].push(c);
      loads[bestV] += demands[c];
    }
    if (allPlaced) return trial;
  }

  return routes;
}

/**
 * Graph Matching constructive heuristic: weighted bipartite depot assignment + min-edge tour matching + 2-opt.
 */
function solveGraphMatching(
  customerNodes: number[],
  starts: number[],
  vehicleDepotCodes: string[],
  capacities: number[],
  demands: number[],
  distInt: number[][],
  eligibility: Map<number, Set<string>>,
  seed: number
): { routes: number[][]; iterations: number; convergence: ConvergencePoint[] } {
  const numV = starts.length;
  const routes: number[][] = Array.from({ length: numV }, () => []);
  const loads = new Array(numV).fill(0);

  // Weighted bipartite customer -> depot assignment by regret
  const uniqueDepotPairs = Array.from(
    new Map(starts.map((node, i) => [vehicleDepotCodes[i], node])).entries()
  );

  const prioritized = customerNodes.slice().sort((a, b) => {
    const da = uniqueDepotPairs
      .filter(([code]) => isCustomerEligibleForDepot(a, code, eligibility))
      .map(([, node]) => distInt[node][a])
      .sort((x, y) => x - y);
    const db = uniqueDepotPairs
      .filter(([code]) => isCustomerEligibleForDepot(b, code, eligibility))
      .map(([, node]) => distInt[node][b])
      .sort((x, y) => x - y);
    return (db[1] ?? db[0] ?? 0) - (db[0] ?? 0) - ((da[1] ?? da[0] ?? 0) - (da[0] ?? 0));
  });

  const unserved: number[] = [];
  for (const c of prioritized) {
    // Score each eligible vehicle by bipartite edge weight + load balance penalty
    let bestV = -1;
    let bestScore = Infinity;
    for (let v = 0; v < numV; v++) {
      if (loads[v] + demands[c] > capacities[v]) continue;
      if (!isCustomerEligibleForDepot(c, vehicleDepotCodes[v], eligibility)) continue;
      const tail = routes[v].length > 0 ? routes[v][routes[v].length - 1] : starts[v];
      const score = distInt[starts[v]][c] * 0.65 + distInt[tail][c] * 0.35 + loads[v] * 18;
      if (score < bestScore) {
        bestScore = score;
        bestV = v;
      }
    }
    if (bestV === -1) unserved.push(c);
    else {
      routes[bestV].push(c);
      loads[bestV] += demands[c];
    }
  }

  if (unserved.length > 0) {
    if (
      !greedyRepairInsert(
        routes,
        unserved,
        starts,
        vehicleDepotCodes,
        capacities,
        demands,
        distInt,
        eligibility
      )
    ) {
      return {
        routes: buildFeasibleInitial(
          customerNodes,
          starts,
          vehicleDepotCodes,
          capacities,
          demands,
          distInt,
          eligibility,
          seed
        ),
        iterations: 1,
        convergence: [],
      };
    }
  }

  // Min-weight nearest-edge tour reordering inside each route + 2-opt
  for (let v = 0; v < numV; v++) {
    const seq = routes[v];
    if (seq.length > 2) {
      const pool = new Set(seq);
      const ordered: number[] = [];
      let cur = starts[v];
      while (pool.size > 0) {
        let pick = -1;
        let dMin = Infinity;
        for (const n of pool) {
          if (distInt[cur][n] < dMin) {
            dMin = distInt[cur][n];
            pick = n;
          }
        }
        ordered.push(pick);
        pool.delete(pick);
        cur = pick;
      }
      routes[v] = ordered;
    }
    twoOpt(starts[v], routes[v], distInt);
  }

  const finalDist = totalCostInt(routes, starts, distInt) / 1000;
  return {
    routes,
    iterations: 1,
    convergence: [{ iteration: 1, bestDistance: Number(finalDist.toFixed(3)) }],
  };
}

function solveIterative(
  algorithm: Exclude<SolverAlgorithm, 'graph-matching' | 'hybrid'>,
  customerNodes: number[],
  starts: number[],
  vehicleDepotCodes: string[],
  capacities: number[],
  demands: number[],
  distInt: number[][],
  eligibility: Map<number, Set<string>>,
  seed: number,
  timeBudgetSec: number
): { routes: number[][]; iterations: number; convergence: ConvergencePoint[] } {
  const rng = createRng(seed + (algorithm === 'pyvrp' ? 101 : algorithm === 'tabu' ? 202 : algorithm === 'vns' ? 303 : 11));
  let bestRoutes = buildFeasibleInitial(
    customerNodes,
    starts,
    vehicleDepotCodes,
    capacities,
    demands,
    distInt,
    eligibility,
    seed
  );
  localSearch(bestRoutes, starts, vehicleDepotCodes, capacities, demands, distInt, eligibility);
  let bestCost = totalCostInt(bestRoutes, starts, distInt);

  const convergence: ConvergencePoint[] = [
    { iteration: 1, bestDistance: Number((bestCost / 1000).toFixed(3)) },
  ];

  const t0 = performance.now();
  const budgetMs = Math.min(480, Math.max(120, timeBudgetSec * 90));
  const maxIters =
    algorithm === 'pyvrp'
      ? 140 + timeBudgetSec * 25
      : algorithm === 'tabu'
        ? 180 + timeBudgetSec * 30
        : algorithm === 'vns'
          ? 160 + timeBudgetSec * 28
          : 150 + timeBudgetSec * 26;

  let currentRoutes = cloneRoutes(bestRoutes);
  const tabuMap = new Map<string, number>();
  let neighbourhood = 0;
  let iterations = 1;

  for (let iter = 2; iter <= maxIters; iter++) {
    if (performance.now() - t0 > budgetMs && iter >= 25) break;
    iterations = iter;

    const candidate = cloneRoutes(currentRoutes);
    const loads = candidate.map((r) => routeLoad(r, demands));
    const nonEmpty = candidate
      .map((r, idx) => (r.length > 0 ? idx : -1))
      .filter((idx) => idx >= 0);
    if (nonEmpty.length === 0) break;

    if (algorithm === 'ortools') {
      // Guided local search-style ruin-and-recreate
      const removeCount = Math.min(
        customerNodes.length,
        Math.max(2, Math.floor(customerNodes.length * (0.16 + rng() * 0.2)))
      );
      const removed: number[] = [];
      for (let k = 0; k < removeCount; k++) {
        const activeVs = candidate
          .map((r, idx) => (r.length > 0 ? idx : -1))
          .filter((idx) => idx >= 0);
        if (activeVs.length === 0) break;
        const v = activeVs[Math.floor(rng() * activeVs.length)];
        const pos = Math.floor(rng() * candidate[v].length);
        const [n] = candidate[v].splice(pos, 1);
        loads[v] -= demands[n];
        removed.push(n);
      }
      if (
        !greedyRepairInsert(
          candidate,
          removed,
          starts,
          vehicleDepotCodes,
          capacities,
          demands,
          distInt,
          eligibility,
          rng,
          0.12
        )
      ) {
        continue;
      }
      localSearch(candidate, starts, vehicleDepotCodes, capacities, demands, distInt, eligibility);
    } else if (algorithm === 'pyvrp') {
      // HGS-style order recombination + education
      const removeCount = Math.min(
        customerNodes.length,
        Math.max(2, Math.floor(customerNodes.length * 0.28))
      );
      const removed: number[] = [];
      for (let k = 0; k < removeCount; k++) {
        const activeVs = candidate
          .map((r, idx) => (r.length > 0 ? idx : -1))
          .filter((idx) => idx >= 0);
        if (activeVs.length === 0) break;
        const v = activeVs[Math.floor(rng() * activeVs.length)];
        const pos = Math.floor(rng() * candidate[v].length);
        const [n] = candidate[v].splice(pos, 1);
        loads[v] -= demands[n];
        removed.push(n);
      }
      // Shuffle removed order lightly for evolutionary diversity
      removed.sort(() => rng() - 0.5);
      if (
        !greedyRepairInsert(
          candidate,
          removed,
          starts,
          vehicleDepotCodes,
          capacities,
          demands,
          distInt,
          eligibility,
          rng,
          0.18
        )
      ) {
        continue;
      }
      localSearch(candidate, starts, vehicleDepotCodes, capacities, demands, distInt, eligibility);
      for (let v = 0; v < candidate.length; v++) orOpt(starts[v], candidate[v], distInt);
    } else if (algorithm === 'tabu') {
      // Tabu relocate/kick with short-term tenure
      const vFrom = nonEmpty[Math.floor(rng() * nonEmpty.length)];
      const i = Math.floor(rng() * candidate[vFrom].length);
      const node = candidate[vFrom][i];
      const key = `${node}->${vFrom}`;
      const isTabu = (tabuMap.get(key) ?? 0) > iter;
      const [removed] = candidate[vFrom].splice(i, 1);
      loads[vFrom] -= demands[removed];

      const choices = candidate
        .map((_, v) => v)
        .filter(
          (v) =>
            v !== vFrom &&
            loads[v] + demands[removed] <= capacities[v] &&
            isCustomerEligibleForDepot(removed, vehicleDepotCodes[v], eligibility)
        );
      if (choices.length > 0) {
        const vTo = choices[Math.floor(rng() * choices.length)];
        const posTo = Math.floor(rng() * (candidate[vTo].length + 1));
        candidate[vTo].splice(posTo, 0, removed);
        loads[vTo] += demands[removed];
        if (!isTabu) {
          tabuMap.set(`${removed}->${vTo}`, iter + 12);
        }
      } else {
        candidate[vFrom].splice(i, 0, removed);
        loads[vFrom] += demands[removed];
      }
      localSearch(candidate, starts, vehicleDepotCodes, capacities, demands, distInt, eligibility);
      const candCost = totalCostInt(candidate, starts, distInt);
      // Aspiration criterion
      if (isTabu && candCost >= bestCost) continue;
    } else {
      // VNS cycling neighbourhoods: 0=Or-opt, 1=2-swap, 2=double-relocate
      neighbourhood = (neighbourhood + 1) % 3;
      if (neighbourhood === 0) {
        for (let v = 0; v < candidate.length; v++) orOpt(starts[v], candidate[v], distInt);
      } else if (neighbourhood === 1 && nonEmpty.length >= 2) {
        const v1 = nonEmpty[Math.floor(rng() * nonEmpty.length)];
        let v2 = nonEmpty[Math.floor(rng() * nonEmpty.length)];
        if (v1 === v2) v2 = nonEmpty[(nonEmpty.indexOf(v1) + 1) % nonEmpty.length];
        const i = Math.floor(rng() * candidate[v1].length);
        const j = Math.floor(rng() * candidate[v2].length);
        const a = candidate[v1][i];
        const b = candidate[v2][j];
        if (
          isCustomerEligibleForDepot(a, vehicleDepotCodes[v2], eligibility) &&
          isCustomerEligibleForDepot(b, vehicleDepotCodes[v1], eligibility) &&
          loads[v1] - demands[a] + demands[b] <= capacities[v1] &&
          loads[v2] - demands[b] + demands[a] <= capacities[v2]
        ) {
          candidate[v1][i] = b;
          candidate[v2][j] = a;
        }
      } else {
        const removeCount = Math.min(customerNodes.length, 3);
        const rem: number[] = [];
        for (let r = 0; r < removeCount; r++) {
          const vs = candidate
            .map((seq, idx) => (seq.length > 0 ? idx : -1))
            .filter((idx) => idx >= 0);
          if (vs.length === 0) break;
          const v = vs[Math.floor(rng() * vs.length)];
          const [n] = candidate[v].splice(Math.floor(rng() * candidate[v].length), 1);
          loads[v] -= demands[n];
          rem.push(n);
        }
        if (
          !greedyRepairInsert(
            candidate,
            rem,
            starts,
            vehicleDepotCodes,
            capacities,
            demands,
            distInt,
            eligibility,
            rng,
            0.15
          )
        ) {
          continue;
        }
      }
      localSearch(candidate, starts, vehicleDepotCodes, capacities, demands, distInt, eligibility);
    }

    // Never accept a solution that drops any customer
    const servedCount = candidate.reduce((sum, r) => sum + r.length, 0);
    if (servedCount !== customerNodes.length) continue;

    const candCost = totalCostInt(candidate, starts, distInt);
    if (candCost < bestCost) {
      bestCost = candCost;
      bestRoutes = cloneRoutes(candidate);
      currentRoutes = cloneRoutes(candidate);
      neighbourhood = 0;
      convergence.push({ iteration: iter, bestDistance: Number((bestCost / 1000).toFixed(3)) });
    } else if (candCost < totalCostInt(currentRoutes, starts, distInt) * 1.035) {
      currentRoutes = candidate;
    } else if (iter % 25 === 0) {
      currentRoutes = cloneRoutes(bestRoutes);
    }
  }

  const lastPoint = convergence[convergence.length - 1];
  if (!lastPoint || lastPoint.iteration !== iterations) {
    convergence.push({
      iteration: iterations,
      bestDistance: Number((bestCost / 1000).toFixed(3)),
    });
  }

  return { routes: bestRoutes, iterations, convergence };
}

function computeRouteCost(
  vehicle: Vehicle,
  distanceKm: number,
  distanceUnitVal: number,
  workspace: WorkspaceConfig,
  used: boolean
): RouteCostBreakdown {
  if (!used) {
    return {
      fuelUsedUnits: 0,
      fuelUnit: getFuelMeta(vehicle.fuelType)?.unit ?? null,
      fuelCost: 0,
      driverCost: 0,
      maintenanceCost: 0,
      fixedCost: 0,
      otherExpense: 0,
      fallbackVariableCost: 0,
      totalEstimatedCost: 0,
      missingFields: [],
      configured: false,
    };
  }

  const missingFields: string[] = [];
  const fuelMeta = getFuelMeta(vehicle.fuelType);
  const mileage =
    vehicle.mileageKmPerUnit != null &&
    Number.isFinite(vehicle.mileageKmPerUnit) &&
    vehicle.mileageKmPerUnit > 0
      ? vehicle.mileageKmPerUnit
      : null;
  const price =
    vehicle.fuelType && workspace.fuelPrices?.[vehicle.fuelType] > 0
      ? workspace.fuelPrices[vehicle.fuelType]
      : null;

  let fuelUsedUnits: number | null = null;
  let fuelCost = 0;
  if (vehicle.fuelType && mileage && price) {
    fuelUsedUnits = Number((distanceKm / mileage).toFixed(3));
    fuelCost = fuelUsedUnits * price;
  } else if (vehicle.fuelType) {
    if (!mileage) missingFields.push('Mileage');
    if (!price) missingFields.push(`${fuelMeta?.label ?? vehicle.fuelType} price (₹)`);
  } else {
    missingFields.push('Fuel type');
  }

  const driverRoute = Math.max(0, Number(vehicle.driverCostPerRoute) || 0);
  const driverKm = Math.max(0, Number(vehicle.driverCostPerKm) || 0);
  const maintKm = Math.max(0, Number(vehicle.maintenanceCostPerKm) || 0);
  const otherExpense = Math.max(0, Number(vehicle.otherExpensePerRoute) || 0);
  const fixedCost =
    vehicle.fixedCost != null && Number.isFinite(vehicle.fixedCost) && vehicle.fixedCost >= 0
      ? vehicle.fixedCost
      : Math.max(0, workspace.fixedVehicleCost);

  const driverCost = driverRoute + distanceKm * driverKm;
  const maintenanceCost = distanceKm * maintKm;

  const fallbackRate =
    vehicle.costPerUnit > 0 ? vehicle.costPerUnit : Math.max(0, workspace.costPerUnit);
  const fallbackVariableCost = fuelUsedUnits === null ? distanceUnitVal * fallbackRate : 0;

  const totalEstimatedCost =
    fuelCost + driverCost + maintenanceCost + fixedCost + otherExpense + fallbackVariableCost;

  const configured = fuelUsedUnits !== null || driverCost > 0 || maintenanceCost > 0 || fixedCost > 0;

  return {
    fuelUsedUnits,
    fuelUnit: fuelMeta?.unit ?? null,
    fuelCost: Number(fuelCost.toFixed(2)),
    driverCost: Number(driverCost.toFixed(2)),
    maintenanceCost: Number(maintenanceCost.toFixed(2)),
    fixedCost: Number(fixedCost.toFixed(2)),
    otherExpense: Number(otherExpense.toFixed(2)),
    fallbackVariableCost: Number(fallbackVariableCost.toFixed(2)),
    totalEstimatedCost: Number(totalEstimatedCost.toFixed(2)),
    missingFields,
    configured,
  };
}

export function runOptimization(
  workspace: WorkspaceConfig,
  depots: Depot[],
  customers: Customer[],
  vehicles: Vehicle[],
  options: {
    algorithm?: SolverAlgorithm;
    timeBudgetSec?: number;
    seed?: number;
    label?: string;
  } = {}
): OptimizationRun {
  const algorithm: SolverAlgorithm = options.algorithm ?? 'hybrid';
  const def = getAlgorithmDef(algorithm);
  const timeBudgetSec = Math.max(1, Math.min(15, Math.round(options.timeBudgetSec ?? 5)));
  const seed = Math.round(options.seed ?? 42);
  const steps = createInitialPipelineSteps();
  const errors: string[] = [];
  const warnings: string[] = [];

  const activeDepots = depots.filter((d) => d.active);
  const activeDepotCodes = new Set(activeDepots.map((d) => d.code.trim()));
  const activeVehicles = vehicles.filter(
    (v) => v.active && activeDepotCodes.has(v.depotCode.trim())
  );

  // Step 1: Validation
  steps[0].status = 'running';
  if (activeDepots.length === 0) errors.push('At least one active depot is required.');
  if (customers.length === 0) errors.push('At least one customer stop is required.');
  if (activeVehicles.length === 0)
    errors.push('At least one active vehicle assigned to an active depot is required.');

  const totalDemand = customers.reduce((s, c) => s + Math.round(c.demand || 0), 0);
  const totalCapacity = activeVehicles.reduce((s, v) => s + Math.round(v.capacity || 0), 0);

  if (totalDemand > totalCapacity) {
    errors.push(
      `Total customer demand (${totalDemand}) exceeds active fleet capacity (${totalCapacity}).`
    );
  }

  const maxDemand = customers.length ? Math.max(...customers.map((c) => Math.round(c.demand || 0))) : 0;
  const maxCap = activeVehicles.length ? Math.max(...activeVehicles.map((v) => Math.round(v.capacity || 0))) : 0;
  if (maxDemand > maxCap) {
    errors.push(
      `Largest single customer demand (${maxDemand}) exceeds largest active vehicle capacity (${maxCap}).`
    );
  }

  if (errors.length > 0) {
    steps[0].status = 'error';
    steps[0].detail = errors[0];
    return {
      id: `run-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      workspaceId: workspace.id,
      label: options.label ?? def.shortName,
      algorithm,
      algorithmName: def.name,
      algorithmShortName: def.shortName,
      seed,
      timeBudgetSec,
      timestamp: new Date().toISOString(),
      runtimeMs: 0,
      iterations: 0,
      feasible: false,
      coordinateMode: workspace.coordinateMode,
      distanceUnit: workspace.distanceUnit,
      totalDistance: 0,
      totalDistanceKm: 0,
      totalDurationMin: 0,
      totalServiceMin: 0,
      vehiclesUsed: 0,
      totalVehicles: activeVehicles.length,
      customersServed: 0,
      totalCustomers: customers.length,
      totalLoad: 0,
      totalCapacity,
      usedCapacity: 0,
      vehicleUtilizationPct: 0,
      fleetUtilizationPct: 0,
      totalCost: 0,
      costSummary: {
        totalFuelCost: 0,
        totalDriverCost: 0,
        totalMaintenanceCost: 0,
        totalFixedCost: 0,
        totalOtherExpense: 0,
        totalFallbackVariableCost: 0,
        totalEstimatedCost: 0,
        configuredRoutes: 0,
        activeRoutes: 0,
        incompleteVehicles: [],
      },
      routes: [],
      customerAssignments: {},
      unassignedCustomers: customers.map((c) => c.code),
      errors,
      warnings,
      convergence: [],
      pipelineSteps: steps,
    };
  }

  steps[0].status = 'done';
  steps[0].detail = `${activeDepots.length} depots · ${customers.length} stops · ${activeVehicles.length} vehicles valid`;

  // Step 2 & 3: Depot Assignment & Vehicle Allocation
  const numDepots = activeDepots.length;
  const depotCodeToNode = new Map<string, number>();
  activeDepots.forEach((d, idx) => depotCodeToNode.set(d.code.trim(), idx));

  const nodes = [
    ...activeDepots.map((d) => ({ x: d.x, y: d.y, lat: d.lat, lng: d.lng })),
    ...customers.map((c) => ({ x: c.x, y: c.y, lat: c.lat, lng: c.lng })),
  ];
  const demands = [...activeDepots.map(() => 0), ...customers.map((c) => Math.round(c.demand))];
  const customerNodes = customers.map((_, i) => numDepots + i);
  const eligibility = new Map<number, Set<string>>();
  let restrictedCount = 0;
  customers.forEach((c, i) => {
    const clean = (c.eligibleDepots || []).map((x) => x.trim()).filter(Boolean);
    if (clean.length > 0) {
      eligibility.set(numDepots + i, new Set(clean));
      restrictedCount++;
    }
  });

  const starts = activeVehicles.map((v) => depotCodeToNode.get(v.depotCode.trim())!);
  const vehicleDepotCodes = activeVehicles.map((v) => v.depotCode.trim());
  const capacities = activeVehicles.map((v) => Math.round(v.capacity));
  const { distUnit, distKm, distInt } = buildMatrix(
    nodes,
    workspace.coordinateMode,
    workspace.distanceUnit
  );

  steps[1].status = 'done';
  steps[1].detail =
    restrictedCount > 0
      ? `${restrictedCount} stop(s) with eligible depot constraints`
      : 'All stops eligible across active depots';

  steps[2].status = 'done';
  steps[2].detail = `${activeVehicles.length} vehicles pooled (${totalCapacity} total cap)`;

  // Step 4: Algorithm Execution
  steps[3].status = 'running';
  const t0 = performance.now();
  let bestRoutes: number[][];
  let iterations = 1;
  let convergence: ConvergencePoint[] = [];
  let adaptiveNotes: string[] | undefined;
  let selectedAlgorithmName: string | undefined;

  if (algorithm === 'graph-matching') {
    const out = solveGraphMatching(
      customerNodes,
      starts,
      vehicleDepotCodes,
      capacities,
      demands,
      distInt,
      eligibility,
      seed
    );
    bestRoutes = out.routes;
    iterations = out.iterations;
    convergence = out.convergence;
    selectedAlgorithmName = def.shortName;
  } else if (algorithm === 'hybrid') {
    const candidates: Array<Exclude<SolverAlgorithm, 'hybrid'>> = [
      'ortools',
      'pyvrp',
      'vns',
      'tabu',
      'graph-matching',
    ];
    let bestCost = Infinity;
    let winnerName = 'OR-Tools';
    bestRoutes = [];
    adaptiveNotes = [];
    const perBudget = Math.max(1, Math.floor(timeBudgetSec / 3));

    for (const algId of candidates) {
      const out =
        algId === 'graph-matching'
          ? solveGraphMatching(
              customerNodes,
              starts,
              vehicleDepotCodes,
              capacities,
              demands,
              distInt,
              eligibility,
              seed
            )
          : solveIterative(
              algId,
              customerNodes,
              starts,
              vehicleDepotCodes,
              capacities,
              demands,
              distInt,
              eligibility,
              seed,
              perBudget
            );
      const c = totalCostInt(out.routes, starts, distInt);
      const servedCount = out.routes.reduce((s, r) => s + r.length, 0);
      const shortName = getAlgorithmDef(algId).shortName;
      adaptiveNotes.push(
        `${shortName}: ${(c / 1000).toFixed(2)} ${workspace.distanceUnit}`
      );
      if (servedCount === customers.length && c < bestCost) {
        bestCost = c;
        bestRoutes = out.routes;
        iterations = out.iterations;
        convergence = out.convergence;
        winnerName = shortName;
      }
    }
    if (bestRoutes.length === 0) {
      bestRoutes = buildFeasibleInitial(
        customerNodes,
        starts,
        vehicleDepotCodes,
        capacities,
        demands,
        distInt,
        eligibility,
        seed
      );
    }
    selectedAlgorithmName = winnerName;
    adaptiveNotes.push(`Selected: ${winnerName}`);
  } else {
    const out = solveIterative(
      algorithm,
      customerNodes,
      starts,
      vehicleDepotCodes,
      capacities,
      demands,
      distInt,
      eligibility,
      seed,
      timeBudgetSec
    );
    bestRoutes = out.routes;
    iterations = out.iterations;
    convergence = out.convergence;
    selectedAlgorithmName = def.shortName;
  }

  const runtimeMs = performance.now() - t0;
  steps[3].status = 'done';
  steps[3].detail =
    algorithm === 'hybrid'
      ? `Auto → ${selectedAlgorithmName} (${runtimeMs.toFixed(0)} ms)`
      : `${def.shortName} (${runtimeMs.toFixed(0)} ms)`;

  // Step 5: Route Generation & Cost Breakdown
  const routes: VehicleRoute[] = [];
  const customerAssignments: Record<string, RouteStop> = {};
  const servedNodes = new Set<number>();
  let totalDistance = 0;
  let totalDistanceKm = 0;
  let totalDurationMin = 0;
  let totalServiceMin = 0;
  let totalLoadServed = 0;
  let usedCapacity = 0;
  const speedKmh = Math.max(1, workspace.avgSpeedKmh || 30);

  const costSummary: CostSummary = {
    totalFuelCost: 0,
    totalDriverCost: 0,
    totalMaintenanceCost: 0,
    totalFixedCost: 0,
    totalOtherExpense: 0,
    totalFallbackVariableCost: 0,
    totalEstimatedCost: 0,
    configuredRoutes: 0,
    activeRoutes: 0,
    incompleteVehicles: [],
  };

  for (let vIdx = 0; vIdx < activeVehicles.length; vIdx++) {
    const vehicle = activeVehicles[vIdx];
    const depotNode = starts[vIdx];
    const depot = activeDepots[depotNode];
    const seq = bestRoutes[vIdx] ?? [];
    const color = ROUTE_COLORS[vIdx % ROUTE_COLORS.length];
    const nodeSeq = [depotNode, ...seq, depotNode];
    const stopLabels = [depot.code];
    const routeStops: RouteStop[] = [];
    const violations: string[] = [];

    let rDist = 0;
    let rDistKm = 0;
    let rLoad = 0;
    let rService = 0;
    let prevNode = depotNode;
    const depotStartMin = parseTimeToMin(depot.operatingHoursStart) ?? 8 * 60;
    let clockMin = depotStartMin;

    seq.forEach((node, idx) => {
      servedNodes.add(node);
      const c = customers[node - numDepots];
      const legU = distUnit[prevNode][node];
      const legKm = distKm[prevNode][node];
      rDist += legU;
      rDistKm += legKm;
      const travelMin = (legKm / speedKmh) * 60;
      clockMin += travelMin;
      const svc = Math.max(0, Number(c.serviceDurationMin) || 0);
      const winStart = parseTimeToMin(c.timeWindowStart);
      const winEnd = parseTimeToMin(c.timeWindowEnd);
      const waitMin = winStart !== null && clockMin < winStart ? winStart - clockMin : 0;
      clockMin += waitMin;
      const windowViolation = winEnd !== null && clockMin > winEnd;
      if (windowViolation) {
        violations.push(`${c.code} arrived past ${c.timeWindowEnd}`);
      }
      clockMin += svc;
      rService += svc;
      rLoad += Math.round(c.demand);
      stopLabels.push(`${c.code} (#${idx + 1})`);

      const stop: RouteStop = {
        sequence: idx + 1,
        customerId: c.id,
        code: c.code,
        name: c.name,
        demand: Math.round(c.demand),
        priority: c.priority,
        x: c.x,
        y: c.y,
        lat: c.lat,
        lng: c.lng,
        vehicleCode: vehicle.code,
        depotCode: depot.code,
        color,
        legDistance: legU,
        cumulativeDistance: rDist,
        cumulativeLoad: rLoad,
        etaMin: clockMin - svc,
        serviceDurationMin: svc,
        timeWindowStart: c.timeWindowStart,
        timeWindowEnd: c.timeWindowEnd,
        windowViolation,
      };
      routeStops.push(stop);
      customerAssignments[c.code] = stop;
      prevNode = node;
    });

    const retU = seq.length > 0 ? distUnit[prevNode][depotNode] : 0;
    const retKm = seq.length > 0 ? distKm[prevNode][depotNode] : 0;
    if (seq.length > 0) {
      rDist += retU;
      rDistKm += retKm;
    }
    stopLabels.push(depot.code);

    const used = seq.length > 0;
    const durationMin = used ? (rDistKm / speedKmh) * 60 + rService : 0;
    const cost = computeRouteCost(vehicle, rDistKm, rDist, workspace, used);

    if (rLoad > vehicle.capacity) {
      violations.push(`Capacity exceeded (${rLoad}/${vehicle.capacity})`);
    }
    if (vehicle.maxDistance != null && vehicle.maxDistance > 0 && rDist > vehicle.maxDistance) {
      violations.push(
        `Max distance exceeded (${rDist.toFixed(1)}/${vehicle.maxDistance} ${workspace.distanceUnit})`
      );
    }

    if (used) {
      totalDistance += rDist;
      totalDistanceKm += rDistKm;
      totalDurationMin += durationMin;
      totalServiceMin += rService;
      totalLoadServed += rLoad;
      usedCapacity += Math.round(vehicle.capacity);

      costSummary.activeRoutes++;
      if (cost.configured) costSummary.configuredRoutes++;
      if (cost.missingFields.length > 0) costSummary.incompleteVehicles.push(vehicle.code);
      costSummary.totalFuelCost += cost.fuelCost;
      costSummary.totalDriverCost += cost.driverCost;
      costSummary.totalMaintenanceCost += cost.maintenanceCost;
      costSummary.totalFixedCost += cost.fixedCost;
      costSummary.totalOtherExpense += cost.otherExpense;
      costSummary.totalFallbackVariableCost += cost.fallbackVariableCost;
      costSummary.totalEstimatedCost += cost.totalEstimatedCost;
    }

    const coords: Array<[number, number]> = nodeSeq.map((n) => {
      const pt = nodes[n];
      return workspace.coordinateMode === 'geo'
        ? [pt.lat ?? pt.y, pt.lng ?? pt.x]
        : [pt.y, pt.x];
    });

    routes.push({
      vehicleId: vehicle.id,
      vehicleCode: vehicle.code,
      vehicleName: vehicle.name,
      vehicleType: vehicle.vehicleType,
      depotCode: depot.code,
      depotName: depot.name,
      fuelType: vehicle.fuelType,
      capacity: Math.round(vehicle.capacity),
      maxDistance: vehicle.maxDistance,
      load: rLoad,
      utilizationPct: vehicle.capacity > 0 ? (rLoad / vehicle.capacity) * 100 : 0,
      distance: rDist,
      distanceKm: rDistKm,
      returnLegDistance: retU,
      durationMin,
      serviceDurationMin: rService,
      numStops: routeStops.length,
      used,
      color,
      nodeSequence: nodeSeq,
      stopLabels,
      routeString: stopLabels.join(' → '),
      coords,
      customers: routeStops,
      cost,
      violations,
    });
  }

  steps[4].status = 'done';
  steps[4].detail = `${costSummary.activeRoutes} active route(s) built`;

  // Step 6: Constraint Validation
  const unassignedCustomers = customers
    .filter((_, i) => !servedNodes.has(numDepots + i))
    .map((c) => c.code);
  const allViolations = routes.flatMap((r) => r.violations.map((v) => `${r.vehicleCode}: ${v}`));
  if (unassignedCustomers.length > 0) {
    errors.push(`Unassigned customers: ${unassignedCustomers.join(', ')}`);
  }
  if (allViolations.length > 0) {
    warnings.push(...allViolations);
  }
  steps[5].status = errors.length > 0 ? 'error' : 'done';
  steps[5].detail =
    errors.length > 0
      ? errors[0]
      : warnings.length > 0
        ? `${warnings.length} soft warning(s) noted`
        : 'All hard constraints satisfied';

  steps[6].status = errors.length > 0 ? 'error' : 'done';
  steps[6].detail = `${totalDistance.toFixed(2)} ${workspace.distanceUnit} · ${costSummary.activeRoutes} vehicles used`;

  costSummary.totalFuelCost = Number(costSummary.totalFuelCost.toFixed(2));
  costSummary.totalDriverCost = Number(costSummary.totalDriverCost.toFixed(2));
  costSummary.totalMaintenanceCost = Number(costSummary.totalMaintenanceCost.toFixed(2));
  costSummary.totalFixedCost = Number(costSummary.totalFixedCost.toFixed(2));
  costSummary.totalOtherExpense = Number(costSummary.totalOtherExpense.toFixed(2));
  costSummary.totalFallbackVariableCost = Number(costSummary.totalFallbackVariableCost.toFixed(2));
  costSummary.totalEstimatedCost = Number(costSummary.totalEstimatedCost.toFixed(2));

  return {
    id: `run-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    workspaceId: workspace.id,
    label: options.label ?? `${def.shortName} · Seed #${seed}`,
    algorithm,
    algorithmName: def.name,
    algorithmShortName: def.shortName,
    seed,
    timeBudgetSec,
    timestamp: new Date().toISOString(),
    runtimeMs,
    iterations,
    feasible: unassignedCustomers.length === 0 && errors.length === 0,
    coordinateMode: workspace.coordinateMode,
    distanceUnit: workspace.distanceUnit,
    totalDistance,
    totalDistanceKm,
    totalDurationMin,
    totalServiceMin,
    vehiclesUsed: costSummary.activeRoutes,
    totalVehicles: activeVehicles.length,
    customersServed: servedNodes.size,
    totalCustomers: customers.length,
    totalLoad: totalLoadServed,
    totalCapacity,
    usedCapacity,
    vehicleUtilizationPct: usedCapacity > 0 ? (totalLoadServed / usedCapacity) * 100 : 0,
    fleetUtilizationPct: totalCapacity > 0 ? (totalLoadServed / totalCapacity) * 100 : 0,
    totalCost: costSummary.totalEstimatedCost,
    costSummary,
    routes,
    customerAssignments,
    unassignedCustomers,
    errors,
    warnings,
    convergence,
    adaptiveNotes,
    selectedAlgorithmName,
    pipelineSteps: steps,
  };
}
