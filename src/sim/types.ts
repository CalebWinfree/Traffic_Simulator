export type VehicleType = "car" | "bus" | "truck";
export type Movement = "left" | "through" | "right";
export type SignalColor = "green" | "yellow" | "all-red";
export type IntersectionControl = "stop" | "yield" | "signal" | "roundabout";

export interface PointM {
  xM: number;
  yM: number;
}

export interface Intersection {
  id: string;
  position: PointM;
  control: IntersectionControl;
  signalId?: string;
}

export interface RoadSegment {
  id: string;
  start: PointM;
  end: PointM;
  lengthM: number;
  lanes: number;
  speedLimitMps: number;
  startIntersectionId?: string;
  endIntersectionId?: string;
  signalId?: string;
}

export interface RoadConnection {
  fromRoadId: string;
  toRoadId: string;
  intersectionId: string;
  movement: Movement;
}

export interface DemandLane {
  laneId: string;
  roadId: string;
  laneIndex?: number;
  spawnRateVph: number;
  movementWeights: Partial<Record<Movement, number>>;
  vehicleMix: Record<VehicleType, number>;
}

export interface SignalPhase {
  name: string;
  color: SignalColor;
  durationS: number;
  permittedMovements: Movement[];
}

export interface SignalPlan {
  id: string;
  phases: SignalPhase[];
  offsetS?: number;
}

export interface SimulationConfig {
  roads: RoadSegment[];
  intersections?: Intersection[];
  connections?: RoadConnection[];
  demand: DemandLane[];
  signals: SignalPlan[];
  seed: number;
  dtS?: number;
}

export interface Vehicle {
  id: number;
  type: VehicleType;
  lengthM: number;
  roadId: string;
  lane: number;
  positionM: number;
  speedMps: number;
  movement: Movement;
  enteredAtS: number;
  route: string[];
  routeIndex: number;
}

export interface SimulationSnapshot {
  timeS: number;
  vehicles: Vehicle[];
  completedTrips: number;
  totalDelayS: number;
  collisions: number;
  redLightViolations: number;
}

export const VEHICLE_LENGTH_M: Record<VehicleType, number> = {
  car: 4.5,
  bus: 12,
  truck: 10,
};

export const MPH_TO_MPS = 0.44704;
export const MPS_TO_MPH = 1 / MPH_TO_MPS;
