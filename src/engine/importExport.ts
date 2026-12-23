import type { Customer, Depot, FuelType, OptimizationRun, Vehicle } from '../types';

export function exportRoutesToCsv(run: OptimizationRun): string {
  const header = [
    'vehicle_code',
    'depot_code',
    'sequence',
    'customer_code',
    'customer_name',
    'priority',
    'demand',
    'lat',
    'lng',
    'x',
    'y',
    'leg_distance',
    'cumulative_distance',
    'cumulative_load',
    'vehicle_capacity',
    'service_min',
    'time_window_start',
    'time_window_end',
    'window_violation',
    'route_fuel_cost_inr',
    'route_driver_cost_inr',
    'route_maint_cost_inr',
    'route_fixed_cost_inr',
    'route_total_cost_inr',
  ];

  const rows = [header.join(',')];
  for (const r of run.routes) {
    for (const s of r.customers) {
      rows.push(
        [
          s.vehicleCode,
          s.depotCode,
          s.sequence,
          s.code,
          `"${s.name.replace(/"/g, '""')}"`,
          s.priority,
          s.demand,
          s.lat?.toFixed(6) ?? '',
          s.lng?.toFixed(6) ?? '',
          s.x.toFixed(4),
          s.y.toFixed(4),
          s.legDistance.toFixed(3),
          s.cumulativeDistance.toFixed(3),
          s.cumulativeLoad,
          r.capacity,
          s.serviceDurationMin,
          s.timeWindowStart ?? '',
          s.timeWindowEnd ?? '',
          s.windowViolation ? 'yes' : 'no',
          r.cost.fuelCost.toFixed(2),
          r.cost.driverCost.toFixed(2),
          r.cost.maintenanceCost.toFixed(2),
          r.cost.fixedCost.toFixed(2),
          r.cost.totalEstimatedCost.toFixed(2),
        ].join(',')
      );
    }
  }
  return rows.join('\n');
}

export function triggerDownload(content: string, filename: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function parseCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"' && line[i + 1] === '"') {
      cur += '"';
      i++;
    } else if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (ch === ',' && !inQuotes) {
      out.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  out.push(cur.trim());
  return out;
}

export function parseImportedDataset(
  fileName: string,
  text: string
): {
  depots: Depot[];
  customers: Customer[];
  vehicles: Vehicle[];
  detectedMode: 'geo' | 'planar';
} {
  let rawDepots: Array<Record<string, unknown>> = [];
  let rawCustomers: Array<Record<string, unknown>> = [];
  let rawVehicles: Array<Record<string, unknown>> = [];

  if (fileName.toLowerCase().endsWith('.json')) {
    const parsed = JSON.parse(text);
    rawDepots = Array.isArray(parsed.depots) ? parsed.depots : [];
    rawCustomers = Array.isArray(parsed.customers) ? parsed.customers : [];
    rawVehicles = Array.isArray(parsed.vehicles) ? parsed.vehicles : [];
  } else {
    const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
    if (lines.length < 2) {
      throw new Error('CSV must contain a header row and at least one data row.');
    }
    const headers = parseCsvLine(lines[0]).map((h) => h.toLowerCase());
    for (let i = 1; i < lines.length; i++) {
      const cols = parseCsvLine(lines[i]);
      const row: Record<string, unknown> = {};
      headers.forEach((h, idx) => {
        row[h] = cols[idx] ?? '';
      });
      const type = String(row.type ?? '').toLowerCase();
      if (type === 'depot') rawDepots.push(row);
      else if (type === 'vehicle') rawVehicles.push(row);
      else rawCustomers.push(row);
    }
  }

  let hasGeo = false;
  const num = (v: unknown, fallback = 0) => {
    const n = Number(v);
    return Number.isFinite(n) ? n : fallback;
  };
  const optNum = (v: unknown) => {
    if (v === '' || v == null) return undefined;
    const n = Number(v);
    return Number.isFinite(n) ? n : undefined;
  };

  const depots: Depot[] = rawDepots.map((r, i) => {
    const lat = optNum(r.lat ?? r.latitude);
    const lng = optNum(r.lng ?? r.lon ?? r.longitude);
    if (lat != null && lng != null) hasGeo = true;
    const code = String(r.code ?? r.depot_id ?? r.id ?? `D${i + 1}`);
    return {
      id: `imp-dep-${code}-${i}`,
      code,
      name: String(r.name ?? `Depot ${code}`),
      x: lng ?? num(r.x, 0),
      y: lat ?? num(r.y, 0),
      lat,
      lng,
      vehicles: Math.max(1, Math.floor(num(r.vehicles, 2))),
      capacity: num(r.capacity, 100),
      address: r.address ? String(r.address) : undefined,
      operatingHoursStart: r.operatingHoursStart ? String(r.operatingHoursStart) : undefined,
      operatingHoursEnd: r.operatingHoursEnd ? String(r.operatingHoursEnd) : undefined,
      maxDailyOrders: optNum(r.maxDailyOrders),
      active: r.active === false || r.active === 'false' ? false : true,
    };
  });

  const customers: Customer[] = rawCustomers.map((r, i) => {
    const lat = optNum(r.lat ?? r.latitude);
    const lng = optNum(r.lng ?? r.lon ?? r.longitude);
    if (lat != null && lng != null) hasGeo = true;
    const code = String(r.code ?? r.customer_id ?? r.id ?? `C${i + 1}`);
    const p = String(r.priority ?? 'standard').toLowerCase();
    const priority = p === 'critical' || p === 'high' ? p : 'standard';
    const eligRaw = r.eligibleDepots ?? r.eligible_depots;
    const eligibleDepots = Array.isArray(eligRaw)
      ? eligRaw.map(String)
      : typeof eligRaw === 'string' && eligRaw.trim()
        ? eligRaw.split(/[;|]/).map((s) => s.trim())
        : [];
    return {
      id: `imp-cust-${code}-${i}`,
      code,
      name: String(r.name ?? `Customer ${code}`),
      x: lng ?? num(r.x, 0),
      y: lat ?? num(r.y, 0),
      lat,
      lng,
      demand: Math.max(0, num(r.demand, 10)),
      eligibleDepots,
      priority,
      address: r.address ? String(r.address) : undefined,
      timeWindowStart: r.timeWindowStart ? String(r.timeWindowStart) : undefined,
      timeWindowEnd: r.timeWindowEnd ? String(r.timeWindowEnd) : undefined,
      serviceDurationMin: optNum(r.serviceDurationMin ?? r.service_min),
    };
  });

  let vehicles: Vehicle[] = rawVehicles.map((r, i) => {
    const code = String(r.code ?? r.vehicle_id ?? r.id ?? `V${i + 1}`);
    const ft = String(r.fuelType ?? r.fuel_type ?? '').toLowerCase();
    const fuelType: FuelType | undefined =
      ft === 'diesel' || ft === 'petrol' || ft === 'cng' || ft === 'ev' ? ft : undefined;
    return {
      id: `imp-veh-${code}-${i}`,
      code,
      name: String(r.name ?? `Vehicle ${code}`),
      depotCode: String(r.depotCode ?? r.depot_id ?? depots[0]?.code ?? 'D1'),
      vehicleType: r.vehicleType ? String(r.vehicleType) : undefined,
      capacity: Math.max(1, num(r.capacity, 30)),
      maxDistance: optNum(r.maxDistance ?? r.max_distance),
      fuelType,
      mileageKmPerUnit: optNum(r.mileageKmPerUnit ?? r.mileage),
      driverCostPerRoute: optNum(r.driverCostPerRoute),
      driverCostPerKm: optNum(r.driverCostPerKm),
      maintenanceCostPerKm: optNum(r.maintenanceCostPerKm),
      otherExpensePerRoute: optNum(r.otherExpensePerRoute),
      fixedCost: Math.max(0, num(r.fixedCost, 0)),
      costPerUnit: Math.max(0, num(r.costPerUnit, 0)),
      gpsLat: optNum(r.gpsLat),
      gpsLng: optNum(r.gpsLng),
      active: r.active === false || r.active === 'false' ? false : true,
    };
  });

  if (vehicles.length === 0 && depots.length > 0) {
    let idx = 1;
    for (const d of depots) {
      for (let v = 0; v < d.vehicles; v++) {
        const code = `V${idx++}`;
        vehicles.push({
          id: `auto-veh-${code}`,
          code,
          name: `${d.code} Vehicle ${v + 1}`,
          depotCode: d.code,
          capacity: Math.max(1, d.capacity),
          fixedCost: 0,
          costPerUnit: 0,
          active: true,
        });
      }
    }
  }

  if (depots.length === 0 || customers.length === 0) {
    throw new Error('Dataset must contain at least one depot and one customer.');
  }

  return { depots, customers, vehicles, detectedMode: hasGeo ? 'geo' : 'planar' };
}
