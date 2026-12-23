import { Plus, Trash2, Upload } from 'lucide-react';
import { useRef, useState } from 'react';
import { FUEL_TYPES } from '../data/presets';
import { parseImportedDataset } from '../engine/importExport';
import type {
  CoordinateMode,
  Customer,
  CustomerPriority,
  Depot,
  FuelType,
  Vehicle,
} from '../types';

interface DataEditorViewProps {
  coordinateMode: CoordinateMode;
  depots: Depot[];
  customers: Customer[];
  vehicles: Vehicle[];
  onChangeDepots: (next: Depot[]) => void;
  onChangeCustomers: (next: Customer[]) => void;
  onChangeVehicles: (next: Vehicle[]) => void;
  onImportDataset: (data: {
    depots: Depot[];
    customers: Customer[];
    vehicles: Vehicle[];
    detectedMode: CoordinateMode;
  }) => void;
}

type EditorTab = 'depots' | 'customers' | 'vehicles';

function nextCode(prefix: string, existing: string[]): string {
  let max = 0;
  for (const id of existing) {
    const m = id.match(new RegExp(`^${prefix}(\\d+)$`, 'i'));
    if (m) max = Math.max(max, parseInt(m[1], 10));
  }
  return `${prefix}${max + 1}`;
}

export default function DataEditorView({
  coordinateMode,
  depots,
  customers,
  vehicles,
  onChangeDepots,
  onChangeCustomers,
  onChangeVehicles,
  onImportDataset,
}: DataEditorViewProps) {
  const [tab, setTab] = useState<EditorTab>('customers');
  const [importError, setImportError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const isGeo = coordinateMode === 'geo';
  const totalDemand = customers.reduce((s, c) => s + (Number.isFinite(c.demand) ? c.demand : 0), 0);
  const totalCapacity = vehicles
    .filter((v) => v.active)
    .reduce((s, v) => s + (Number.isFinite(v.capacity) ? v.capacity : 0), 0);
  const slack = totalCapacity - totalDemand;

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportError(null);
    try {
      const text = await file.text();
      const parsed = parseImportedDataset(file.name, text);
      onImportDataset(parsed);
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Failed to parse file.');
    } finally {
      e.target.value = '';
    }
  };

  const addDepot = () => {
    const code = nextCode(
      'D',
      depots.map((d) => d.code)
    );
    onChangeDepots([
      ...depots,
      {
        id: `dep-${Date.now()}`,
        code,
        name: `Hub ${code}`,
        x: isGeo ? 77.61 : 50,
        y: isGeo ? 12.97 : 50,
        lat: isGeo ? 12.97 : undefined,
        lng: isGeo ? 77.61 : undefined,
        vehicles: 2,
        capacity: 60,
        operatingHoursStart: '06:00',
        operatingHoursEnd: '22:00',
        maxDailyOrders: 60,
        active: true,
      },
    ]);
  };

  const addCustomer = () => {
    const code = nextCode(
      'C',
      customers.map((c) => c.code)
    );
    onChangeCustomers([
      ...customers,
      {
        id: `cust-${Date.now()}`,
        code,
        name: `Stop ${code}`,
        x: isGeo ? 77.62 : 45,
        y: isGeo ? 12.96 : 55,
        lat: isGeo ? 12.96 : undefined,
        lng: isGeo ? 77.62 : undefined,
        demand: 8,
        eligibleDepots: [],
        priority: 'standard',
        timeWindowStart: '08:00',
        timeWindowEnd: '18:00',
        serviceDurationMin: 10,
      },
    ]);
  };

  const addVehicle = () => {
    const code = nextCode(
      'V',
      vehicles.map((v) => v.code)
    );
    onChangeVehicles([
      ...vehicles,
      {
        id: `veh-${Date.now()}`,
        code,
        name: `Vehicle ${code}`,
        depotCode: depots[0]?.code ?? 'D1',
        vehicleType: 'LCV Diesel',
        capacity: 30,
        maxDistance: 85,
        fuelType: 'diesel',
        mileageKmPerUnit: 13,
        driverCostPerRoute: 450,
        driverCostPerKm: 4,
        maintenanceCostPerKm: 2.5,
        otherExpensePerRoute: 100,
        fixedCost: 350,
        costPerUnit: 0,
        active: true,
      },
    ]);
  };

  const inputCls =
    'w-full px-2 py-1.5 text-xs bg-zinc-950 border border-zinc-800 rounded-md text-zinc-100 focus:outline-none focus:border-zinc-500';
  const numCls = `${inputCls} text-right font-mono tabular-nums`;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-zinc-50">Data</h1>
          <p className="text-xs text-zinc-400 mt-0.5 tabular-nums">
            Demand {totalDemand} · Active Capacity {totalCapacity} ·{' '}
            <span className={slack < 0 ? 'text-red-400' : 'text-emerald-400'}>
              {slack < 0 ? `Deficit ${Math.abs(slack)}` : `Slack +${slack}`}
            </span>
          </p>
        </div>

        <div className="flex items-center gap-2">
          <input
            ref={fileRef}
            type="file"
            accept=".csv,.json"
            className="hidden"
            onChange={handleFile}
          />
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="px-3 py-1.5 text-xs font-medium border border-zinc-700 text-zinc-200 rounded-lg hover:bg-zinc-800 transition-colors flex items-center gap-1.5 whitespace-nowrap"
          >
            <Upload className="w-3.5 h-3.5" />
            Import CSV / JSON
          </button>
          <button
            type="button"
            onClick={tab === 'depots' ? addDepot : tab === 'customers' ? addCustomer : addVehicle}
            className="px-3 py-1.5 text-xs font-semibold bg-zinc-100 text-zinc-950 rounded-lg hover:bg-white transition-colors flex items-center gap-1.5 whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            Add {tab === 'depots' ? 'Depot' : tab === 'customers' ? 'Stop' : 'Vehicle'}
          </button>
        </div>
      </div>

      {importError && (
        <div className="px-4 py-2.5 text-xs text-red-300 bg-red-950/40 border border-red-900/60 rounded-lg">
          {importError}
        </div>
      )}

      <div className="bg-[#111114] border border-zinc-800/80 rounded-xl overflow-hidden">
        <div className="px-4 py-2.5 border-b border-zinc-800 flex items-center gap-1">
          {(
            [
              { id: 'depots', label: `Depots (${depots.length})` },
              { id: 'customers', label: `Customers (${customers.length})` },
              { id: 'vehicles', label: `Vehicles (${vehicles.length})` },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap tabular-nums ${
                tab === item.id
                  ? 'bg-zinc-800 text-zinc-50'
                  : 'text-zinc-400 hover:text-zinc-100'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="overflow-x-auto">
          {tab === 'depots' && (
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-zinc-800 bg-[#0c0c0f] text-left text-zinc-400 font-medium">
                  <th className="py-2.5 px-3 w-20">Code</th>
                  <th className="py-2.5 px-2 min-w-[160px]">Name</th>
                  <th className="py-2.5 px-2 w-28 text-right">{isGeo ? 'Lat' : 'X'}</th>
                  <th className="py-2.5 px-2 w-28 text-right">{isGeo ? 'Lng' : 'Y'}</th>
                  <th className="py-2.5 px-2 w-20 text-right">Cap</th>
                  <th className="py-2.5 px-2 w-24">Open</th>
                  <th className="py-2.5 px-2 w-24">Close</th>
                  <th className="py-2.5 px-2 w-20 text-right">Max Ord</th>
                  <th className="py-2.5 px-2 w-16 text-center">Active</th>
                  <th className="py-2.5 px-2 w-10" />
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800/60">
                {depots.map((d, i) => (
                  <tr key={d.id} className="hover:bg-zinc-900/50">
                    <td className="py-2 px-3">
                      <input
                        className={`${inputCls} font-mono font-semibold`}
                        value={d.code}
                        onChange={(e) =>
                          onChangeDepots(
                            depots.map((item, idx) =>
                              idx === i ? { ...item, code: e.target.value } : item
                            )
                          )
                        }
                      />
                    </td>
                    <td className="py-2 px-2">
                      <input
                        className={inputCls}
                        value={d.name}
                        onChange={(e) =>
                          onChangeDepots(
                            depots.map((item, idx) =>
                              idx === i ? { ...item, name: e.target.value } : item
                            )
                          )
                        }
                      />
                    </td>
                    <td className="py-2 px-2">
                      <input
                        type="number"
                        step={isGeo ? '0.0001' : '1'}
                        className={numCls}
                        value={isGeo ? (d.lat ?? d.y) : d.x}
                        onChange={(e) => {
                          const v = parseFloat(e.target.value);
                          onChangeDepots(
                            depots.map((item, idx) =>
                              idx === i ? (isGeo ? { ...item, lat: v, y: v } : { ...item, x: v }) : item
                            )
                          );
                        }}
                      />
                    </td>
                    <td className="py-2 px-2">
                      <input
                        type="number"
                        step={isGeo ? '0.0001' : '1'}
                        className={numCls}
                        value={isGeo ? (d.lng ?? d.x) : d.y}
                        onChange={(e) => {
                          const v = parseFloat(e.target.value);
                          onChangeDepots(
                            depots.map((item, idx) =>
                              idx === i ? (isGeo ? { ...item, lng: v, x: v } : { ...item, y: v }) : item
                            )
                          );
                        }}
                      />
                    </td>
                    <td className="py-2 px-2">
                      <input
                        type="number"
                        className={numCls}
                        value={d.capacity}
                        onChange={(e) =>
                          onChangeDepots(
                            depots.map((item, idx) =>
                              idx === i ? { ...item, capacity: Number(e.target.value) || 0 } : item
                            )
                          )
                        }
                      />
                    </td>
                    <td className="py-2 px-2">
                      <input
                        className={`${inputCls} font-mono`}
                        placeholder="06:00"
                        value={d.operatingHoursStart ?? ''}
                        onChange={(e) =>
                          onChangeDepots(
                            depots.map((item, idx) =>
                              idx === i ? { ...item, operatingHoursStart: e.target.value } : item
                            )
                          )
                        }
                      />
                    </td>
                    <td className="py-2 px-2">
                      <input
                        className={`${inputCls} font-mono`}
                        placeholder="22:00"
                        value={d.operatingHoursEnd ?? ''}
                        onChange={(e) =>
                          onChangeDepots(
                            depots.map((item, idx) =>
                              idx === i ? { ...item, operatingHoursEnd: e.target.value } : item
                            )
                          )
                        }
                      />
                    </td>
                    <td className="py-2 px-2">
                      <input
                        type="number"
                        className={numCls}
                        value={d.maxDailyOrders ?? ''}
                        onChange={(e) =>
                          onChangeDepots(
                            depots.map((item, idx) =>
                              idx === i
                                ? {
                                    ...item,
                                    maxDailyOrders: e.target.value ? Number(e.target.value) : undefined,
                                  }
                                : item
                            )
                          )
                        }
                      />
                    </td>
                    <td className="py-2 px-2 text-center">
                      <input
                        type="checkbox"
                        checked={d.active}
                        onChange={(e) =>
                          onChangeDepots(
                            depots.map((item, idx) =>
                              idx === i ? { ...item, active: e.target.checked } : item
                            )
                          )
                        }
                        className="accent-zinc-200"
                      />
                    </td>
                    <td className="py-2 px-2 text-right">
                      <button
                        type="button"
                        disabled={depots.length <= 1}
                        onClick={() => onChangeDepots(depots.filter((_, idx) => idx !== i))}
                        className="p-1 text-zinc-500 hover:text-red-400 disabled:opacity-30"
                        aria-label={`Delete depot ${d.code}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {tab === 'customers' && (
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-zinc-800 bg-[#0c0c0f] text-left text-zinc-400 font-medium">
                  <th className="py-2.5 px-3 w-20">Code</th>
                  <th className="py-2.5 px-2 min-w-[150px]">Name</th>
                  <th className="py-2.5 px-2 w-24 text-right">{isGeo ? 'Lat' : 'X'}</th>
                  <th className="py-2.5 px-2 w-24 text-right">{isGeo ? 'Lng' : 'Y'}</th>
                  <th className="py-2.5 px-2 w-20 text-right">Demand</th>
                  <th className="py-2.5 px-2 w-28">Priority</th>
                  <th className="py-2.5 px-2 w-20">TW Start</th>
                  <th className="py-2.5 px-2 w-20">TW End</th>
                  <th className="py-2.5 px-2 w-20 text-right">Svc (m)</th>
                  <th className="py-2.5 px-2 w-28">Eligible Depots</th>
                  <th className="py-2.5 px-2 w-10" />
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800/60">
                {customers.map((c, i) => (
                  <tr key={c.id} className="hover:bg-zinc-900/50">
                    <td className="py-2 px-3">
                      <input
                        className={`${inputCls} font-mono font-semibold`}
                        value={c.code}
                        onChange={(e) =>
                          onChangeCustomers(
                            customers.map((item, idx) =>
                              idx === i ? { ...item, code: e.target.value } : item
                            )
                          )
                        }
                      />
                    </td>
                    <td className="py-2 px-2">
                      <input
                        className={inputCls}
                        value={c.name}
                        onChange={(e) =>
                          onChangeCustomers(
                            customers.map((item, idx) =>
                              idx === i ? { ...item, name: e.target.value } : item
                            )
                          )
                        }
                      />
                    </td>
                    <td className="py-2 px-2">
                      <input
                        type="number"
                        step={isGeo ? '0.0001' : '1'}
                        className={numCls}
                        value={isGeo ? (c.lat ?? c.y) : c.x}
                        onChange={(e) => {
                          const v = parseFloat(e.target.value);
                          onChangeCustomers(
                            customers.map((item, idx) =>
                              idx === i ? (isGeo ? { ...item, lat: v, y: v } : { ...item, x: v }) : item
                            )
                          );
                        }}
                      />
                    </td>
                    <td className="py-2 px-2">
                      <input
                        type="number"
                        step={isGeo ? '0.0001' : '1'}
                        className={numCls}
                        value={isGeo ? (c.lng ?? c.x) : c.y}
                        onChange={(e) => {
                          const v = parseFloat(e.target.value);
                          onChangeCustomers(
                            customers.map((item, idx) =>
                              idx === i ? (isGeo ? { ...item, lng: v, x: v } : { ...item, y: v }) : item
                            )
                          );
                        }}
                      />
                    </td>
                    <td className="py-2 px-2">
                      <input
                        type="number"
                        min={0}
                        className={numCls}
                        value={c.demand}
                        onChange={(e) =>
                          onChangeCustomers(
                            customers.map((item, idx) =>
                              idx === i ? { ...item, demand: Number(e.target.value) || 0 } : item
                            )
                          )
                        }
                      />
                    </td>
                    <td className="py-2 px-2">
                      <select
                        className={inputCls}
                        value={c.priority}
                        onChange={(e) =>
                          onChangeCustomers(
                            customers.map((item, idx) =>
                              idx === i
                                ? { ...item, priority: e.target.value as CustomerPriority }
                                : item
                            )
                          )
                        }
                      >
                        <option value="standard">standard</option>
                        <option value="high">high</option>
                        <option value="critical">critical</option>
                      </select>
                    </td>
                    <td className="py-2 px-2">
                      <input
                        className={`${inputCls} font-mono`}
                        placeholder="08:00"
                        value={c.timeWindowStart ?? ''}
                        onChange={(e) =>
                          onChangeCustomers(
                            customers.map((item, idx) =>
                              idx === i ? { ...item, timeWindowStart: e.target.value } : item
                            )
                          )
                        }
                      />
                    </td>
                    <td className="py-2 px-2">
                      <input
                        className={`${inputCls} font-mono`}
                        placeholder="18:00"
                        value={c.timeWindowEnd ?? ''}
                        onChange={(e) =>
                          onChangeCustomers(
                            customers.map((item, idx) =>
                              idx === i ? { ...item, timeWindowEnd: e.target.value } : item
                            )
                          )
                        }
                      />
                    </td>
                    <td className="py-2 px-2">
                      <input
                        type="number"
                        min={0}
                        className={numCls}
                        value={c.serviceDurationMin ?? ''}
                        onChange={(e) =>
                          onChangeCustomers(
                            customers.map((item, idx) =>
                              idx === i
                                ? {
                                    ...item,
                                    serviceDurationMin: e.target.value
                                      ? Number(e.target.value)
                                      : undefined,
                                  }
                                : item
                            )
                          )
                        }
                      />
                    </td>
                    <td className="py-2 px-2">
                      <input
                        className={`${inputCls} font-mono`}
                        placeholder="Any"
                        value={(c.eligibleDepots || []).join(',')}
                        onChange={(e) =>
                          onChangeCustomers(
                            customers.map((item, idx) =>
                              idx === i
                                ? {
                                    ...item,
                                    eligibleDepots: e.target.value
                                      .split(',')
                                      .map((s) => s.trim())
                                      .filter(Boolean),
                                  }
                                : item
                            )
                          )
                        }
                      />
                    </td>
                    <td className="py-2 px-2 text-right">
                      <button
                        type="button"
                        disabled={customers.length <= 1}
                        onClick={() => onChangeCustomers(customers.filter((_, idx) => idx !== i))}
                        className="p-1 text-zinc-500 hover:text-red-400 disabled:opacity-30"
                        aria-label={`Delete customer ${c.code}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {tab === 'vehicles' && (
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-zinc-800 bg-[#0c0c0f] text-left text-zinc-400 font-medium">
                  <th className="py-2.5 px-3 w-20">Code</th>
                  <th className="py-2.5 px-2 min-w-[140px]">Name</th>
                  <th className="py-2.5 px-2 w-24">Depot</th>
                  <th className="py-2.5 px-2 w-20 text-right">Cap</th>
                  <th className="py-2.5 px-2 w-20 text-right">Max Dist</th>
                  <th className="py-2.5 px-2 w-28">Fuel</th>
                  <th className="py-2.5 px-2 w-20 text-right">Mileage</th>
                  <th className="py-2.5 px-2 w-20 text-right">Drv/Rt</th>
                  <th className="py-2.5 px-2 w-20 text-right">Drv/km</th>
                  <th className="py-2.5 px-2 w-20 text-right">Mnt/km</th>
                  <th className="py-2.5 px-2 w-20 text-right">Fixed ₹</th>
                  <th className="py-2.5 px-2 w-20 text-right">Other ₹</th>
                  <th className="py-2.5 px-2 w-14 text-center">On</th>
                  <th className="py-2.5 px-2 w-10" />
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800/60">
                {vehicles.map((v, i) => (
                  <tr key={v.id} className="hover:bg-zinc-900/50">
                    <td className="py-2 px-3">
                      <input
                        className={`${inputCls} font-mono font-semibold`}
                        value={v.code}
                        onChange={(e) =>
                          onChangeVehicles(
                            vehicles.map((item, idx) =>
                              idx === i ? { ...item, code: e.target.value } : item
                            )
                          )
                        }
                      />
                    </td>
                    <td className="py-2 px-2">
                      <input
                        className={inputCls}
                        value={v.name}
                        onChange={(e) =>
                          onChangeVehicles(
                            vehicles.map((item, idx) =>
                              idx === i ? { ...item, name: e.target.value } : item
                            )
                          )
                        }
                      />
                    </td>
                    <td className="py-2 px-2">
                      <select
                        className={`${inputCls} font-mono`}
                        value={v.depotCode}
                        onChange={(e) =>
                          onChangeVehicles(
                            vehicles.map((item, idx) =>
                              idx === i ? { ...item, depotCode: e.target.value } : item
                            )
                          )
                        }
                      >
                        {depots.map((d) => (
                          <option key={d.id} value={d.code}>
                            {d.code}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="py-2 px-2">
                      <input
                        type="number"
                        className={numCls}
                        value={v.capacity}
                        onChange={(e) =>
                          onChangeVehicles(
                            vehicles.map((item, idx) =>
                              idx === i ? { ...item, capacity: Number(e.target.value) || 0 } : item
                            )
                          )
                        }
                      />
                    </td>
                    <td className="py-2 px-2">
                      <input
                        type="number"
                        className={numCls}
                        value={v.maxDistance ?? ''}
                        onChange={(e) =>
                          onChangeVehicles(
                            vehicles.map((item, idx) =>
                              idx === i
                                ? {
                                    ...item,
                                    maxDistance: e.target.value ? Number(e.target.value) : undefined,
                                  }
                                : item
                            )
                          )
                        }
                      />
                    </td>
                    <td className="py-2 px-2">
                      <select
                        className={inputCls}
                        value={v.fuelType ?? ''}
                        onChange={(e) =>
                          onChangeVehicles(
                            vehicles.map((item, idx) =>
                              idx === i
                                ? {
                                    ...item,
                                    fuelType: e.target.value
                                      ? (e.target.value as FuelType)
                                      : undefined,
                                  }
                                : item
                            )
                          )
                        }
                      >
                        <option value="">None</option>
                        {FUEL_TYPES.map((ft) => (
                          <option key={ft.id} value={ft.id}>
                            {ft.label}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="py-2 px-2">
                      <input
                        type="number"
                        step="0.1"
                        className={numCls}
                        value={v.mileageKmPerUnit ?? ''}
                        onChange={(e) =>
                          onChangeVehicles(
                            vehicles.map((item, idx) =>
                              idx === i
                                ? {
                                    ...item,
                                    mileageKmPerUnit: e.target.value
                                      ? Number(e.target.value)
                                      : undefined,
                                  }
                                : item
                            )
                          )
                        }
                      />
                    </td>
                    <td className="py-2 px-2">
                      <input
                        type="number"
                        className={numCls}
                        value={v.driverCostPerRoute ?? ''}
                        onChange={(e) =>
                          onChangeVehicles(
                            vehicles.map((item, idx) =>
                              idx === i
                                ? { ...item, driverCostPerRoute: Number(e.target.value) || 0 }
                                : item
                            )
                          )
                        }
                      />
                    </td>
                    <td className="py-2 px-2">
                      <input
                        type="number"
                        step="0.5"
                        className={numCls}
                        value={v.driverCostPerKm ?? ''}
                        onChange={(e) =>
                          onChangeVehicles(
                            vehicles.map((item, idx) =>
                              idx === i
                                ? { ...item, driverCostPerKm: Number(e.target.value) || 0 }
                                : item
                            )
                          )
                        }
                      />
                    </td>
                    <td className="py-2 px-2">
                      <input
                        type="number"
                        step="0.5"
                        className={numCls}
                        value={v.maintenanceCostPerKm ?? ''}
                        onChange={(e) =>
                          onChangeVehicles(
                            vehicles.map((item, idx) =>
                              idx === i
                                ? { ...item, maintenanceCostPerKm: Number(e.target.value) || 0 }
                                : item
                            )
                          )
                        }
                      />
                    </td>
                    <td className="py-2 px-2">
                      <input
                        type="number"
                        className={numCls}
                        value={v.fixedCost}
                        onChange={(e) =>
                          onChangeVehicles(
                            vehicles.map((item, idx) =>
                              idx === i ? { ...item, fixedCost: Number(e.target.value) || 0 } : item
                            )
                          )
                        }
                      />
                    </td>
                    <td className="py-2 px-2">
                      <input
                        type="number"
                        className={numCls}
                        value={v.otherExpensePerRoute ?? ''}
                        onChange={(e) =>
                          onChangeVehicles(
                            vehicles.map((item, idx) =>
                              idx === i
                                ? { ...item, otherExpensePerRoute: Number(e.target.value) || 0 }
                                : item
                            )
                          )
                        }
                      />
                    </td>
                    <td className="py-2 px-2 text-center">
                      <input
                        type="checkbox"
                        checked={v.active}
                        onChange={(e) =>
                          onChangeVehicles(
                            vehicles.map((item, idx) =>
                              idx === i ? { ...item, active: e.target.checked } : item
                            )
                          )
                        }
                        className="accent-zinc-200"
                      />
                    </td>
                    <td className="py-2 px-2 text-right">
                      <button
                        type="button"
                        disabled={vehicles.length <= 1}
                        onClick={() => onChangeVehicles(vehicles.filter((_, idx) => idx !== i))}
                        className="p-1 text-zinc-500 hover:text-red-400 disabled:opacity-30"
                        aria-label={`Delete vehicle ${v.code}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
