import { Play } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatDurationMin, formatInr } from '../data/presets';
import { ALGORITHM_DEFINITIONS } from '../engine/cvrpSolver';
import type { ComparisonEntry, DistanceUnit, OptimizationRun } from '../types';

interface CompareViewProps {
  distanceUnit: DistanceUnit;
  comparison: ComparisonEntry[];
  activeRunId: string | null;
  onCompareAll: () => void;
  onInspectRun: (run: OptimizationRun) => void;
}

const tooltipStyle = {
  background: '#111114',
  border: '1px solid #27272a',
  borderRadius: '8px',
  fontSize: '12px',
  color: '#f4f4f5',
};

export default function CompareView({
  distanceUnit,
  comparison,
  activeRunId,
  onCompareAll,
  onInspectRun,
}: CompareViewProps) {
  const entries = ALGORITHM_DEFINITIONS.map(
    (alg) =>
      comparison.find((c) => c.algorithm === alg.id) ?? {
        algorithm: alg.id,
        name: alg.name,
        shortName: alg.shortName,
        status: 'pending' as const,
      }
  );

  const succeeded = entries.filter(
    (e): e is ComparisonEntry & { run: OptimizationRun } => e.status === 'success' && !!e.run
  );
  const feasible = succeeded.filter((e) => e.run.feasible);
  const best =
    feasible.length > 0
      ? [...feasible].sort((a, b) => a.run.totalDistance - b.run.totalDistance)[0]
      : null;
  const worstDist =
    feasible.length > 0 ? Math.max(...feasible.map((e) => e.run.totalDistance)) : null;

  const distChart = succeeded.map((e) => ({
    name: e.shortName,
    value: Number(e.run.totalDistance.toFixed(2)),
    isBest: best?.algorithm === e.algorithm,
  }));

  const costChart = succeeded.map((e) => ({
    name: e.shortName,
    value: Number(e.run.costSummary.totalEstimatedCost.toFixed(0)),
  }));

  const runtimeChart = succeeded.map((e) => ({
    name: e.shortName,
    value: Number(e.run.runtimeMs.toFixed(1)),
  }));

  const utilChart = succeeded.map((e) => ({
    name: e.shortName,
    value: Number(e.run.vehicleUtilizationPct.toFixed(1)),
  }));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-lg font-semibold tracking-tight text-zinc-50">Compare</h1>
        <button
          type="button"
          onClick={onCompareAll}
          className="px-4 py-2 text-xs font-semibold bg-zinc-100 text-zinc-950 rounded-lg hover:bg-white transition-colors whitespace-nowrap flex items-center gap-1.5"
        >
          <Play className="w-3.5 h-3.5" />
          Compare All 6 Algorithms
        </button>
      </div>

      {succeeded.length === 0 ? (
        <div className="bg-[#111114] border border-zinc-800/80 rounded-xl p-10 text-center">
          <button
            type="button"
            onClick={onCompareAll}
            className="px-4 py-2 text-xs font-semibold bg-zinc-100 text-zinc-950 rounded-lg hover:bg-white transition-colors"
          >
            Compare All 6 Algorithms
          </button>
        </div>
      ) : (
        <>
          {/* 4-Chart Benchmark Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bg-[#111114] border border-zinc-800/80 rounded-xl p-4">
              <h2 className="text-xs font-semibold text-zinc-200 mb-3">
                Total Distance ({distanceUnit})
              </h2>
              <div className="h-[190px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={distChart} margin={{ top: 4, right: 6, left: -16, bottom: 2 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#27272a" vertical={false} />
                    <XAxis dataKey="name" tick={{ fontSize: 10, fill: '#a1a1aa' }} axisLine={{ stroke: '#27272a' }} tickLine={false} />
                    <YAxis tick={{ fontSize: 10, fill: '#71717a', fontFamily: 'JetBrains Mono, monospace' }} axisLine={false} tickLine={false} />
                    <Tooltip contentStyle={tooltipStyle} formatter={(v) => [`${v} ${distanceUnit}`, 'Distance']} />
                    <Bar dataKey="value" radius={[3, 3, 0, 0]}>
                      {distChart.map((d) => (
                        <Cell key={d.name} fill={d.isBest ? '#10b981' : '#3b82f6'} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="bg-[#111114] border border-zinc-800/80 rounded-xl p-4">
              <h2 className="text-xs font-semibold text-zinc-200 mb-3">Estimated Cost (₹)</h2>
              <div className="h-[190px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={costChart} margin={{ top: 4, right: 6, left: -8, bottom: 2 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#27272a" vertical={false} />
                    <XAxis dataKey="name" tick={{ fontSize: 10, fill: '#a1a1aa' }} axisLine={{ stroke: '#27272a' }} tickLine={false} />
                    <YAxis tick={{ fontSize: 10, fill: '#71717a', fontFamily: 'JetBrains Mono, monospace' }} axisLine={false} tickLine={false} />
                    <Tooltip contentStyle={tooltipStyle} formatter={(v) => [formatInr(Number(v), true), 'Cost']} />
                    <Bar dataKey="value" fill="#f97316" radius={[3, 3, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="bg-[#111114] border border-zinc-800/80 rounded-xl p-4">
              <h2 className="text-xs font-semibold text-zinc-200 mb-3">Runtime (ms)</h2>
              <div className="h-[190px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={runtimeChart} margin={{ top: 4, right: 6, left: -16, bottom: 2 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#27272a" vertical={false} />
                    <XAxis dataKey="name" tick={{ fontSize: 10, fill: '#a1a1aa' }} axisLine={{ stroke: '#27272a' }} tickLine={false} />
                    <YAxis tick={{ fontSize: 10, fill: '#71717a', fontFamily: 'JetBrains Mono, monospace' }} axisLine={false} tickLine={false} />
                    <Tooltip contentStyle={tooltipStyle} formatter={(v) => [`${v} ms`, 'Runtime']} />
                    <Bar dataKey="value" fill="#a855f7" radius={[3, 3, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="bg-[#111114] border border-zinc-800/80 rounded-xl p-4">
              <h2 className="text-xs font-semibold text-zinc-200 mb-3">Active Utilization (%)</h2>
              <div className="h-[190px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={utilChart} margin={{ top: 4, right: 6, left: -16, bottom: 2 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#27272a" vertical={false} />
                    <XAxis dataKey="name" tick={{ fontSize: 10, fill: '#a1a1aa' }} axisLine={{ stroke: '#27272a' }} tickLine={false} />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 10, fill: '#71717a', fontFamily: 'JetBrains Mono, monospace' }} axisLine={false} tickLine={false} />
                    <Tooltip contentStyle={tooltipStyle} formatter={(v) => [`${v}%`, 'Utilization']} />
                    <Bar dataKey="value" fill="#06b6d4" radius={[3, 3, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Ranked Table */}
          <div className="bg-[#111114] border border-zinc-800/80 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-zinc-800 bg-[#0c0c0f] text-left text-zinc-400 font-medium">
                    <th className="py-2.5 px-4">Algorithm</th>
                    <th className="py-2.5 px-3 text-right">Distance</th>
                    <th className="py-2.5 px-3 text-right">vs Worst</th>
                    <th className="py-2.5 px-3 text-right">Est. Cost</th>
                    <th className="py-2.5 px-3 text-right">Travel Time</th>
                    <th className="py-2.5 px-3 text-right">Vehicles</th>
                    <th className="py-2.5 px-3 text-right">Util (%)</th>
                    <th className="py-2.5 px-3 text-right">Runtime</th>
                    <th className="py-2.5 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-800/60 tabular-nums">
                  {[...succeeded]
                    .sort((a, b) => a.run.totalDistance - b.run.totalDistance)
                    .map(({ algorithm, name, run }) => {
                      const isBest = best?.algorithm === algorithm;
                      const diffPct =
                        worstDist && worstDist > 0
                          ? ((worstDist - run.totalDistance) / worstDist) * 100
                          : 0;
                      const isActive = activeRunId === run.id;
                      return (
                        <tr key={algorithm} className="hover:bg-zinc-900/60">
                          <td className="py-3 px-4">
                            <div className="font-medium text-zinc-100">{name}</div>
                            <div className="text-[11px] text-zinc-500 mt-0.5">
                              {isBest ? 'Best feasible' : `${run.iterations} iterations`} ·{' '}
                              {run.feasible ? 'Feasible' : 'Infeasible'}
                            </div>
                          </td>
                          <td className="py-3 px-3 text-right font-mono font-semibold text-zinc-100 whitespace-nowrap">
                            {run.totalDistance.toFixed(2)} {distanceUnit}
                          </td>
                          <td
                            className={`py-3 px-3 text-right font-mono whitespace-nowrap ${
                              diffPct > 0.05 ? 'text-emerald-400' : 'text-zinc-500'
                            }`}
                          >
                            {diffPct > 0.05 ? `-${diffPct.toFixed(1)}%` : '—'}
                          </td>
                          <td className="py-3 px-3 text-right font-mono text-zinc-200 whitespace-nowrap">
                            {formatInr(run.costSummary.totalEstimatedCost, true)}
                          </td>
                          <td className="py-3 px-3 text-right font-mono text-zinc-300 whitespace-nowrap">
                            {formatDurationMin(run.totalDurationMin)}
                          </td>
                          <td className="py-3 px-3 text-right font-mono text-zinc-300">
                            {run.vehiclesUsed}/{run.totalVehicles}
                          </td>
                          <td className="py-3 px-3 text-right font-mono text-zinc-300">
                            {run.vehicleUtilizationPct.toFixed(1)}%
                          </td>
                          <td className="py-3 px-3 text-right font-mono text-zinc-400 whitespace-nowrap">
                            {run.runtimeMs.toFixed(1)} ms
                          </td>
                          <td className="py-3 px-4 text-right">
                            <button
                              type="button"
                              onClick={() => onInspectRun(run)}
                              className={`px-2.5 py-1 text-xs font-medium rounded-md whitespace-nowrap transition-colors ${
                                isActive
                                  ? 'bg-zinc-800 text-zinc-400'
                                  : 'bg-zinc-100 text-zinc-950 hover:bg-white'
                              }`}
                            >
                              {isActive ? 'Active' : 'Inspect'}
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
