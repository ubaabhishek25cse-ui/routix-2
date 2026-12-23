import { Trash2 } from 'lucide-react';
import { formatDurationMin, formatInr } from '../data/presets';
import type { OptimizationRun } from '../types';

interface HistoryViewProps {
  runs: OptimizationRun[];
  activeRunId: string | null;
  onSelectRun: (run: OptimizationRun) => void;
  onDeleteRun: (runId: string) => void;
  onClearHistory: () => void;
}

export default function HistoryView({
  runs,
  activeRunId,
  onSelectRun,
  onDeleteRun,
  onClearHistory,
}: HistoryViewProps) {
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-lg font-semibold tracking-tight text-zinc-50">History</h1>
        {runs.length > 0 && (
          <button
            type="button"
            onClick={onClearHistory}
            className="px-3 py-1.5 text-xs font-medium border border-zinc-800 text-zinc-300 rounded-lg hover:bg-zinc-800 transition-colors"
          >
            Clear History
          </button>
        )}
      </div>

      {runs.length === 0 ? (
        <div className="bg-[#111114] border border-zinc-800/80 rounded-xl p-10 text-center text-xs text-zinc-600">
          —
        </div>
      ) : (
        <div className="bg-[#111114] border border-zinc-800/80 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-zinc-800 bg-[#0c0c0f] text-left text-zinc-400 font-medium">
                  <th className="py-2.5 px-4">Run</th>
                  <th className="py-2.5 px-3">Timestamp</th>
                  <th className="py-2.5 px-3 text-right">Distance</th>
                  <th className="py-2.5 px-3 text-right">Est. Cost</th>
                  <th className="py-2.5 px-3 text-right">Duration</th>
                  <th className="py-2.5 px-3 text-right">Fleet</th>
                  <th className="py-2.5 px-3 text-right">Util (%)</th>
                  <th className="py-2.5 px-3 text-right">Status</th>
                  <th className="py-2.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800/60 tabular-nums">
                {runs.map((run) => {
                  const active = run.id === activeRunId;
                  return (
                    <tr key={run.id} className="hover:bg-zinc-900/60">
                      <td className="py-3 px-4">
                        <div className="font-medium text-zinc-100">{run.label}</div>
                        <div className="text-[11px] text-zinc-500 font-mono">
                          {run.algorithmShortName} · seed {run.seed}
                        </div>
                      </td>
                      <td className="py-3 px-3 text-zinc-400 whitespace-nowrap font-mono">
                        {new Date(run.timestamp).toLocaleString()}
                      </td>
                      <td className="py-3 px-3 text-right font-mono text-zinc-100 font-semibold whitespace-nowrap">
                        {run.totalDistance.toFixed(2)} {run.distanceUnit}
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
                      <td
                        className={`py-3 px-3 text-right font-medium ${
                          run.feasible ? 'text-emerald-400' : 'text-red-400'
                        }`}
                      >
                        {run.feasible ? 'Feasible' : 'Error'}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => onSelectRun(run)}
                            className={`px-2.5 py-1 text-xs font-medium rounded-md whitespace-nowrap ${
                              active
                                ? 'bg-zinc-800 text-zinc-400'
                                : 'bg-zinc-100 text-zinc-950 hover:bg-white'
                            }`}
                          >
                            {active ? 'Loaded' : 'Load'}
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteRun(run.id)}
                            className="p-1 text-zinc-500 hover:text-red-400 rounded-md"
                            aria-label="Delete run"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
