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
import type { VehicleRoute } from '../types';

interface UtilizationChartProps {
  routes: VehicleRoute[];
  focusedVehicleCode: string | null;
  onFocusVehicle: (code: string | null) => void;
}

export default function UtilizationChart({
  routes,
  focusedVehicleCode,
  onFocusVehicle,
}: UtilizationChartProps) {
  const data = routes.map((r) => ({
    label: r.vehicleCode,
    depot: r.depotCode,
    load: r.load,
    remaining: Math.max(0, r.capacity - r.load),
    capacity: r.capacity,
    utilizationPct: r.utilizationPct,
    color: r.color,
  }));

  return (
    <div className="h-[220px] w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 6, left: -20, bottom: 2 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#27272a" vertical={false} />
          <XAxis
            dataKey="label"
            tick={{ fontSize: 10.5, fill: '#a1a1aa', fontFamily: 'JetBrains Mono, monospace' }}
            axisLine={{ stroke: '#27272a' }}
            tickLine={false}
          />
          <YAxis
            tick={{ fontSize: 10.5, fill: '#71717a', fontFamily: 'JetBrains Mono, monospace' }}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip
            cursor={{ fill: 'rgba(255, 255, 255, 0.04)' }}
            content={({ active, payload }) => {
              if (!active || !payload || payload.length === 0) return null;
              const row = payload[0].payload;
              return (
                <div className="bg-[#111114] border border-zinc-700 rounded-lg px-3 py-2 shadow-xl text-xs">
                  <div className="font-semibold text-zinc-100 mb-1 font-mono">
                    {row.label} ({row.depot})
                  </div>
                  <div className="flex items-center justify-between gap-4 tabular-nums">
                    <span className="text-zinc-400">Assigned Load</span>
                    <span className="font-medium text-zinc-100">{row.load} units</span>
                  </div>
                  <div className="flex items-center justify-between gap-4 tabular-nums">
                    <span className="text-zinc-400">Spare Capacity</span>
                    <span className="font-medium text-zinc-300">{row.remaining} units</span>
                  </div>
                  <div className="flex items-center justify-between gap-4 pt-1 mt-1 border-t border-zinc-800 tabular-nums">
                    <span className="text-zinc-400">Utilization</span>
                    <span className="font-semibold text-zinc-50">
                      {row.utilizationPct.toFixed(1)}%
                    </span>
                  </div>
                </div>
              );
            }}
          />
          <Bar
            dataKey="load"
            stackId="cap"
            onClick={(_entry, index) => {
              const code = data[index]?.label;
              if (code) onFocusVehicle(focusedVehicleCode === code ? null : code);
            }}
            style={{ cursor: 'pointer' }}
          >
            {data.map((entry) => (
              <Cell
                key={entry.label}
                fill={entry.color}
                fillOpacity={
                  focusedVehicleCode === null || focusedVehicleCode === entry.label ? 0.95 : 0.25
                }
              />
            ))}
          </Bar>
          <Bar
            dataKey="remaining"
            stackId="cap"
            fill="#27272a"
            radius={[3, 3, 0, 0]}
            onClick={(_entry, index) => {
              const code = data[index]?.label;
              if (code) onFocusVehicle(focusedVehicleCode === code ? null : code);
            }}
            style={{ cursor: 'pointer' }}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
