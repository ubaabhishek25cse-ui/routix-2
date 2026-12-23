export type CoordinateMode = 'geo' | 'planar';
export type DistanceUnit = 'km' | 'mi';
export type CustomerPriority = 'standard' | 'high' | 'critical';
export type FuelType = 'diesel' | 'petrol' | 'cng' | 'ev';

export type SolverAlgorithm =
  | 'ortools'
  | 'pyvrp'
  | 'graph-matching'
  | 'tabu'
  | 'vns'
  | 'hybrid';

export type WorkspaceTab =
  | 'overview'
  | 'inputs'
  | 'optimize'
  | 'compare'
  | 'results'
  | 'history'
  | 'settings';

export interface FuelPrices {
  diesel: number; // INR per L
  petrol: number; // INR per L
  cng: number; // INR per kg
  ev: number; // INR per kWh
}

export interface WorkspaceConfig {
  id: string;
  name: string;
  description: string;
  sourceLabel?: string;
  coordinateMode: CoordinateMode;
  distanceUnit: DistanceUnit;
  costPerUnit: number;
  fixedVehicleCost: number;
  avgSpeedKmh: number;
  fuelPrices: FuelPrices;
  createdAt: string;
  updatedAt: string;
}

export interface Depot {
  id: string;
  code: string;
  name: string;
  x: number;
  y: number;
  lat?: number;
  lng?: number;
  vehicles: number;
  capacity: number;
  address?: string;
  operatingHoursStart?: string;
  operatingHoursEnd?: string;
  maxDailyOrders?: number;
  active: boolean;
}

export interface Customer {
  id: string;
  code: string;
  name: string;
  x: number;
  y: number;
  lat?: number;
  lng?: number;
  demand: number;
  eligibleDepots: string[];
  priority: CustomerPriority;
  address?: string;
  timeWindowStart?: string;
  timeWindowEnd?: string;
  serviceDurationMin?: number;
}

export interface Vehicle {
  id: string;
  code: string;
  name: string;
  depotCode: string;
  vehicleType?: string;
  capacity: number;
  maxDistance?: number;
  fuelType?: FuelType;
  mileageKmPerUnit?: number;
  driverCostPerRoute?: number;
  driverCostPerKm?: number;
  maintenanceCostPerKm?: number;
  otherExpensePerRoute?: number;
  fixedCost: number;
  costPerUnit: number;
  gpsLat?: number;
  gpsLng?: number;
  gpsUpdatedAt?: string;
  active: boolean;
}

export interface RouteCostBreakdown {
  fuelUsedUnits: number | null;
  fuelUnit: string | null;
  fuelCost: number;
  driverCost: number;
  maintenanceCost: number;
  fixedCost: number;
  otherExpense: number;
  fallbackVariableCost: number;
  totalEstimatedCost: number;
  missingFields: string[];
  configured: boolean;
}

export interface RouteStop {
  sequence: number;
  customerId: string;
  code: string;
  name: string;
  demand: number;
  priority: CustomerPriority;
  x: number;
  y: number;
  lat?: number;
  lng?: number;
  vehicleCode: string;
  depotCode: string;
  color: string;
  legDistance: number;
  cumulativeDistance: number;
  cumulativeLoad: number;
  etaMin: number;
  serviceDurationMin: number;
  timeWindowStart?: string;
  timeWindowEnd?: string;
  windowViolation: boolean;
}

export interface VehicleRoute {
  vehicleId: string;
  vehicleCode: string;
  vehicleName: string;
  vehicleType?: string;
  depotCode: string;
  depotName: string;
  fuelType?: FuelType;
  capacity: number;
  maxDistance?: number;
  load: number;
  utilizationPct: number;
  distance: number; // in workspace distanceUnit (or planar units)
  distanceKm: number;
  returnLegDistance: number;
  durationMin: number;
  serviceDurationMin: number;
  numStops: number;
  used: boolean;
  color: string;
  nodeSequence: number[];
  stopLabels: string[];
  routeString: string;
  coords: Array<[number, number]>; // [lat, lng] in geo mode, [y, x] in planar
  customers: RouteStop[];
  cost: RouteCostBreakdown;
  violations: string[];
}

export interface CostSummary {
  totalFuelCost: number;
  totalDriverCost: number;
  totalMaintenanceCost: number;
  totalFixedCost: number;
  totalOtherExpense: number;
  totalFallbackVariableCost: number;
  totalEstimatedCost: number;
  configuredRoutes: number;
  activeRoutes: number;
  incompleteVehicles: string[];
}

export interface ConvergencePoint {
  iteration: number;
  bestDistance: number;
}

export interface PipelineStep {
  id:
    | 'validation'
    | 'depot-assignment'
    | 'vehicle-allocation'
    | 'algorithm'
    | 'route-generation'
    | 'constraint-validation'
    | 'final-results';
  label: string;
  status: 'pending' | 'running' | 'done' | 'error';
  detail: string;
}

export interface OptimizationRun {
  id: string;
  workspaceId: string;
  label: string;
  algorithm: SolverAlgorithm;
  algorithmName: string;
  algorithmShortName: string;
  seed: number;
  timeBudgetSec: number;
  timestamp: string;
  runtimeMs: number;
  iterations: number;
  feasible: boolean;
  coordinateMode: CoordinateMode;
  distanceUnit: DistanceUnit;
  totalDistance: number;
  totalDistanceKm: number;
  totalDurationMin: number;
  totalServiceMin: number;
  vehiclesUsed: number;
  totalVehicles: number;
  customersServed: number;
  totalCustomers: number;
  totalLoad: number;
  totalCapacity: number;
  usedCapacity: number;
  vehicleUtilizationPct: number;
  fleetUtilizationPct: number;
  totalCost: number;
  costSummary: CostSummary;
  routes: VehicleRoute[];
  customerAssignments: Record<string, RouteStop>;
  unassignedCustomers: string[];
  errors: string[];
  warnings: string[];
  convergence: ConvergencePoint[];
  adaptiveNotes?: string[];
  selectedAlgorithmName?: string;
  pipelineSteps: PipelineStep[];
}

export interface ComparisonEntry {
  algorithm: SolverAlgorithm;
  name: string;
  shortName: string;
  status: 'pending' | 'running' | 'success' | 'error';
  error?: string;
  run?: OptimizationRun;
}

export interface WorkspaceState {
  workspace: WorkspaceConfig;
  depots: Depot[];
  customers: Customer[];
  vehicles: Vehicle[];
  runs: OptimizationRun[];
}

export interface RoutixStore {
  activeWorkspaceId: string;
  workspaces: Record<string, WorkspaceState>;
}
