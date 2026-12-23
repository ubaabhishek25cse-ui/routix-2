import { AlertCircle, CheckCircle2, Circle, Play } from 'lucide-react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatDurationMin, formatInr } from '../data/presets';
import { ALGORITHM_DEFINITIONS, createInitialPipelineSteps } from '../engine/cvrpSolver';
import type { OptimizationRun, SolverAlgorithm, WorkspaceConfig } from '../types';

interface OptimizeViewProps {
  workspace: WorkspaceConfig;
  selectedAlgorithm: SolverAlgorithm;
  onSelectAlgorithm: (alg: SolverAlgorithm) => void;
  timeBudgetSec: number;
  onChangeTimeBudget: (sec: number) => void;
  seed: number;
  onChangeSeed: (seed: number) => void;
  currentRun: OptimizationRun | null;
  onRunOptimize: () => void;
  onOpenResults: () => void;
}

export default function OptimizeView({
  workspace,
  selectedAlgorithm,
  onSelectAlgorithm,
  timeBudgetSec,
  onChangeTimeBudget,
  seed,
  onChangeSeed,
  currentRun,
  onRunOptimize,
  onOpenResults,
}: OptimizeViewProps) {
  const steps = currentRun?.pipelineSteps ?? createInitialPipelineSteps();
  const activeDef = ALGORITHM_DEFINITIONS.find((a) => a.id === selectedAlgorithm);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-lg font-semibold tracking-tight text-zinc-50">Optimize</h1>
        <div className="flex items-center gap-2">
          {currentRun && currentRun.feasible && (
            <button
              type="button"
              onClick={onOpenResults}
              className="px-3.5 py-2 text-xs font-medium border border-zinc-700 text-zinc-200 rounded-lg hover:bg-zinc-800 transition-colors whitespace-nowrap"
            >
              View Results
            </button>
          )}
          <button
            type="button"
            onClick={onRunOptimize}
            className="px-4 py-2 text-xs font-semibold bg-zinc-100 text-zinc-950 rounded-lg hover:bg-white transition-colors whitespace-nowrap flex items-center gap-1.5"
          >
            <Play className="w-3.5 h-3.5" />
            Run Optimization
          </button>
        </div>
      </div>

      {/* Algorithm Selection Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
        {ALGORITHM_DEFINITIONS.map((alg) => {
          const active = alg.id === selectedAlgorithm;
          return (
            <button
              key={alg.id}
              type="button"
              onClick={() => onSelectAlgorithm(alg.id)}
              className={`text-left p-4 rounded-xl border transition-colors ${
                active
                  ? 'bg-zinc-900 border-zinc-400 text-zinc-50'
                  : 'bg-[#111114] border-zinc-800/80 text-zinc-300 hover:border-zinc-700'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold">{alg.shortName}</span>
                <span className="text-[11px] text-zinc-500">{alg.category}</span>
              </div>
              <p className="text-xs text-zinc-400 mt-1.5 leading-relaxed">{alg.description}</p>
            </button>
          );
        })}
      </div>

      {/* Parameters + 7-Step Pipeline */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <div className="lg:col-span-5 bg-[#111114] border border-zinc-800/80 rounded-xl p-5 space-y-5">
          <div>
            <h2 className="text-sm font-semibold text-zinc-100">Parameters</h2>
            <p className="text-xs text-zinc-500 mt-0.5">
              {selectedAlgorithm === 'hybrid' && currentRun?.selectedAlgorithmName
                ? `Auto → ${currentRun.selectedAlgorithmName}`
                : activeDef?.shortName}
            </p>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="opt-budget" className="text-zinc-300">
                Time Budget
              </label>
              <span className="font-mono text-zinc-100 tabular-nums">{timeBudgetSec}s</span>
            </div>
            <input
              id="opt-budget"
              type="range"
              min={1}
              max={15}
              step={1}
              value={timeBudgetSec}
              disabled={!activeDef?.supportsTimeBudget}
              onChange={(e) => onChangeTimeBudget(Number(e.target.value))}
              className="w-full accent-zinc-200 disabled:opacity-40"
            />
            <div className="flex justify-between text-[10px] font-mono text-zinc-500">
              <span>1s</span>
              <span>{activeDef?.supportsTimeBudget ? '15s' : 'Deterministic'}</span>
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="opt-seed" className="block text-xs text-zinc-300">
              Random Seed
            </label>
            <input
              id="opt-seed"
              type="number"
              value={seed}
              onChange={(e) => onChangeSeed(parseInt(e.target.value, 10) || 42)}
              className="w-full px-3 py-2 text-xs font-mono bg-zinc-950 border border-zinc-800 rounded-lg text-zinc-100 focus:outline-none focus:border-zinc-500 tabular-nums"
            />
          </div>

          {currentRun && (
            <div className="pt-4 border-t border-zinc-800 grid grid-cols-2 gap-3 text-xs tabular-nums">
              <div>
                <div className="text-zinc-500">Distance</div>
                <div className="font-mono text-sm font-semibold text-zinc-100 mt-0.5">
                  {currentRun.totalDistance.toFixed(2)} {workspace.distanceUnit}
                </div>
              </div>
              <div>
                <div className="text-zinc-500">Est. Cost</div>
                <div className="font-mono text-sm font-semibold text-zinc-100 mt-0.5">
                  {formatInr(currentRun.costSummary.totalEstimatedCost)}
                </div>
              </div>
              <div>
                <div className="text-zinc-500">Travel Time</div>
                <div className="font-mono text-zinc-200 mt-0.5">
                  {formatDurationMin(currentRun.totalDurationMin)}
                </div>
              </div>
              <div>
                <div className="text-zinc-500">Runtime</div>
                <div className="font-mono text-zinc-200 mt-0.5">
                  {currentRun.runtimeMs.toFixed(1)} ms
                </div>
              </div>
            </div>
          )}
        </div>

        {/* 7-Step Pipeline */}
        <div className="lg:col-span-7 bg-[#111114] border border-zinc-800/80 rounded-xl p-5 flex flex-col">
          <h2 className="text-sm font-semibold text-zinc-100 mb-3">Execution Pipeline</h2>
          <div className="divide-y divide-zinc-800/70">
            {steps.map((step) => (
              <div key={step.id} className="py-2.5 flex items-center justify-between gap-4 text-xs">
                <div className="flex items-center gap-2.5 min-w-0">
                  {step.status === 'done' ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  ) : step.status === 'error' ? (
                    <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
                  ) : (
                    <Circle className="w-4 h-4 text-zinc-600 shrink-0" />
                  )}
                  <span className="text-zinc-200 truncate">{step.label}</span>
                </div>
                <span
                  className={`text-[11px] font-mono text-right truncate max-w-[55%] ${
                    step.status === 'error' ? 'text-red-400' : 'text-zinc-500'
                  }`}
                >
                  {step.detail}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Convergence + Adaptive Selection Details */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <div className="lg:col-span-7 bg-[#111114] border border-zinc-800/80 rounded-xl p-5">
          <h2 className="text-sm font-semibold text-zinc-100 mb-3">Convergence</h2>
          {currentRun && currentRun.convergence.length > 0 ? (
            <div className="h-[220px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={currentRun.convergence} margin={{ top: 6, right: 12, left: -12, bottom: 2 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#27272a" vertical={false} />
                  <XAxis
                    dataKey="iteration"
                    tick={{ fontSize: 10.5, fill: '#71717a', fontFamily: 'JetBrains Mono, monospace' }}
                    axisLine={{ stroke: '#27272a' }}
                    tickLine={false}
                  />
                  <YAxis
                    domain={['auto', 'auto']}
                    tick={{ fontSize: 10.5, fill: '#71717a', fontFamily: 'JetBrains Mono, monospace' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      background: '#111114',
                      border: '1px solid #27272a',
                      borderRadius: '8px',
                      fontSize: '12px',
                      color: '#f4f4f5',
                    }}
                    formatter={(val) => [`${Number(val).toFixed(2)} ${workspace.distanceUnit}`, 'Best Distance']}
                  />
                  <Line
                    type="stepAfter"
                    dataKey="bestDistance"
                    stroke="#3b82f6"
                    strokeWidth={2}
                    dot={{ r: 2.5, fill: '#3b82f6' }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="h-[220px] flex items-center justify-center text-xs text-zinc-600">—</div>
          )}
        </div>

        <div className="lg:col-span-5 bg-[#111114] border border-zinc-800/80 rounded-xl p-5 flex flex-col">
          <h2 className="text-sm font-semibold text-zinc-100 mb-3">Auto-Selection</h2>
          {currentRun?.adaptiveNotes && currentRun.adaptiveNotes.length > 0 ? (
            <ul className="space-y-2 text-xs text-zinc-300 font-mono">
              {currentRun.adaptiveNotes.map((note, idx) => (
                <li
                  key={idx}
                  className={`pb-2 border-b border-zinc-800/60 last:border-b-0 ${
                    note.startsWith('Selected:') ? 'text-emerald-400 font-semibold' : ''
                  }`}
                >
                  {note}
                </li>
              ))}
            </ul>
          ) : (
            <div className="text-xs text-zinc-600">—</div>
          )}
          {currentRun && currentRun.warnings.length > 0 && (
            <div className="mt-auto pt-4 border-t border-zinc-800 space-y-1">
              <div className="text-xs font-medium text-amber-400">Constraint Warnings</div>
              {currentRun.warnings.slice(0, 5).map((w, idx) => (
                <div key={idx} className="text-[11px] text-amber-200/80 font-mono">
                  {w}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
