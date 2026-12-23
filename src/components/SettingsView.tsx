import { Plus, RotateCcw, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { FUEL_TYPES } from '../data/presets';
import type { CoordinateMode, DistanceUnit, FuelType, WorkspaceConfig } from '../types';

interface SettingsViewProps {
  workspace: WorkspaceConfig;
  workspaceCount: number;
  onUpdateWorkspace: (patch: Partial<WorkspaceConfig>) => void;
  onCreateWorkspace: (name: string, mode: CoordinateMode) => void;
  onDeleteWorkspace: () => void;
  onResetAllData: () => void;
}

export default function SettingsView({
  workspace,
  workspaceCount,
  onUpdateWorkspace,
  onCreateWorkspace,
  onDeleteWorkspace,
  onResetAllData,
}: SettingsViewProps) {
  const [newName, setNewName] = useState('');
  const [newMode, setNewMode] = useState<CoordinateMode>('geo');

  const updateFuelPrice = (fuel: FuelType, value: number) => {
    onUpdateWorkspace({
      fuelPrices: {
        ...workspace.fuelPrices,
        [fuel]: Number.isFinite(value) && value >= 0 ? value : 0,
      },
    });
  };

  const handleCreate = () => {
    const trimmed = newName.trim();
    if (!trimmed) return;
    onCreateWorkspace(trimmed, newMode);
    setNewName('');
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <h1 className="text-lg font-semibold tracking-tight text-zinc-50">Settings</h1>

      {/* Workspace Profile */}
      <div className="bg-[#111114] border border-zinc-800/80 rounded-xl p-5 space-y-4">
        <h2 className="text-sm font-semibold text-zinc-100">Workspace Profile</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label className="block text-xs text-zinc-400">Workspace Name</label>
            <input
              type="text"
              value={workspace.name}
              onChange={(e) => onUpdateWorkspace({ name: e.target.value })}
              className="w-full px-3 py-2 text-xs bg-zinc-950 border border-zinc-800 rounded-lg text-zinc-100 focus:outline-none focus:border-zinc-500"
            />
          </div>
          <div className="space-y-1.5">
            <label className="block text-xs text-zinc-400">Coordinate Mode</label>
            <select
              value={workspace.coordinateMode}
              onChange={(e) =>
                onUpdateWorkspace({ coordinateMode: e.target.value as CoordinateMode })
              }
              className="w-full px-3 py-2 text-xs bg-zinc-950 border border-zinc-800 rounded-lg text-zinc-100 focus:outline-none focus:border-zinc-500"
            >
              <option value="geo">Geographic (Lat/Lng)</option>
              <option value="planar">Planar (X/Y)</option>
            </select>
          </div>
          <div className="md:col-span-2 space-y-1.5">
            <label className="block text-xs text-zinc-400">Description</label>
            <textarea
              rows={2}
              value={workspace.description}
              onChange={(e) => onUpdateWorkspace({ description: e.target.value })}
              className="w-full px-3 py-2 text-xs bg-zinc-950 border border-zinc-800 rounded-lg text-zinc-100 focus:outline-none focus:border-zinc-500"
            />
          </div>
        </div>
      </div>

      {/* Routing & Cost Defaults */}
      <div className="bg-[#111114] border border-zinc-800/80 rounded-xl p-5 space-y-4">
        <h2 className="text-sm font-semibold text-zinc-100">Distance, Speed &amp; Default Costs</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="space-y-1.5">
            <label className="block text-xs text-zinc-400">Distance Unit</label>
            <select
              value={workspace.distanceUnit}
              onChange={(e) =>
                onUpdateWorkspace({ distanceUnit: e.target.value as DistanceUnit })
              }
              className="w-full px-3 py-2 text-xs bg-zinc-950 border border-zinc-800 rounded-lg text-zinc-100 focus:outline-none focus:border-zinc-500"
            >
              <option value="km">Kilometers (km)</option>
              <option value="mi">Miles (mi)</option>
            </select>
          </div>
          <div className="space-y-1.5">
            <label className="block text-xs text-zinc-400">Speed (km/h)</label>
            <input
              type="number"
              min={1}
              max={200}
              value={workspace.avgSpeedKmh}
              onChange={(e) =>
                onUpdateWorkspace({ avgSpeedKmh: Math.max(1, Number(e.target.value) || 30) })
              }
              className="w-full px-3 py-2 text-xs font-mono tabular-nums bg-zinc-950 border border-zinc-800 rounded-lg text-zinc-100 focus:outline-none focus:border-zinc-500"
            />
          </div>
          <div className="space-y-1.5">
            <label className="block text-xs text-zinc-400">Fallback Cost / Unit (₹)</label>
            <input
              type="number"
              min={0}
              step={0.5}
              value={workspace.costPerUnit}
              onChange={(e) =>
                onUpdateWorkspace({ costPerUnit: Math.max(0, Number(e.target.value) || 0) })
              }
              className="w-full px-3 py-2 text-xs font-mono tabular-nums bg-zinc-950 border border-zinc-800 rounded-lg text-zinc-100 focus:outline-none focus:border-zinc-500"
            />
          </div>
          <div className="space-y-1.5">
            <label className="block text-xs text-zinc-400">Fixed Vehicle Cost (₹)</label>
            <input
              type="number"
              min={0}
              step={10}
              value={workspace.fixedVehicleCost}
              onChange={(e) =>
                onUpdateWorkspace({ fixedVehicleCost: Math.max(0, Number(e.target.value) || 0) })
              }
              className="w-full px-3 py-2 text-xs font-mono tabular-nums bg-zinc-950 border border-zinc-800 rounded-lg text-zinc-100 focus:outline-none focus:border-zinc-500"
            />
          </div>
        </div>
      </div>

      {/* Fuel Prices (INR) */}
      <div className="bg-[#111114] border border-zinc-800/80 rounded-xl p-5 space-y-4">
        <h2 className="text-sm font-semibold text-zinc-100">Fuel &amp; Energy Prices (₹ INR)</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {FUEL_TYPES.map((ft) => (
            <div key={ft.id} className="space-y-1.5">
              <label className="block text-xs text-zinc-400">
                {ft.label} (₹ / {ft.unit})
              </label>
              <input
                type="number"
                min={0}
                step={0.5}
                value={workspace.fuelPrices[ft.id]}
                onChange={(e) => updateFuelPrice(ft.id, parseFloat(e.target.value))}
                className="w-full px-3 py-2 text-xs font-mono tabular-nums bg-zinc-950 border border-zinc-800 rounded-lg text-zinc-100 focus:outline-none focus:border-zinc-500"
              />
            </div>
          ))}
        </div>
      </div>

      {/* Manage Workspaces */}
      <div className="bg-[#111114] border border-zinc-800/80 rounded-xl p-5 space-y-4">
        <h2 className="text-sm font-semibold text-zinc-100">Workspaces</h2>
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            placeholder="New workspace name..."
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            className="flex-1 min-w-[200px] px-3 py-2 text-xs bg-zinc-950 border border-zinc-800 rounded-lg text-zinc-100 focus:outline-none focus:border-zinc-500"
          />
          <select
            value={newMode}
            onChange={(e) => setNewMode(e.target.value as CoordinateMode)}
            className="px-3 py-2 text-xs bg-zinc-950 border border-zinc-800 rounded-lg text-zinc-100 focus:outline-none focus:border-zinc-500"
          >
            <option value="geo">Geographic (Lat/Lng)</option>
            <option value="planar">Planar (X/Y)</option>
          </select>
          <button
            type="button"
            onClick={handleCreate}
            disabled={!newName.trim()}
            className="px-3.5 py-2 text-xs font-semibold bg-zinc-100 text-zinc-950 rounded-lg hover:bg-white disabled:opacity-40 transition-colors flex items-center gap-1.5 whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            Create
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-3 border-t border-zinc-800">
          <button
            type="button"
            onClick={onDeleteWorkspace}
            disabled={workspaceCount <= 1}
            className="px-3 py-1.5 text-xs font-medium border border-red-900/60 text-red-400 rounded-lg hover:bg-red-950/50 disabled:opacity-30 transition-colors flex items-center gap-1.5"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Delete Current Workspace
          </button>
          <button
            type="button"
            onClick={onResetAllData}
            className="px-3 py-1.5 text-xs font-medium border border-zinc-800 text-zinc-300 rounded-lg hover:bg-zinc-800 transition-colors flex items-center gap-1.5"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Restore Default Workspaces
          </button>
        </div>
      </div>
    </div>
  );
}
