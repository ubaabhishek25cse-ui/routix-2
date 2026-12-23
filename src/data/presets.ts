import type {
  Customer,
  Depot,
  FuelPrices,
  FuelType,
  Vehicle,
  WorkspaceState,
} from '../types';

export const ROUTE_COLORS = [
  '#3b82f6', // Blue
  '#f97316', // Orange
  '#10b981', // Emerald
  '#a855f7', // Purple
  '#ef4444', // Red
  '#06b6d4', // Cyan
  '#eab308', // Yellow
  '#ec4899', // Pink
];

export const FUEL_TYPES: Array<{
  id: FuelType;
  label: string;
  unit: string;
  mileageLabel: string;
  defaultPriceInr: number;
}> = [
  { id: 'diesel', label: 'Diesel', unit: 'L', mileageLabel: 'km/L', defaultPriceInr: 94.5 },
  { id: 'petrol', label: 'Petrol', unit: 'L', mileageLabel: 'km/L', defaultPriceInr: 102.8 },
  { id: 'cng', label: 'CNG', unit: 'kg', mileageLabel: 'km/kg', defaultPriceInr: 86.0 },
  { id: 'ev', label: 'Electric (EV)', unit: 'kWh', mileageLabel: 'km/kWh', defaultPriceInr: 9.5 },
];

export function getFuelMeta(fuelType?: FuelType | null) {
  return FUEL_TYPES.find((f) => f.id === fuelType) ?? null;
}

export const DEFAULT_FUEL_PRICES: FuelPrices = {
  diesel: 94.5,
  petrol: 102.8,
  cng: 86.0,
  ev: 9.5,
};

const inrFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const inrCompactFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

export function formatInr(value: number | null | undefined, compact = false): string {
  if (value == null || !Number.isFinite(value)) return '—';
  return compact ? inrCompactFormatter.format(value) : inrFormatter.format(value);
}

export function formatDurationMin(minutes: number): string {
  const totalSec = Math.max(0, Math.round(minutes * 60));
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  return h > 0
    ? `${h}h ${String(m).padStart(2, '0')}m ${String(s).padStart(2, '0')}s`
    : `${m}m ${String(s).padStart(2, '0')}s`;
}

export function createBengaluruGeoWorkspace(): WorkspaceState {
  const now = new Date().toISOString();
  const depots: Depot[] = [
    {
      id: 'dep-d1',
      code: 'D1',
      name: 'North Hub (Hebbal)',
      x: 77.597,
      y: 13.0358,
      lat: 13.0358,
      lng: 77.597,
      vehicles: 2,
      capacity: 56,
      address: 'Hebbal Ring Road, Bengaluru',
      operatingHoursStart: '06:00',
      operatingHoursEnd: '22:00',
      maxDailyOrders: 60,
      active: true,
    },
    {
      id: 'dep-d2',
      code: 'D2',
      name: 'South Hub (HSR)',
      x: 77.6446,
      y: 12.9121,
      lat: 12.9121,
      lng: 77.6446,
      vehicles: 2,
      capacity: 60,
      address: 'HSR Layout Sector 2, Bengaluru',
      operatingHoursStart: '06:00',
      operatingHoursEnd: '22:00',
      maxDailyOrders: 65,
      active: true,
    },
  ];

  const customers: Customer[] = [
    {
      id: 'cust-c1',
      code: 'C1',
      name: 'Yelahanka New Town',
      x: 77.578,
      y: 13.065,
      lat: 13.065,
      lng: 77.578,
      demand: 12,
      eligibleDepots: [],
      priority: 'high',
      timeWindowStart: '08:00',
      timeWindowEnd: '12:00',
      serviceDurationMin: 10,
    },
    {
      id: 'cust-c2',
      code: 'C2',
      name: 'Manyata Tech Park',
      x: 77.6215,
      y: 13.0465,
      lat: 13.0465,
      lng: 77.6215,
      demand: 10,
      eligibleDepots: [],
      priority: 'critical',
      timeWindowStart: '07:30',
      timeWindowEnd: '11:30',
      serviceDurationMin: 12,
    },
    {
      id: 'cust-c3',
      code: 'C3',
      name: 'Malleshwaram',
      x: 77.5695,
      y: 13.0068,
      lat: 13.0068,
      lng: 77.5695,
      demand: 11,
      eligibleDepots: [],
      priority: 'standard',
      timeWindowStart: '08:00',
      timeWindowEnd: '16:00',
      serviceDurationMin: 8,
    },
    {
      id: 'cust-c4',
      code: 'C4',
      name: 'Frazer Town',
      x: 77.614,
      y: 12.9975,
      lat: 12.9975,
      lng: 77.614,
      demand: 8,
      eligibleDepots: [],
      priority: 'standard',
      timeWindowStart: '08:30',
      timeWindowEnd: '17:00',
      serviceDurationMin: 8,
    },
    {
      id: 'cust-c5',
      code: 'C5',
      name: 'Indiranagar',
      x: 77.6408,
      y: 12.9784,
      lat: 12.9784,
      lng: 77.6408,
      demand: 9,
      eligibleDepots: [],
      priority: 'high',
      timeWindowStart: '08:00',
      timeWindowEnd: '14:00',
      serviceDurationMin: 10,
    },
    {
      id: 'cust-c6',
      code: 'C6',
      name: 'Rajajinagar',
      x: 77.554,
      y: 12.981,
      lat: 12.981,
      lng: 77.554,
      demand: 10,
      eligibleDepots: [],
      priority: 'standard',
      timeWindowStart: '08:00',
      timeWindowEnd: '18:00',
      serviceDurationMin: 9,
    },
    {
      id: 'cust-c7',
      code: 'C7',
      name: 'Koramangala',
      x: 77.6245,
      y: 12.9352,
      lat: 12.9352,
      lng: 77.6245,
      demand: 7,
      eligibleDepots: [],
      priority: 'high',
      timeWindowStart: '08:00',
      timeWindowEnd: '15:00',
      serviceDurationMin: 8,
    },
    {
      id: 'cust-c8',
      code: 'C8',
      name: 'Jayanagar',
      x: 77.5838,
      y: 12.9299,
      lat: 12.9299,
      lng: 77.5838,
      demand: 9,
      eligibleDepots: [],
      priority: 'standard',
      timeWindowStart: '09:00',
      timeWindowEnd: '18:00',
      serviceDurationMin: 10,
    },
    {
      id: 'cust-c9',
      code: 'C9',
      name: 'BTM Layout',
      x: 77.6101,
      y: 12.9166,
      lat: 12.9166,
      lng: 77.6101,
      demand: 8,
      eligibleDepots: [],
      priority: 'standard',
      timeWindowStart: '08:00',
      timeWindowEnd: '16:00',
      serviceDurationMin: 8,
    },
    {
      id: 'cust-c10',
      code: 'C10',
      name: 'Bellandur',
      x: 77.6762,
      y: 12.9255,
      lat: 12.9255,
      lng: 77.6762,
      demand: 11,
      eligibleDepots: [],
      priority: 'critical',
      timeWindowStart: '07:30',
      timeWindowEnd: '13:00',
      serviceDurationMin: 12,
    },
  ];

  const vehicles: Vehicle[] = [
    {
      id: 'veh-v1',
      code: 'V1',
      name: 'North Cargo Van 01',
      depotCode: 'D1',
      vehicleType: 'LCV Diesel',
      capacity: 28,
      maxDistance: 80,
      fuelType: 'diesel',
      mileageKmPerUnit: 13.5,
      driverCostPerRoute: 450,
      driverCostPerKm: 4.5,
      maintenanceCostPerKm: 3.2,
      otherExpensePerRoute: 120,
      fixedCost: 350,
      costPerUnit: 0,
      gpsLat: 13.0358,
      gpsLng: 77.597,
      gpsUpdatedAt: now,
      active: true,
    },
    {
      id: 'veh-v2',
      code: 'V2',
      name: 'North EV Runner 02',
      depotCode: 'D1',
      vehicleType: 'EV Van',
      capacity: 28,
      maxDistance: 75,
      fuelType: 'ev',
      mileageKmPerUnit: 6.8,
      driverCostPerRoute: 450,
      driverCostPerKm: 4.0,
      maintenanceCostPerKm: 1.6,
      otherExpensePerRoute: 80,
      fixedCost: 300,
      costPerUnit: 0,
      gpsLat: 13.0358,
      gpsLng: 77.597,
      gpsUpdatedAt: now,
      active: true,
    },
    {
      id: 'veh-v3',
      code: 'V3',
      name: 'South CNG Mini 03',
      depotCode: 'D2',
      vehicleType: 'CNG Mini Truck',
      capacity: 30,
      maxDistance: 85,
      fuelType: 'cng',
      mileageKmPerUnit: 18.0,
      driverCostPerRoute: 480,
      driverCostPerKm: 4.2,
      maintenanceCostPerKm: 2.5,
      otherExpensePerRoute: 100,
      fixedCost: 320,
      costPerUnit: 0,
      gpsLat: 12.9121,
      gpsLng: 77.6446,
      gpsUpdatedAt: now,
      active: true,
    },
    {
      id: 'veh-v4',
      code: 'V4',
      name: 'South Diesel Box 04',
      depotCode: 'D2',
      vehicleType: 'LCV Diesel',
      capacity: 30,
      maxDistance: 90,
      fuelType: 'diesel',
      mileageKmPerUnit: 12.8,
      driverCostPerRoute: 500,
      driverCostPerKm: 4.5,
      maintenanceCostPerKm: 3.4,
      otherExpensePerRoute: 140,
      fixedCost: 380,
      costPerUnit: 0,
      gpsLat: 12.9121,
      gpsLng: 77.6446,
      gpsUpdatedAt: now,
      active: true,
    },
  ];

  return {
    workspace: {
      id: 'ws-bengaluru-geo',
      name: 'Bengaluru Metro',
      description: '',
      coordinateMode: 'geo',
      distanceUnit: 'km',
      costPerUnit: 18,
      fixedVehicleCost: 350,
      avgSpeedKmh: 28,
      fuelPrices: { ...DEFAULT_FUEL_PRICES },
      createdAt: now,
      updatedAt: now,
    },
    depots,
    customers,
    vehicles,
    runs: [],
  };
}

export function createBengaluruPeakWorkspace(): WorkspaceState {
  const now = new Date().toISOString();
  const base = createBengaluruGeoWorkspace();
  const depots: Depot[] = [
    ...base.depots,
    {
      id: 'dep-d3',
      code: 'D3',
      name: 'East Hub (Whitefield)',
      x: 77.7499,
      y: 12.9698,
      lat: 12.9698,
      lng: 77.7499,
      vehicles: 2,
      capacity: 58,
      address: 'ITPL Main Road, Whitefield',
      operatingHoursStart: '06:00',
      operatingHoursEnd: '23:00',
      maxDailyOrders: 70,
      active: true,
    },
  ];

  const extraCustomers: Customer[] = [
    { id: 'cust-c11', code: 'C11', name: 'Marathahalli', x: 77.6974, y: 12.9591, lat: 12.9591, lng: 77.6974, demand: 10, eligibleDepots: [], priority: 'high', timeWindowStart: '08:00', timeWindowEnd: '15:00', serviceDurationMin: 10 },
    { id: 'cust-c12', code: 'C12', name: 'KR Puram', x: 77.6952, y: 13.006, lat: 13.006, lng: 77.6952, demand: 9, eligibleDepots: [], priority: 'standard', timeWindowStart: '08:30', timeWindowEnd: '17:00', serviceDurationMin: 9 },
    { id: 'cust-c13', code: 'C13', name: 'Hoodi Circle', x: 77.7163, y: 12.9918, lat: 12.9918, lng: 77.7163, demand: 7, eligibleDepots: ['D3'], priority: 'standard', timeWindowStart: '09:00', timeWindowEnd: '18:00', serviceDurationMin: 8 },
    { id: 'cust-c14', code: 'C14', name: 'Sarjapur Road', x: 77.6845, y: 12.9098, lat: 12.9098, lng: 77.6845, demand: 12, eligibleDepots: [], priority: 'high', timeWindowStart: '08:00', timeWindowEnd: '14:00', serviceDurationMin: 11 },
    { id: 'cust-c15', code: 'C15', name: 'Electronic City', x: 77.6602, y: 12.8452, lat: 12.8452, lng: 77.6602, demand: 13, eligibleDepots: ['D2'], priority: 'critical', timeWindowStart: '07:30', timeWindowEnd: '13:30', serviceDurationMin: 14 },
    { id: 'cust-c16', code: 'C16', name: 'Banashankari', x: 77.5468, y: 12.9255, lat: 12.9255, lng: 77.5468, demand: 8, eligibleDepots: [], priority: 'standard', timeWindowStart: '08:30', timeWindowEnd: '18:00', serviceDurationMin: 8 },
    { id: 'cust-c17', code: 'C17', name: 'Yeshwanthpur', x: 77.5409, y: 13.0285, lat: 13.0285, lng: 77.5409, demand: 9, eligibleDepots: ['D1'], priority: 'standard', timeWindowStart: '08:00', timeWindowEnd: '17:00', serviceDurationMin: 10 },
    { id: 'cust-c18', code: 'C18', name: 'Varthur', x: 77.7468, y: 12.9406, lat: 12.9406, lng: 77.7468, demand: 8, eligibleDepots: ['D3'], priority: 'standard', timeWindowStart: '09:00', timeWindowEnd: '18:00', serviceDurationMin: 8 },
  ];

  const vehicles: Vehicle[] = [
    { ...base.vehicles[0], capacity: 32 },
    { ...base.vehicles[1], capacity: 30 },
    { ...base.vehicles[2], capacity: 34 },
    { ...base.vehicles[3], capacity: 34 },
    {
      id: 'veh-v5',
      code: 'V5',
      name: 'East EV Cargo 05',
      depotCode: 'D3',
      vehicleType: 'EV Van',
      capacity: 32,
      maxDistance: 85,
      fuelType: 'ev',
      mileageKmPerUnit: 7.0,
      driverCostPerRoute: 460,
      driverCostPerKm: 4.0,
      maintenanceCostPerKm: 1.5,
      otherExpensePerRoute: 90,
      fixedCost: 310,
      costPerUnit: 0,
      gpsLat: 12.9698,
      gpsLng: 77.7499,
      gpsUpdatedAt: now,
      active: true,
    },
    {
      id: 'veh-v6',
      code: 'V6',
      name: 'East Petrol Express 06',
      depotCode: 'D3',
      vehicleType: 'Tempo',
      capacity: 28,
      maxDistance: 80,
      fuelType: 'petrol',
      mileageKmPerUnit: 14.2,
      driverCostPerRoute: 440,
      driverCostPerKm: 4.2,
      maintenanceCostPerKm: 2.8,
      otherExpensePerRoute: 110,
      fixedCost: 330,
      costPerUnit: 0,
      gpsLat: 12.9698,
      gpsLng: 77.7499,
      gpsUpdatedAt: now,
      active: true,
    },
  ];

  return {
    workspace: {
      id: 'ws-bengaluru-peak',
      name: 'Bengaluru Peak',
      description: '',
      coordinateMode: 'geo',
      distanceUnit: 'km',
      costPerUnit: 18,
      fixedVehicleCost: 350,
      avgSpeedKmh: 26,
      fuelPrices: { ...DEFAULT_FUEL_PRICES },
      createdAt: now,
      updatedAt: now,
    },
    depots,
    customers: [...base.customers, ...extraCustomers],
    vehicles,
    runs: [],
  };
}

/**
 * Planar 50-customer benchmark dataset (3 depots, 50 customers).
 */
const PLANAR_CUSTOMERS: Array<{ id: string; x: number; y: number; demand: number }> = [
  { id: 'C1', x: 17, y: 72, demand: 7 }, { id: 'C2', x: 32, y: 15, demand: 20 },
  { id: 'C3', x: 97, y: 57, demand: 20 }, { id: 'C4', x: 83, y: 48, demand: 11 },
  { id: 'C5', x: 12, y: 62, demand: 5 }, { id: 'C6', x: 49, y: 55, demand: 5 },
  { id: 'C7', x: 89, y: 57, demand: 13 }, { id: 'C8', x: 92, y: 29, demand: 8 },
  { id: 'C9', x: 40, y: 3, demand: 5 }, { id: 'C10', x: 3, y: 83, demand: 5 },
  { id: 'C11', x: 48, y: 87, demand: 11 }, { id: 'C12', x: 54, y: 92, demand: 5 },
  { id: 'C13', x: 67, y: 28, demand: 19 }, { id: 'C14', x: 63, y: 70, demand: 12 },
  { id: 'C15', x: 44, y: 29, demand: 12 }, { id: 'C16', x: 97, y: 58, demand: 14 },
  { id: 'C17', x: 2, y: 53, demand: 8 }, { id: 'C18', x: 23, y: 80, demand: 14 },
  { id: 'C19', x: 15, y: 95, demand: 15 }, { id: 'C20', x: 92, y: 91, demand: 18 },
  { id: 'C21', x: 64, y: 85, demand: 11 }, { id: 'C22', x: 38, y: 36, demand: 20 },
  { id: 'C23', x: 64, y: 50, demand: 6 }, { id: 'C24', x: 61, y: 31, demand: 17 },
  { id: 'C25', x: 53, y: 85, demand: 10 }, { id: 'C26', x: 46, y: 70, demand: 16 },
  { id: 'C27', x: 11, y: 56, demand: 8 }, { id: 'C28', x: 99, y: 20, demand: 17 },
  { id: 'C29', x: 47, y: 62, demand: 5 }, { id: 'C30', x: 60, y: 5, demand: 14 },
  { id: 'C31', x: 90, y: 78, demand: 17 }, { id: 'C32', x: 82, y: 21, demand: 10 },
  { id: 'C33', x: 64, y: 29, demand: 5 }, { id: 'C34', x: 98, y: 25, demand: 12 },
  { id: 'C35', x: 51, y: 65, demand: 16 }, { id: 'C36', x: 73, y: 45, demand: 19 },
  { id: 'C37', x: 34, y: 84, demand: 5 }, { id: 'C38', x: 49, y: 100, demand: 9 },
  { id: 'C39', x: 66, y: 99, demand: 11 }, { id: 'C40', x: 54, y: 7, demand: 20 },
  { id: 'C41', x: 46, y: 72, demand: 11 }, { id: 'C42', x: 64, y: 52, demand: 20 },
  { id: 'C43', x: 45, y: 53, demand: 16 }, { id: 'C44', x: 0, y: 68, demand: 15 },
  { id: 'C45', x: 58, y: 76, demand: 5 }, { id: 'C46', x: 29, y: 81, demand: 10 },
  { id: 'C47', x: 70, y: 74, demand: 10 }, { id: 'C48', x: 11, y: 70, demand: 13 },
  { id: 'C49', x: 4, y: 86, demand: 7 }, { id: 'C50', x: 10, y: 2, demand: 19 },
];

export function createDemoPlanarWorkspace(): WorkspaceState {
  const now = new Date().toISOString();
  const depots: Depot[] = [
    { id: 'dep-planar-D1', code: 'D1', name: 'Depot D1', x: 20, y: 20, vehicles: 4, capacity: 100, address: '20, 20', active: true },
    { id: 'dep-planar-D2', code: 'D2', name: 'Depot D2', x: 80, y: 30, vehicles: 4, capacity: 100, address: '80, 30', active: true },
    { id: 'dep-planar-D3', code: 'D3', name: 'Depot D3', x: 50, y: 80, vehicles: 4, capacity: 100, address: '50, 80', active: true },
  ];

  const customers: Customer[] = PLANAR_CUSTOMERS.map((c) => ({
    id: `cust-planar-${c.id}`,
    code: c.id,
    name: `Stop ${c.id}`,
    x: c.x,
    y: c.y,
    demand: c.demand,
    eligibleDepots: [],
    priority: c.demand >= 18 ? 'high' : 'standard',
    serviceDurationMin: 5,
  }));

  const vehicles: Vehicle[] = [];
  let vNum = 1;
  for (const dep of depots) {
    for (let i = 0; i < dep.vehicles; i++) {
      const code = `V${vNum++}`;
      vehicles.push({
        id: `veh-planar-${code}`,
        code,
        name: `${dep.code} Truck ${i + 1}`,
        depotCode: dep.code,
        vehicleType: 'Standard Truck',
        capacity: dep.capacity,
        fuelType: i % 2 === 0 ? 'diesel' : 'cng',
        mileageKmPerUnit: i % 2 === 0 ? 12 : 16,
        driverCostPerRoute: 400,
        driverCostPerKm: 3.5,
        maintenanceCostPerKm: 2.0,
        otherExpensePerRoute: 0,
        fixedCost: 300,
        costPerUnit: 0,
        active: true,
      });
    }
  }

  return {
    workspace: {
      id: 'ws-planar-50',
      name: 'Planar Grid 50',
      description: '',
      coordinateMode: 'planar',
      distanceUnit: 'km',
      costPerUnit: 15,
      fixedVehicleCost: 300,
      avgSpeedKmh: 40,
      fuelPrices: { ...DEFAULT_FUEL_PRICES },
      createdAt: now,
      updatedAt: now,
    },
    depots,
    customers,
    vehicles,
    runs: [],
  };
}

export function createInitialWorkspaces(): Record<string, WorkspaceState> {
  const geo = createBengaluruGeoWorkspace();
  const peak = createBengaluruPeakWorkspace();
  const demo = createDemoPlanarWorkspace();
  return {
    [geo.workspace.id]: geo,
    [peak.workspace.id]: peak,
    [demo.workspace.id]: demo,
  };
}
