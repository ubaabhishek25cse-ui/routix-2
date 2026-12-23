import { AlertTriangle, ChevronDown, ChevronRight, Download } from 'lucide-react';
import { useState } from 'react';
import { formatDurationMin, formatInr, getFuelMeta } from '../data/presets';
import type { OptimizationRun } from '../types';

interface RouteManifestViewProps {
  run: OptimizationRun | null;
  onExportCsv: () => void;
  onExportJson: () => void;
  onShowOnMap: (vehicleCode: string) => void;
}

function fmtClock(min: number): string {
  const total = ((Math.round(min) % 1440) + 1440) % 1440;
  const h = Math.floor(total / 60);
  const m = total % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export default function RouteManifestView({
  run,
  onExportCsv,
  onExportJson,
  onShowOnMap,
}: RouteManifestViewProps) {
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  if (!run) {
    return (
      <div className="bg-[#111114] border border-zinc-800/80 rounded-xl p-10 text-center text-xs text-zinc-600">
        —
      </div>
    );
  }

  const cs = run.costSummary;
  const isOpen = (code: string, used: boolean) =>
    expanded[code] !== undefined ? expanded[code] : used;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-zinc-50">Results</h1>
          <p className="text-xs text-zinc-400 mt-0.5 tabular-nums">
            {run.algorithmName} · {run.vehiclesUsed}/{run.totalVehicles} vehicles ·{' '}
            {run.totalDistance.toFixed(2)} {run.distanceUnit} ·{' '}
            {formatDurationMin(run.totalDurationMin)}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onExportCsv}
            className="px-3 py-1.5 text-xs font-medium border border-zinc-700 text-zinc-200 rounded-lg hover:bg-zinc-800 transition-colors flex items-center gap-1.5 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={onExportJson}
            className="px-3 py-1.5 text-xs font-medium border border-zinc-700 text-zinc-200 rounded-lg hover:bg-zinc-800 transition-colors flex items-center gap-1.5 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Export JSON
          </button>
        </div>
      </div>

      {/* Cost & Notes Summary Strip */}
      <div className="bg-[#111114] border border-zinc-800/80 rounded-xl p-5">
        <h2 className="text-sm font-semibold text-zinc-100 mb-3">Cost Breakdown (INR ₹)</h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4 text-xs tabular-nums">
          <div>
            <div className="text-zinc-500">Fuel / Energy</div>
            <div className="font-mono text-sm font-semibold text-zinc-100 mt-0.5">
              {formatInr(cs.totalFuelCost)}
            </div>
          </div>
          <div>
            <div className="text-zinc-500">Driver Wages</div>
            <div className="font-mono text-sm font-semibold text-zinc-100 mt-0.5">
              {formatInr(cs.totalDriverCost)}
            </div>
          </div>
          <div>
            <div className="text-zinc-500">Maintenance</div>
            <div className="font-mono text-sm font-semibold text-zinc-100 mt-0.5">
              {formatInr(cs.totalMaintenanceCost)}
            </div>
          </div>
          <div>
            <div className="text-zinc-500">Fixed Cost</div>
            <div className="font-mono text-sm font-semibold text-zinc-100 mt-0.5">
              {formatInr(cs.totalFixedCost)}
            </div>
          </div>
          <div>
            <div className="text-zinc-500">Other Expenses</div>
            <div className="font-mono text-sm font-semibold text-zinc-100 mt-0.5">
              {formatInr(cs.totalOtherExpense)}
            </div>
          </div>
          <div>
            <div className="text-zinc-400 font-medium">Total Estimated</div>
            <div className="font-mono text-base font-semibold text-emerald-400 mt-0.5">
              {formatInr(cs.totalEstimatedCost)}
            </div>
          </div>
        </div>
        {cs.incompleteVehicles.length > 0 && (
          <p className="mt-3 pt-3 border-t border-zinc-800/70 text-[11px] text-amber-300/90">
            Fallback distance rate applied for vehicle(s) missing fuel/mileage settings:{' '}
            <span className="font-mono">{cs.incompleteVehicles.join(', ')}</span>
          </p>
        )}
      </div>

      {/* Expandable Route Cards */}
      <div className="space-y-3">
        {run.routes.map((r) => {
          const open = isOpen(r.vehicleCode, r.used);
          const fuelMeta = getFuelMeta(r.fuelType);
          return (
            <div
              key={r.vehicleCode}
              className="bg-[#111114] border border-zinc-800/80 rounded-xl overflow-hidden"
            >
              <button
                type="button"
                onClick={() =>
                  setExpanded((prev) => ({
                    ...prev,
                    [r.vehicleCode]: !open,
                  }))
                }
                className="w-full px-4 py-3 flex flex-wrap items-center justify-between gap-3 hover:bg-zinc-900/60 transition-colors text-left"
              >
                <div className="flex items-center gap-3 min-w-0">
                  {open ? (
                    <ChevronDown className="w-4 h-4 text-zinc-500 shrink-0" />
                  ) : (
                    <ChevronRight className="w-4 h-4 text-zinc-500 shrink-0" />
                  )}
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: r.used ? r.color : '#3f3f46' }}
                  />
                  <span className="font-mono text-sm font-semibold text-zinc-100">
                    {r.vehicleCode}
                  </span>
                  <span className="text-xs text-zinc-400">
                    {r.depotCode} · {r.vehicleType ?? r.vehicleName}
                    {fuelMeta ? ` · ${fuelMeta.label}` : ''} · {r.used ? 'Active' : 'Idle'}
                  </span>
                  {r.violations.length > 0 && (
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-4 text-xs text-zinc-300 tabular-nums">
                  <span>{r.numStops} stops</span>
                  <span>
                    {r.load}/{r.capacity} ({r.utilizationPct.toFixed(1)}%)
                  </span>
                  <span className="font-mono text-zinc-400">
                    {formatDurationMin(r.durationMin)}
                  </span>
                  <span className="font-mono text-zinc-200">
                    {formatInr(r.cost.totalEstimatedCost, true)}
                  </span>
                  <span className="font-mono font-semibold text-zinc-50">
                    {r.distance.toFixed(2)} {run.distanceUnit}
                  </span>
                </div>
              </button>

              {open && (
                <div className="border-t border-zinc-800">
                  <div className="px-4 py-2.5 bg-[#0c0c0f] flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="text-zinc-400 min-w-0">
                      <span className="font-medium text-zinc-200 mr-2">Route:</span>
                      <span className="font-mono text-zinc-300 break-words">{r.routeString}</span>
                    </div>
                    {r.used && (
                      <button
                        type="button"
                        onClick={() => onShowOnMap(r.vehicleCode)}
                        className="text-sky-400 hover:underline whitespace-nowrap"
                      >
                        Show on map
                      </button>
                    )}
                  </div>

                  {r.used && (
                    <div className="px-4 py-2.5 border-t border-zinc-800/70 flex flex-wrap gap-x-6 gap-y-1 text-[11px] text-zinc-400 tabular-nums">
                      <span>
                        Fuel:{' '}
                        <strong className="text-zinc-200 font-mono">
                          {formatInr(r.cost.fuelCost)}
                        </strong>
                        {r.cost.fuelUsedUnits != null && r.cost.fuelUnit
                          ? ` (${r.cost.fuelUsedUnits.toFixed(2)} ${r.cost.fuelUnit})`
                          : ''}
                      </span>
                      <span>
                        Driver:{' '}
                        <strong className="text-zinc-200 font-mono">
                          {formatInr(r.cost.driverCost)}
                        </strong>
                      </span>
                      <span>
                        Maint:{' '}
                        <strong className="text-zinc-200 font-mono">
                          {formatInr(r.cost.maintenanceCost)}
                        </strong>
                      </span>
                      <span>
                        Fixed:{' '}
                        <strong className="text-zinc-200 font-mono">
                          {formatInr(r.cost.fixedCost)}
                        </strong>
                      </span>
                      <span>
                        Other:{' '}
                        <strong className="text-zinc-200 font-mono">
                          {formatInr(r.cost.otherExpense)}
                        </strong>
                      </span>
                    </div>
                  )}

                  {r.violations.length > 0 && (
                    <div className="px-4 py-2 bg-amber-950/30 border-t border-amber-900/50 text-[11px] text-amber-300 font-mono">
                      {r.violations.join(' · ')}
                    </div>
                  )}

                  {r.customers.length > 0 ? (
                    <div className="overflow-x-auto">
                      <table className="w-full text-xs">
                        <thead>
                          <tr className="border-t border-b border-zinc-800 text-left text-zinc-500 font-medium">
                            <th className="py-2 px-4 w-14">Seq</th>
                            <th className="py-2 px-2 w-20">Stop</th>
                            <th className="py-2 px-2">Location</th>
                            <th className="py-2 px-2">Priority</th>
                            <th className="py-2 px-2">ETA</th>
                            <th className="py-2 px-2">Window</th>
                            <th className="py-2 px-2 text-right">Demand</th>
                            <th className="py-2 px-2 text-right">Load</th>
                            <th className="py-2 px-2 text-right">Leg</th>
                            <th className="py-2 px-4 text-right">Cum.</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-zinc-800/60 tabular-nums">
                          {r.customers.map((s) => (
                            <tr key={s.code} className="hover:bg-zinc-900/40">
                              <td className="py-2 px-4 font-mono text-zinc-500">#{s.sequence}</td>
                              <td className="py-2 px-2 font-mono font-semibold text-zinc-100">
                                {s.code}
                              </td>
                              <td className="py-2 px-2 text-zinc-300">{s.name}</td>
                              <td
                                className={`py-2 px-2 ${
                                  s.priority === 'critical'
                                    ? 'text-red-400 font-medium'
                                    : s.priority === 'high'
                                      ? 'text-amber-400'
                                      : 'text-zinc-500'
                                }`}
                              >
                                {s.priority}
                              </td>
                              <td className="py-2 px-2 font-mono text-zinc-300">
                                {fmtClock(s.etaMin)}
                              </td>
                              <td
                                className={`py-2 px-2 font-mono ${
                                  s.windowViolation ? 'text-red-400' : 'text-zinc-500'
                                }`}
                              >
                                {s.timeWindowStart || s.timeWindowEnd
                                  ? `${s.timeWindowStart ?? '—'}–${s.timeWindowEnd ?? '—'}`
                                  : '—'}
                              </td>
                              <td className="py-2 px-2 text-right font-mono text-zinc-300">
                                {s.demand}
                              </td>
                              <td className="py-2 px-2 text-right font-mono text-zinc-400">
                                {s.cumulativeLoad}/{r.capacity}
                              </td>
                              <td className="py-2 px-2 text-right font-mono text-zinc-300">
                                {s.legDistance.toFixed(2)}
                              </td>
                              <td className="py-2 px-4 text-right font-mono text-zinc-100 font-medium">
                                {s.cumulativeDistance.toFixed(2)}
                              </td>
                            </tr>
                          ))}
                          <tr className="bg-[#0c0c0f] text-zinc-400">
                            <td className="py-2 px-4 font-mono">End</td>
                            <td className="py-2 px-2 font-mono font-semibold text-zinc-100">
                              {r.depotCode}
                            </td>
                            <td className="py-2 px-2" colSpan={5}>
                              Return to {r.depotName}
                            </td>
                            <td className="py-2 px-2 text-right font-mono">
                              {r.load}/{r.capacity}
                            </td>
                            <td className="py-2 px-2 text-right font-mono">
                              {r.returnLegDistance.toFixed(2)}
                            </td>
                            <td className="py-2 px-4 text-right font-mono font-semibold text-zinc-50">
                              {r.distance.toFixed(2)}
                            </td>
                          </tr>
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <div className="px-4 py-4 text-xs text-zinc-500">
                      No customers assigned to this vehicle.
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
