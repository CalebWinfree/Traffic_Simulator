import type { DemandLane, Intersection, Movement, RoadConnection, RoadSegment, SignalPlan, SimulationConfig, VehicleType } from "./types";

export interface ValidationResult {
  valid: boolean;
  errors: string[];
}

const movements: Movement[] = ["left", "through", "right"];
const vehicleTypes: VehicleType[] = ["car", "bus", "truck"];

function isFiniteNumber(value: number): boolean {
  return Number.isFinite(value);
}

function validatePoint(point: { xM: number; yM: number }, label: string, errors: string[]): void {
  if (!isFiniteNumber(point.xM) || !isFiniteNumber(point.yM)) errors.push(`${label} must contain finite x and y coordinates in meters.`);
}

function validateRoad(road: RoadSegment, roadIds: Set<string>, intersectionIds: Set<string>, errors: string[]): void {
  if (!road.id.trim()) errors.push("Road IDs must not be empty.");
  if (roadIds.has(road.id)) errors.push(`Road ID ${road.id} must be unique.`);
  roadIds.add(road.id);
  validatePoint(road.start, `Road ${road.id} start`, errors);
  validatePoint(road.end, `Road ${road.id} end`, errors);
  if (!isFiniteNumber(road.lengthM) || road.lengthM < 50 || road.lengthM > 2000) errors.push(`Road ${road.id} length must be between 50 and 2000 meters.`);
  const dx = road.end.xM - road.start.xM;
  const dy = road.end.yM - road.start.yM;
  const geometryLength = Math.hypot(dx, dy);
  if (!isFiniteNumber(geometryLength) || geometryLength <= 0) errors.push(`Road ${road.id} must have distinct endpoints.`);
  else if (Math.abs(geometryLength - road.lengthM) > 1e-6) errors.push(`Road ${road.id} length must match its straight-line geometry.`);
  if (!Number.isInteger(road.lanes) || road.lanes < 1 || road.lanes > 4) errors.push(`Road ${road.id} must have 1 to 4 lanes.`);
  if (!isFiniteNumber(road.speedLimitMps) || road.speedLimitMps < 10 * 0.44704 || road.speedLimitMps > 75 * 0.44704) errors.push(`Road ${road.id} speed must be between 10 and 75 mph.`);
  for (const intersectionId of [road.startIntersectionId, road.endIntersectionId]) {
    if (intersectionId !== undefined && !intersectionIds.has(intersectionId)) errors.push(`Road ${road.id} references unknown intersection ${intersectionId}.`);
  }
}

function validateIntersection(intersection: Intersection, intersectionIds: Set<string>, signalIds: Set<string>, errors: string[]): void {
  if (!intersection.id.trim()) errors.push("Intersection IDs must not be empty.");
  if (intersectionIds.has(intersection.id)) errors.push(`Intersection ID ${intersection.id} must be unique.`);
  intersectionIds.add(intersection.id);
  validatePoint(intersection.position, `Intersection ${intersection.id}`, errors);
  if (intersection.control === "signal" && !intersection.signalId) errors.push(`Signalized intersection ${intersection.id} must reference a signal.`);
  if (intersection.signalId !== undefined && !signalIds.has(intersection.signalId)) errors.push(`Intersection ${intersection.id} references unknown signal ${intersection.signalId}.`);
}

function validateDemand(lane: DemandLane, roadIds: Set<string>, errors: string[]): void {
  if (!lane.laneId.trim()) errors.push("Demand lane IDs must not be empty.");
  if (!roadIds.has(lane.roadId)) errors.push(`Demand lane ${lane.laneId} references an unknown road.`);
  if (lane.laneIndex !== undefined && (!Number.isInteger(lane.laneIndex) || lane.laneIndex < 0)) errors.push(`Demand lane ${lane.laneId} must use a non-negative integer lane index.`);
  if (!isFiniteNumber(lane.spawnRateVph) || lane.spawnRateVph < 0 || lane.spawnRateVph > 1800) {
    errors.push(`Demand lane ${lane.laneId} must be between 0 and 1800 vehicles/hour/lane.`);
  }
  const weights = movements.map((movement) => lane.movementWeights[movement] ?? 0);
  if (weights.some((weight) => !isFiniteNumber(weight) || weight < 0)) errors.push(`Demand lane ${lane.laneId} has invalid movement weights.`);
  if (weights.every((weight) => weight === 0)) errors.push(`Demand lane ${lane.laneId} needs at least one valid movement.`);
  const mixKeys = Object.keys(lane.vehicleMix);
  if (mixKeys.some((key) => !vehicleTypes.includes(key as VehicleType))) errors.push(`Vehicle mix for ${lane.laneId} contains an unknown vehicle type.`);
  const mixValues = vehicleTypes.map((type) => lane.vehicleMix[type]);
  if (mixValues.some((value) => !isFiniteNumber(value) || value < 0)) errors.push(`Vehicle mix for ${lane.laneId} must contain non-negative finite proportions.`);
  const mixTotal = mixValues.reduce((total, value) => total + value, 0);
  if (Math.abs(mixTotal - 1) > 1e-9) errors.push(`Vehicle mix for ${lane.laneId} must total 1.0.`);
}

function validateConnection(connection: RoadConnection, roadIds: Set<string>, intersectionIds: Set<string>, errors: string[]): void {
  if (!roadIds.has(connection.fromRoadId)) errors.push(`Connection references unknown incoming road ${connection.fromRoadId}.`);
  if (!roadIds.has(connection.toRoadId)) errors.push(`Connection references unknown outgoing road ${connection.toRoadId}.`);
  if (!intersectionIds.has(connection.intersectionId)) errors.push(`Connection references unknown intersection ${connection.intersectionId}.`);
  if (!movements.includes(connection.movement)) errors.push(`Connection ${connection.fromRoadId}->${connection.toRoadId} has an invalid movement.`);
}

function validateSignal(signal: SignalPlan, errors: string[]): void {
  if (!signal.id.trim()) errors.push("Signal IDs must not be empty.");
  if (signal.phases.length === 0) errors.push(`Signal ${signal.id} must contain at least one phase.`);
  for (const phase of signal.phases) {
    const min = phase.color === "green" ? 5 : phase.color === "yellow" ? 2 : 0;
    const max = phase.color === "green" ? 120 : phase.color === "yellow" ? 6 : 5;
    if (!isFiniteNumber(phase.durationS) || phase.durationS < min || phase.durationS > max) {
      errors.push(`${signal.id}/${phase.name} must be between ${min} and ${max} seconds.`);
    }
    if (new Set(phase.permittedMovements).size !== phase.permittedMovements.length) {
      errors.push(`${signal.id}/${phase.name} contains duplicate movements.`);
    }
  }
  if (signal.offsetS !== undefined && (!isFiniteNumber(signal.offsetS) || signal.offsetS < 0)) errors.push(`Signal ${signal.id} offset must be a non-negative finite number of seconds.`);
}

export function validateConfig(config: SimulationConfig): ValidationResult {
  const errors: string[] = [];
  const roadIds = new Set<string>();
  const signalIds = new Set<string>();
  for (const signal of config.signals) {
    if (signalIds.has(signal.id)) errors.push(`Signal ID ${signal.id} must be unique.`);
    signalIds.add(signal.id);
  }
  const intersectionIds = new Set<string>();
  for (const intersection of config.intersections ?? []) validateIntersection(intersection, intersectionIds, signalIds, errors);
  for (const road of config.roads) validateRoad(road, roadIds, intersectionIds, errors);
  const connectionKeys = new Set<string>();
  for (const connection of config.connections ?? []) {
    const key = `${connection.fromRoadId}|${connection.intersectionId}|${connection.movement}`;
    if (connectionKeys.has(key)) errors.push(`Connection ${key} must be unique.`);
    connectionKeys.add(key);
    validateConnection(connection, roadIds, intersectionIds, errors);
  }
  for (const lane of config.demand) validateDemand(lane, roadIds, errors);
  for (const signal of config.signals) validateSignal(signal, errors);
  if (!Number.isSafeInteger(config.seed)) errors.push("The random seed must be a safe integer.");
  if (config.dtS !== undefined && config.dtS !== 0.1) errors.push("The simulation timestep must be 0.1 seconds.");
  return { valid: errors.length === 0, errors };
}
