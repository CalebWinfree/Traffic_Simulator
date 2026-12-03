import { SeededRandom } from "./rng";
import { getSignalState } from "./signals";
import { validateConfig } from "./validation";
import { VEHICLE_LENGTH_M, type DemandLane, type Movement, type RoadSegment, type SimulationConfig, type SimulationSnapshot, type Vehicle, type VehicleType } from "./types";

const MAX_BRAKING_MPS2 = 4;
const MAX_ACCELERATION_MPS2 = 2;

export class TrafficSimulator {
  private readonly config: SimulationConfig;
  private readonly random: SeededRandom;
  private readonly roads: Map<string, RoadSegment>;
  private readonly demand: DemandLane[];
  private readonly waiting: Map<string, Array<{ type: VehicleType; movement: Movement; enteredAtS: number }>> = new Map();
  private vehicles: Vehicle[] = [];
  private timeS = 0;
  private nextVehicleId = 1;
  private completedTrips = 0;
  private collisions = 0;
  private redLightViolations = 0;

  public constructor(config: SimulationConfig) {
    const result = validateConfig(config);
    if (!result.valid) throw new Error(result.errors.join(" "));
    this.config = { ...config, dtS: 0.1 };
    this.random = new SeededRandom(config.seed);
    this.roads = new Map(config.roads.map((road) => [road.id, road]));
    this.demand = config.demand;
    for (const lane of config.demand) this.waiting.set(lane.laneId, []);
  }

  public step(): SimulationSnapshot {
    this.spawnArrivals();
    this.updateVehicles();
    this.timeS += this.config.dtS ?? 0.1;
    return this.snapshot();
  }

  public reset(): void {
    this.vehicles = [];
    this.timeS = 0;
    this.nextVehicleId = 1;
    this.completedTrips = 0;
    this.collisions = 0;
    this.redLightViolations = 0;
    for (const queue of this.waiting.values()) queue.length = 0;
  }

  public snapshot(): SimulationSnapshot {
    return {
      timeS: this.timeS,
      vehicles: this.vehicles.map((vehicle) => ({ ...vehicle })),
      completedTrips: this.completedTrips,
      collisions: this.collisions,
      redLightViolations: this.redLightViolations,
    };
  }

  private spawnArrivals(): void {
    for (const lane of this.demand) {
      const arrivals = this.random.poisson((lane.spawnRateVph * (this.config.dtS ?? 0.1)) / 3600);
      for (let index = 0; index < arrivals; index += 1) {
        const type = this.random.weighted(Object.entries(lane.vehicleMix) as Array<[VehicleType, number]>);
        const movement = this.random.weighted((Object.entries(lane.movementWeights) as Array<[Movement, number]>).filter(([, weight]) => weight > 0));
        const queued = this.waiting.get(lane.laneId);
        if (!queued) continue;
        queued.push({ type, movement, enteredAtS: this.timeS });
      }
      this.admitQueued(lane);
    }
  }

  private admitQueued(lane: DemandLane): void {
    const queue = this.waiting.get(lane.laneId);
    const road = this.roads.get(lane.roadId);
    if (!queue || !road) return;
    while (queue.length > 0 && this.hasEntrySpace(road, lane.laneId)) {
      const next = queue.shift();
      if (!next) return;
      this.vehicles.push({ id: this.nextVehicleId++, type: next.type, lengthM: VEHICLE_LENGTH_M[next.type], roadId: road.id, lane: Number(lane.laneId.replace(/\D/g, "")) || 0, positionM: 0, speedMps: 0, movement: next.movement, enteredAtS: next.enteredAtS });
    }
  }

  private hasEntrySpace(road: RoadSegment, laneId: string): boolean {
    const lane = Number(laneId.replace(/\D/g, "")) || 0;
    return !this.vehicles.some((vehicle) => vehicle.roadId === road.id && vehicle.lane === lane && vehicle.positionM < vehicle.lengthM + 8);
  }

  private updateVehicles(): void {
    const dt = this.config.dtS ?? 0.1;
    const ordered = [...this.vehicles].sort((a, b) => b.positionM - a.positionM || a.id - b.id);
    for (const vehicle of ordered) {
      const road = this.roads.get(vehicle.roadId);
      if (!road) continue;
      const leader = ordered.find((candidate) => candidate.id !== vehicle.id && candidate.roadId === vehicle.roadId && candidate.lane === vehicle.lane && candidate.positionM > vehicle.positionM);
      const gap = leader ? leader.positionM - vehicle.positionM - leader.lengthM : Number.POSITIVE_INFINITY;
      const safeGap = 2 + 1.5 * vehicle.speedMps;
      const signal = road.signalId ? this.config.signals.find((candidate) => candidate.id === road.signalId) : undefined;
      const state = signal ? getSignalState(signal, this.timeS) : undefined;
      const atStopLine = road.lengthM - vehicle.positionM < Math.max(8, vehicle.speedMps * vehicle.speedMps / (2 * MAX_BRAKING_MPS2));
      const blocked = gap < safeGap || (Boolean(state) && atStopLine && (state?.color !== "green" || !state.permittedMovements.includes(vehicle.movement)));
      const targetSpeed = blocked ? Math.max(0, Math.sqrt(Math.max(0, gap * 2 * MAX_BRAKING_MPS2))) : road.speedLimitMps;
      const acceleration = Math.max(-MAX_BRAKING_MPS2, Math.min(MAX_ACCELERATION_MPS2, (targetSpeed - vehicle.speedMps) / dt));
      vehicle.speedMps = Math.max(0, Math.min(road.speedLimitMps, vehicle.speedMps + acceleration * dt));
      vehicle.positionM += vehicle.speedMps * dt;
      if (vehicle.positionM >= road.lengthM) {
        if (state && state.color !== "green" && atStopLine) this.redLightViolations += 1;
        this.completedTrips += 1;
        this.vehicles = this.vehicles.filter((candidate) => candidate.id !== vehicle.id);
      }
    }
    this.detectCollisions();
  }

  private detectCollisions(): void {
    for (const first of this.vehicles) {
      for (const second of this.vehicles) {
        if (first.id < second.id && first.roadId === second.roadId && first.lane === second.lane && Math.abs(first.positionM - second.positionM) < Math.max(first.lengthM, second.lengthM)) this.collisions += 1;
      }
    }
  }
}
