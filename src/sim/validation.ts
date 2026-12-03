import type { DemandLane, Movement, SignalPlan, SimulationConfig } from "./types";

export interface ValidationResult {
  valid: boolean;
  errors: string[];
}

const movements: Movement[] = ["left", "through", "right"];

function validateDemand(lane: DemandLane, roadIds: Set<string>, errors: string[]): void {
  if (!roadIds.has(lane.roadId)) errors.push(`Demand lane ${lane.laneId} references an unknown road.`);
  if (lane.spawnRateVph < 0 || lane.spawnRateVph > 1800) {
    errors.push(`Demand lane ${lane.laneId} must be between 0 and 1800 vehicles/hour/lane.`);
  }
  const weights = movements.map((movement) => lane.movementWeights[movement] ?? 0);
  if (weights.some((weight) => weight < 0)) errors.push(`Demand lane ${lane.laneId} has a negative movement weight.`);
  if (weights.every((weight) => weight === 0)) errors.push(`Demand lane ${lane.laneId} needs at least one valid movement.`);
  const mixTotal = Object.values(lane.vehicleMix).reduce((total, value) => total + value, 0);
  if (Math.abs(mixTotal - 1) > 1e-9) errors.push(`Vehicle mix for ${lane.laneId} must total 1.0.`);
}

function validateSignal(signal: SignalPlan, errors: string[]): void {
  if (signal.phases.length === 0) errors.push(`Signal ${signal.id} must contain at least one phase.`);
  for (const phase of signal.phases) {
    const min = phase.color === "green" ? 5 : phase.color === "yellow" ? 2 : 0;
    const max = phase.color === "green" ? 120 : phase.color === "yellow" ? 6 : 5;
    if (phase.durationS < min || phase.durationS > max) {
      errors.push(`${signal.id}/${phase.name} must be between ${min} and ${max} seconds.`);
    }
    if (new Set(phase.permittedMovements).size !== phase.permittedMovements.length) {
      errors.push(`${signal.id}/${phase.name} contains duplicate movements.`);
    }
  }
}

export function validateConfig(config: SimulationConfig): ValidationResult {
  const errors: string[] = [];
  const roadIds = new Set<string>();
  for (const road of config.roads) {
    if (roadIds.has(road.id)) errors.push(`Road ID ${road.id} must be unique.`);
    roadIds.add(road.id);
    if (road.lengthM <= 0) errors.push(`Road ${road.id} must have positive length in meters.`);
    if (road.lanes < 1 || road.lanes > 4 || !Number.isInteger(road.lanes)) errors.push(`Road ${road.id} must have 1 to 4 lanes.`);
    if (road.speedLimitMps < 10 * 0.44704 || road.speedLimitMps > 75 * 0.44704) errors.push(`Road ${road.id} speed must be between 10 and 75 mph.`);
  }
  for (const lane of config.demand) validateDemand(lane, roadIds, errors);
  for (const signal of config.signals) validateSignal(signal, errors);
  if (!Number.isInteger(config.seed)) errors.push("The random seed must be an integer.");
  if (config.dtS !== undefined && config.dtS !== 0.1) errors.push("The simulation timestep must be 0.1 seconds.");
  return { valid: errors.length === 0, errors };
}
