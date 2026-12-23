import {
  AlertCircle,
  BarChart3,
  Database,
  History,
  LayoutDashboard,
  Menu,
  Play,
  Route,
  Settings,
  Sliders,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import CompareView from './components/CompareView';
import DataEditorView from './components/DataEditorView';
import HistoryView from './components/HistoryView';
import OptimizeView from './components/OptimizeView';
import RouteManifestView from './components/RouteManifestView';
import RouteMap from './components/RouteMap';
import SettingsView from './components/SettingsView';
import UtilizationChart from './components/UtilizationChart';
import {
  createInitialWorkspaces,
  DEFAULT_FUEL_PRICES,
  formatDurationMin,
  formatInr,
} from './data/presets';
import { ALGORITHM_DEFINITIONS, runOptimization } from './engine/cvrpSolver';
import { exportRoutesToCsv, triggerDownload } from './engine/importExport';
import type {
  ComparisonEntry,
  CoordinateMode,
  Customer,
  Depot,
  OptimizationRun,
  RoutixStore,
  SolverAlgorithm,
  Vehicle,
  WorkspaceConfig,
  WorkspaceState,
  WorkspaceTab,
} from './types';

const STORAGE_KEY = 'routix-workspaces-v3';

function loadInitialStore(): RoutixStore {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as RoutixStore;
      if (parsed && parsed.workspaces && Object.keys(parsed.workspaces).length > 0) {
        return parsed;
      }
    }
  } catch {
    // Ignore storage read errors
  }
  const workspaces = createInitialWorkspaces();
  const firstId = Object.keys(workspaces)[0];
  return { activeWorkspaceId: firstId, workspaces };
}

function nextNodeCode(prefix: string, existing: string[]): string {
  let max = 0;
  for (const id of existing) {
    const m = id.match(new RegExp(`^${prefix}(\\d+)$`, 'i'));
    if (m) max = Math.max(max, parseInt(m[1], 10));
  }
  return `${prefix}${max + 1}`;
}

const PRIMARY_NAV: Array<{ id: WorkspaceTab; label: string; icon: typeof LayoutDashboard }> = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'inputs', label: 'Data', icon: Database },
  { id: 'optimize', label: 'Optimize', icon: Sliders },
  { id: 'compare', label: 'Compare', icon: BarChart3 },
  { id: 'results', label: 'Results', icon: Route },
];

const SECONDARY_NAV: Array<{ id: WorkspaceTab; label: string; icon: typeof History }> = [
  { id: 'history', label: 'History', icon: History },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export default function App() {
  const [store, setStore] = useState<RoutixStore>(() => loadInitialStore());
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('overview');
  const [algorithm, setAlgorithm] = useState<SolverAlgorithm>('hybrid');
  const [timeBudgetSec, setTimeBudgetSec] = useState<number>(5);
  const [seed, setSeed] = useState<number>(42);
  const [activeRun, setActiveRun] = useState<OptimizationRun | null>(() => {
    const ws = store.workspaces[store.activeWorkspaceId];
    if (!ws) return null;
    if (ws.runs.length > 0) return ws.runs[0];
    return runOptimization(ws.workspace, ws.depots, ws.customers, ws.vehicles, {
      algorithm: 'hybrid',
      timeBudgetSec: 5,
      seed: 42,
    });
  });
  const [comparison, setComparison] = useState<ComparisonEntry[]>([]);
  const [focusedVehicleCode, setFocusedVehicleCode] = useState<string | null>(null);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const activeWs: WorkspaceState =
    store.workspaces[store.activeWorkspaceId] ?? Object.values(store.workspaces)[0];
  const allWorkspaces = Object.values(store.workspaces);

  // Persist to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
    } catch {
      // Ignore quota errors
    }
  }, [store]);

  // Auto-dismiss toast
  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 3200);
    return () => window.clearTimeout(t);
  }, [toast]);

  const updateActiveWorkspace = useCallback(
    (updater: (ws: WorkspaceState) => WorkspaceState) => {
      setStore((prev) => {
        const cur = prev.workspaces[prev.activeWorkspaceId];
        if (!cur) return prev;
        return {
          ...prev,
          workspaces: {
            ...prev.workspaces,
            [prev.activeWorkspaceId]: updater(cur),
          },
        };
      });
    },
    []
  );

  const showToast = useCallback((msg: string) => setToast(msg), []);

  const handleSwitchWorkspace = useCallback(
    (wsId: string) => {
      const target = store.workspaces[wsId];
      if (!target) return;
      setStore((prev) => ({ ...prev, activeWorkspaceId: wsId }));
      setComparison([]);
      setFocusedVehicleCode(null);
      const nextRun =
        target.runs.length > 0
          ? target.runs[0]
          : runOptimization(target.workspace, target.depots, target.customers, target.vehicles, {
              algorithm,
              timeBudgetSec,
              seed,
            });
      setActiveRun(nextRun);
      showToast(`Switched to "${target.workspace.name}".`);
    },
    [store.workspaces, algorithm, timeBudgetSec, seed, showToast]
  );

  const handleOptimize = useCallback(() => {
    const run = runOptimization(
      activeWs.workspace,
      activeWs.depots,
      activeWs.customers,
      activeWs.vehicles,
      { algorithm, timeBudgetSec, seed }
    );
    setActiveRun(run);
    setFocusedVehicleCode(null);
    updateActiveWorkspace((ws) => ({
      ...ws,
      runs: [run, ...ws.runs].slice(0, 30),
    }));
    showToast(
      run.feasible
        ? `${run.algorithm === 'hybrid' && run.selectedAlgorithmName ? `Auto → ${run.selectedAlgorithmName}` : run.algorithmShortName}: ${run.totalDistance.toFixed(2)} ${run.distanceUnit} · ${formatInr(run.costSummary.totalEstimatedCost, true)}`
        : run.errors[0] ?? 'Infeasible'
    );
  }, [activeWs, algorithm, timeBudgetSec, seed, updateActiveWorkspace, showToast]);

  const handleCompareAll = useCallback(() => {
    const nextComp: ComparisonEntry[] = [];
    let bestRun: OptimizationRun | null = null;
    const newRuns: OptimizationRun[] = [];

    for (const alg of ALGORITHM_DEFINITIONS) {
      const r = runOptimization(
        activeWs.workspace,
        activeWs.depots,
        activeWs.customers,
        activeWs.vehicles,
        {
          algorithm: alg.id,
          timeBudgetSec: Math.min(3, timeBudgetSec),
          seed,
          label: `${alg.shortName} · Compare #${seed}`,
        }
      );
      newRuns.push(r);
      nextComp.push({
        algorithm: alg.id,
        name: alg.name,
        shortName: alg.shortName,
        status: r.feasible ? 'success' : 'error',
        error: r.errors[0],
        run: r,
      });
      if (r.feasible && (!bestRun || r.totalDistance < bestRun.totalDistance)) {
        bestRun = r;
      }
    }

    setComparison(nextComp);
    if (bestRun) {
      setActiveRun(bestRun);
      setFocusedVehicleCode(null);
    }
    updateActiveWorkspace((ws) => ({
      ...ws,
      runs: [...newRuns, ...ws.runs].slice(0, 30),
    }));
    showToast(`Compared all ${ALGORITHM_DEFINITIONS.length} algorithms.`);
  }, [activeWs, timeBudgetSec, seed, updateActiveWorkspace, showToast]);

  const handleChangeDepots = useCallback(
    (next: Depot[]) => {
      updateActiveWorkspace((ws) => ({
        ...ws,
        depots: next,
        workspace: { ...ws.workspace, updatedAt: new Date().toISOString() },
      }));
      setActiveRun(null);
      setComparison([]);
    },
    [updateActiveWorkspace]
  );

  const handleChangeCustomers = useCallback(
    (next: Customer[]) => {
      updateActiveWorkspace((ws) => ({
        ...ws,
        customers: next,
        workspace: { ...ws.workspace, updatedAt: new Date().toISOString() },
      }));
      setActiveRun(null);
      setComparison([]);
    },
    [updateActiveWorkspace]
  );

  const handleChangeVehicles = useCallback(
    (next: Vehicle[]) => {
      updateActiveWorkspace((ws) => ({
        ...ws,
        vehicles: next,
        workspace: { ...ws.workspace, updatedAt: new Date().toISOString() },
      }));
      setActiveRun(null);
      setComparison([]);
    },
    [updateActiveWorkspace]
  );

  const handleUpdateWorkspaceConfig = useCallback(
    (patch: Partial<WorkspaceConfig>) => {
      updateActiveWorkspace((ws) => ({
        ...ws,
        workspace: { ...ws.workspace, ...patch, updatedAt: new Date().toISOString() },
      }));
    },
    [updateActiveWorkspace]
  );

  const handleCreateWorkspace = useCallback(
    (name: string, mode: CoordinateMode) => {
      const now = new Date().toISOString();
      const id = `ws-${Date.now()}`;
      const newWs: WorkspaceState = {
        workspace: {
          id,
          name,
          description: '',
          coordinateMode: mode,
          distanceUnit: 'km',
          costPerUnit: 18,
          fixedVehicleCost: 350,
          avgSpeedKmh: mode === 'geo' ? 30 : 40,
          fuelPrices: { ...DEFAULT_FUEL_PRICES },
          createdAt: now,
          updatedAt: now,
        },
        depots: [],
        customers: [],
        vehicles: [],
        runs: [],
      };
      setStore((prev) => ({
        activeWorkspaceId: id,
        workspaces: { ...prev.workspaces, [id]: newWs },
      }));
      setActiveRun(null);
      setComparison([]);
      setActiveTab('inputs');
      showToast(`Created workspace "${name}".`);
    },
    [showToast]
  );

  const handleDeleteWorkspace = useCallback(() => {
    if (allWorkspaces.length <= 1) return;
    const removedId = activeWs.workspace.id;
    const remaining = allWorkspaces.filter((w) => w.workspace.id !== removedId);
    const nextWs = remaining[0];
    setStore((prev) => {
      const copy = { ...prev.workspaces };
      delete copy[removedId];
      return { activeWorkspaceId: nextWs.workspace.id, workspaces: copy };
    });
    setActiveRun(nextWs.runs[0] ?? null);
    setComparison([]);
    showToast('Workspace removed.');
  }, [allWorkspaces, activeWs.workspace.id, showToast]);

  const handleResetAllData = useCallback(() => {
    const workspaces = createInitialWorkspaces();
    const firstId = Object.keys(workspaces)[0];
    const firstWs = workspaces[firstId];
    setStore({ activeWorkspaceId: firstId, workspaces });
    setComparison([]);
    setFocusedVehicleCode(null);
    setActiveRun(
      runOptimization(firstWs.workspace, firstWs.depots, firstWs.customers, firstWs.vehicles, {
        algorithm: 'hybrid',
        timeBudgetSec: 5,
        seed: 42,
      })
    );
    showToast('Default workspaces restored.');
  }, [showToast]);

  const handleImportDataset = useCallback(
    (data: {
      depots: Depot[];
      customers: Customer[];
      vehicles: Vehicle[];
      detectedMode: CoordinateMode;
    }) => {
      updateActiveWorkspace((ws) => ({
        ...ws,
        workspace: {
          ...ws.workspace,
          coordinateMode: data.detectedMode,
          sourceLabel: 'IMPORTED',
          updatedAt: new Date().toISOString(),
        },
        depots: data.depots,
        customers: data.customers,
        vehicles: data.vehicles,
      }));
      setActiveRun(null);
      setComparison([]);
      showToast(
        `Imported ${data.depots.length} depot(s), ${data.customers.length} stop(s), ${data.vehicles.length} vehicle(s).`
      );
    },
    [updateActiveWorkspace, showToast]
  );

  const handleAddPointFromMap = useCallback(
    (kind: 'customer' | 'depot', latOrY: number, lngOrX: number) => {
      const isGeo = activeWs.workspace.coordinateMode === 'geo';
      let nextDepots = activeWs.depots;
      let nextCustomers = activeWs.customers;
      let addedLabel = '';

      if (kind === 'customer') {
        const code = nextNodeCode(
          'C',
          activeWs.customers.map((c) => c.code)
        );
        nextCustomers = [
          ...activeWs.customers,
          {
            id: `cust-${Date.now()}`,
            code,
            name: `Stop ${code}`,
            x: lngOrX,
            y: latOrY,
            lat: isGeo ? latOrY : undefined,
            lng: isGeo ? lngOrX : undefined,
            demand: 8,
            eligibleDepots: [],
            priority: 'standard',
            serviceDurationMin: 10,
          },
        ];
        addedLabel = code;
      } else {
        const code = nextNodeCode(
          'D',
          activeWs.depots.map((d) => d.code)
        );
        nextDepots = [
          ...activeWs.depots,
          {
            id: `dep-${Date.now()}`,
            code,
            name: `Hub ${code}`,
            x: lngOrX,
            y: latOrY,
            lat: isGeo ? latOrY : undefined,
            lng: isGeo ? lngOrX : undefined,
            vehicles: 1,
            capacity: 50,
            active: true,
          },
        ];
        addedLabel = code;
      }

      updateActiveWorkspace((ws) => ({
        ...ws,
        depots: nextDepots,
        customers: nextCustomers,
        workspace: { ...ws.workspace, updatedAt: new Date().toISOString() },
      }));
      setComparison([]);

      const autoRun = runOptimization(
        activeWs.workspace,
        nextDepots,
        nextCustomers,
        activeWs.vehicles,
        { algorithm, timeBudgetSec, seed }
      );
      setActiveRun(autoRun);
      showToast(
        autoRun.feasible
          ? `Added ${addedLabel} · ${autoRun.totalDistance.toFixed(2)} ${autoRun.distanceUnit}`
          : `Added ${addedLabel}`
      );
    },
    [activeWs, algorithm, timeBudgetSec, seed, updateActiveWorkspace, showToast]
  );

  const handleExportCsv = useCallback(() => {
    if (!activeRun) return;
    triggerDownload(
      exportRoutesToCsv(activeRun),
      `routix-${activeWs.workspace.id}.csv`,
      'text/csv;charset=utf-8'
    );
  }, [activeRun, activeWs.workspace.id]);

  const handleExportJson = useCallback(() => {
    if (!activeRun) return;
    triggerDownload(
      JSON.stringify(
        {
          workspace: activeWs.workspace,
          depots: activeWs.depots,
          customers: activeWs.customers,
          vehicles: activeWs.vehicles,
          run: activeRun,
        },
        null,
        2
      ),
      `routix-${activeWs.workspace.id}.json`,
      'application/json'
    );
  }, [activeRun, activeWs]);

  const pageTitle =
    [...PRIMARY_NAV, ...SECONDARY_NAV].find((n) => n.id === activeTab)?.label ?? 'Overview';

  const sidebarNav = (
    <div className="flex flex-col h-full">
      <div className="flex h-14 items-center justify-between px-5">
        <button
          type="button"
          onClick={() => {
            setActiveTab('overview');
            setMobileNavOpen(false);
          }}
          className="text-left text-sm font-semibold tracking-[0.2em] text-zinc-50 hover:text-white transition whitespace-nowrap"
        >
          ROUTIX
        </button>
        <button
          type="button"
          onClick={() => setMobileNavOpen(false)}
          aria-label="Close navigation"
          className="lg:hidden rounded-lg p-1 text-zinc-400 hover:bg-zinc-800 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Workspace Selector */}
      <div className="px-3 pb-4">
        <select
          aria-label="Active workspace"
          value={activeWs.workspace.id}
          onChange={(e) => {
            handleSwitchWorkspace(e.target.value);
            setMobileNavOpen(false);
          }}
          className="w-full truncate rounded-lg border border-zinc-800 bg-zinc-900/80 px-2.5 py-2 text-xs text-zinc-200 focus:border-zinc-600 focus:outline-none"
        >
          {allWorkspaces.map((w) => (
            <option key={w.workspace.id} value={w.workspace.id}>
              {w.workspace.name}
            </option>
          ))}
        </select>
      </div>

      {/* Primary Nav */}
      <nav className="px-2 space-y-0.5 flex-1">
        {PRIMARY_NAV.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setActiveTab(item.id);
                setMobileNavOpen(false);
              }}
              className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                active
                  ? 'bg-zinc-800/90 text-zinc-50'
                  : 'text-zinc-400 hover:text-zinc-100 hover:bg-zinc-900'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              {item.label}
            </button>
          );
        })}

        <div className="pt-4 mt-4 border-t border-zinc-800/70 space-y-0.5">
          {SECONDARY_NAV.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveTab(item.id);
                  setMobileNavOpen(false);
                }}
                className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-zinc-800/90 text-zinc-50'
                    : 'text-zinc-400 hover:text-zinc-100 hover:bg-zinc-900'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                {item.label}
              </button>
            );
          })}
        </div>
      </nav>

      {/* Quiet Workspace Summary Footer */}
      <div className="px-4 py-3 border-t border-zinc-800/70 text-[11px] text-zinc-500 font-mono tabular-nums">
        {activeWs.depots.length}D · {activeWs.customers.length}C · {activeWs.vehicles.filter((v) => v.active).length}V
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen w-full bg-[#09090b] text-zinc-100">
      {/* Desktop Sidebar */}
      <aside className="hidden w-52 shrink-0 flex-col border-r border-zinc-800/70 bg-[#0c0c0f] lg:flex">
        {sidebarNav}
      </aside>

      {/* Mobile Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-black/70" onClick={() => setMobileNavOpen(false)} />
          <aside className="relative w-60 bg-[#0c0c0f] border-r border-zinc-800 h-full">
            {sidebarNav}
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex flex-1 flex-col min-w-0">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 flex h-13 items-center justify-between gap-4 border-b border-zinc-800/70 bg-[#09090b]/95 backdrop-blur px-4 lg:px-5">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation"
              className="lg:hidden rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-white"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="flex items-center gap-2 text-xs min-w-0">
              <span className="font-semibold text-zinc-100 whitespace-nowrap">{pageTitle}</span>
              {activeRun?.feasible && (
                <span className="hidden sm:inline text-zinc-500 font-mono tabular-nums whitespace-nowrap">
                  ·{' '}
                  {activeRun.algorithm === 'hybrid' && activeRun.selectedAlgorithmName
                    ? `Auto → ${activeRun.selectedAlgorithmName}`
                    : activeRun.algorithmShortName}{' '}
                  · {activeRun.runtimeMs.toFixed(0)}ms
                </span>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={handleOptimize}
            className="px-3.5 py-1.5 text-xs font-semibold bg-zinc-100 text-zinc-950 rounded-lg hover:bg-white transition-colors whitespace-nowrap flex items-center gap-1.5"
          >
            <Play className="w-3.5 h-3.5" />
            Optimize
          </button>
        </header>

        {/* Main Viewport */}
        <main className="flex-1 px-4 py-4 lg:px-5 max-w-[1440px] w-full mx-auto space-y-4">
          {activeTab === 'overview' && (
            <>
              {activeRun && !activeRun.feasible && (
                <div className="flex items-center gap-2 px-3.5 py-2.5 rounded-xl border border-red-900/60 bg-red-950/30 text-xs text-red-200">
                  <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
                  <span>{activeRun.errors[0]}</span>
                </div>
              )}

              {/* Compact KPI Row */}
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                <div className="bg-[#111114] border border-zinc-800/80 rounded-xl px-4 py-3">
                  <div className="text-[11px] text-zinc-500">Distance</div>
                  <div className="text-lg font-semibold font-mono text-zinc-50 tabular-nums mt-0.5">
                    {activeRun?.feasible
                      ? `${activeRun.totalDistance.toFixed(2)} ${activeRun.distanceUnit}`
                      : '—'}
                  </div>
                </div>
                <div className="bg-[#111114] border border-zinc-800/80 rounded-xl px-4 py-3">
                  <div className="text-[11px] text-zinc-500">Cost</div>
                  <div className="text-lg font-semibold font-mono text-zinc-50 tabular-nums mt-0.5">
                    {activeRun?.feasible
                      ? formatInr(activeRun.costSummary.totalEstimatedCost, true)
                      : '—'}
                  </div>
                </div>
                <div className="bg-[#111114] border border-zinc-800/80 rounded-xl px-4 py-3">
                  <div className="text-[11px] text-zinc-500">Time</div>
                  <div className="text-lg font-semibold font-mono text-zinc-50 tabular-nums mt-0.5">
                    {activeRun?.feasible ? formatDurationMin(activeRun.totalDurationMin) : '—'}
                  </div>
                </div>
                <div className="bg-[#111114] border border-zinc-800/80 rounded-xl px-4 py-3">
                  <div className="text-[11px] text-zinc-500">Vehicles</div>
                  <div className="text-lg font-semibold font-mono text-zinc-50 tabular-nums mt-0.5">
                    {activeRun?.feasible
                      ? `${activeRun.vehiclesUsed}/${activeRun.totalVehicles}`
                      : `0/${activeWs.vehicles.filter((v) => v.active).length}`}
                  </div>
                </div>
                <div className="bg-[#111114] border border-zinc-800/80 rounded-xl px-4 py-3 col-span-2 sm:col-span-1">
                  <div className="text-[11px] text-zinc-500">Utilization</div>
                  <div className="text-lg font-semibold font-mono text-zinc-50 tabular-nums mt-0.5">
                    {activeRun?.feasible ? `${activeRun.vehicleUtilizationPct.toFixed(1)}%` : '—'}
                  </div>
                </div>
              </div>

              {/* Map + Fleet */}
              <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-stretch">
                <div className="xl:col-span-8 min-w-0">
                  <RouteMap
                    coordinateMode={activeWs.workspace.coordinateMode}
                    distanceUnit={activeWs.workspace.distanceUnit}
                    depots={activeWs.depots}
                    customers={activeWs.customers}
                    run={activeRun?.feasible ? activeRun : null}
                    focusedVehicleCode={focusedVehicleCode}
                    onFocusVehicle={setFocusedVehicleCode}
                    onAddPointFromMap={handleAddPointFromMap}
                  />
                </div>

                <div className="xl:col-span-4 bg-[#111114] border border-zinc-800/80 rounded-xl flex flex-col overflow-hidden">
                  <div className="px-4 py-2.5 border-b border-zinc-800/80 flex items-center justify-between">
                    <h2 className="text-sm font-semibold text-zinc-100">Fleet</h2>
                    <button
                      type="button"
                      onClick={() => setActiveTab('results')}
                      className="text-xs text-sky-400 hover:underline whitespace-nowrap"
                    >
                      Details
                    </button>
                  </div>

                  {activeRun?.feasible ? (
                    <>
                      <div className="px-3 pt-4 pb-2">
                        <UtilizationChart
                          routes={activeRun.routes}
                          focusedVehicleCode={focusedVehicleCode}
                          onFocusVehicle={setFocusedVehicleCode}
                        />
                      </div>

                      <div className="overflow-x-auto border-t border-zinc-800/70 mt-auto">
                        <table className="w-full text-xs">
                          <thead>
                            <tr className="border-b border-zinc-800 bg-[#0c0c0f] text-left text-zinc-500 font-medium">
                              <th className="py-2 px-3">Vehicle</th>
                              <th className="py-2 px-2 text-right">Load</th>
                              <th className="py-2 px-2 text-right">Dist</th>
                              <th className="py-2 px-3 text-right">Cost</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-zinc-800/50 tabular-nums">
                            {activeRun.routes.map((r) => (
                              <tr
                                key={r.vehicleCode}
                                onClick={() =>
                                  setFocusedVehicleCode(
                                    focusedVehicleCode === r.vehicleCode ? null : r.vehicleCode
                                  )
                                }
                                className={`cursor-pointer transition-colors ${
                                  focusedVehicleCode === r.vehicleCode
                                    ? 'bg-zinc-800/70'
                                    : 'hover:bg-zinc-900/60'
                                }`}
                              >
                                <td className="py-2 px-3 font-mono font-semibold text-zinc-100 whitespace-nowrap">
                                  <span
                                    className="inline-block w-2 h-2 rounded-full mr-2 align-middle"
                                    style={{ backgroundColor: r.used ? r.color : '#3f3f46' }}
                                  />
                                  {r.vehicleCode}
                                </td>
                                <td className="py-2 px-2 text-right font-mono text-zinc-300">
                                  {r.load}/{r.capacity}
                                </td>
                                <td className="py-2 px-2 text-right font-mono text-zinc-300">
                                  {r.distance.toFixed(1)}
                                </td>
                                <td className="py-2 px-3 text-right font-mono text-zinc-200 whitespace-nowrap">
                                  {formatInr(r.cost.totalEstimatedCost, true)}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </>
                  ) : (
                    <div className="p-6 text-xs text-zinc-500">No route data.</div>
                  )}
                </div>
              </div>
            </>
          )}

          {activeTab === 'inputs' && (
            <DataEditorView
              coordinateMode={activeWs.workspace.coordinateMode}
              depots={activeWs.depots}
              customers={activeWs.customers}
              vehicles={activeWs.vehicles}
              onChangeDepots={handleChangeDepots}
              onChangeCustomers={handleChangeCustomers}
              onChangeVehicles={handleChangeVehicles}
              onImportDataset={handleImportDataset}
            />
          )}

          {activeTab === 'optimize' && (
            <OptimizeView
              workspace={activeWs.workspace}
              selectedAlgorithm={algorithm}
              onSelectAlgorithm={setAlgorithm}
              timeBudgetSec={timeBudgetSec}
              onChangeTimeBudget={setTimeBudgetSec}
              seed={seed}
              onChangeSeed={setSeed}
              currentRun={activeRun}
              onRunOptimize={handleOptimize}
              onOpenResults={() => setActiveTab('results')}
            />
          )}

          {activeTab === 'compare' && (
            <CompareView
              distanceUnit={activeWs.workspace.distanceUnit}
              comparison={comparison}
              activeRunId={activeRun?.id ?? null}
              onCompareAll={handleCompareAll}
              onInspectRun={(run) => {
                setActiveRun(run);
                setAlgorithm(run.algorithm);
                setFocusedVehicleCode(null);
                setActiveTab('overview');
              }}
            />
          )}

          {activeTab === 'results' && (
            <RouteManifestView
              run={activeRun?.feasible ? activeRun : null}
              onExportCsv={handleExportCsv}
              onExportJson={handleExportJson}
              onShowOnMap={(code) => {
                setFocusedVehicleCode(code);
                setActiveTab('overview');
              }}
            />
          )}

          {activeTab === 'history' && (
            <HistoryView
              runs={activeWs.runs}
              activeRunId={activeRun?.id ?? null}
              onSelectRun={(run) => {
                setActiveRun(run);
                setFocusedVehicleCode(null);
                setActiveTab('results');
              }}
              onDeleteRun={(runId) => {
                updateActiveWorkspace((ws) => ({
                  ...ws,
                  runs: ws.runs.filter((r) => r.id !== runId),
                }));
              }}
              onClearHistory={() => {
                updateActiveWorkspace((ws) => ({ ...ws, runs: [] }));
                showToast('Run history cleared.');
              }}
            />
          )}

          {activeTab === 'settings' && (
            <SettingsView
              workspace={activeWs.workspace}
              workspaceCount={allWorkspaces.length}
              onUpdateWorkspace={handleUpdateWorkspaceConfig}
              onCreateWorkspace={handleCreateWorkspace}
              onDeleteWorkspace={handleDeleteWorkspace}
              onResetAllData={handleResetAllData}
            />
          )}
        </main>
      </div>

      {toast && (
        <div className="fixed bottom-5 right-5 z-50 rounded-xl border border-zinc-700/80 bg-zinc-900/95 px-4 py-2.5 text-xs text-zinc-100 shadow-2xl backdrop-blur-md">
          {toast}
        </div>
      )}
    </div>
  );
}
