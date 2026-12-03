import { SeededRandom } from "./rng";
import { getSignalState } from "./signals";
import { validateConfig } from "./validation";
import { VEHICLE_LENGTH_M, type DemandLane, type Intersection, type Movement, type RoadSegment, type SimulationConfig, type SimulationSnapshot, type Vehicle, type VehicleType } from "./types";

const MAX_BRAKING_MPS2 = 4;
const MAX_ACCELERATION_MPS2 = 2;
const STOP_LINE_BUFFER_M = 1;

interface WaitingVehicle {
  type: VehicleType;
  movement: Movement;
  enteredAtS: number;
  route: string[];
}

export class TrafficSimulator {
  private readonly config: SimulationConfig;
  private random: SeededRandom;
  private readonly roads: Map<string, RoadSegment>;
  private readonly intersections: Map<string, Intersection>;
  private readonly demand: DemandLane[];
  private readonly waiting: Map<string, WaitingVehicle[]> = new Map();
  private readonly reservations: Map<string, number> = new Map();
  private vehicles: Vehicle[] = [];
  private timeS = 0;
  private nextVehicleId = 1;
  private completedTrips = 0;
  private totalDelayS = 0;
  private collisions = 0;
  private redLightViolations = 0;

  public constructor(config: SimulationConfig) {
    const result = validateConfig(config);
    if (!result.valid) throw new Error(result.errors.join(" "));
    this.config = { ...config, dtS: 0.1 };
    this.random = new SeededRandom(config.seed);
    this.roads = new Map(config.roads.map((road) => [road.id, road]));
    this.intersections = new Map((config.intersections ?? []).map((intersection) => [intersection.id, intersection]));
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
    this.totalDelayS = 0;
    this.collisions = 0;
    this.redLightViolations = 0;
    this.reservations.clear();
    this.random = new SeededRandom(this.config.seed);
    for (const queue of this.waiting.values()) queue.length = 0;
  }

  public snapshot(): SimulationSnapshot {
    return {
      timeS: this.timeS,
      vehicles: this.vehicles.map((vehicle) => ({ ...vehicle, route: [...vehicle.route] })),
      completedTrips: this.completedTrips,
      totalDelayS: this.totalDelayS,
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
        const queue = this.waiting.get(lane.laneId);
        if (queue) queue.push({ type, movement, enteredAtS: this.timeS, route: this.buildRoute(lane.roadId, movement) });
      }
      this.admitQueued(lane);
    }
  }

  private buildRoute(startRoadId: string, movement: Movement): string[] {
    const route = [startRoadId];
    const connections = this.config.connections ?? [];
    const visited = new Set(route);
    let current = startRoadId;
    while (true) {
      const connection = connections.find((candidate) => candidate.fromRoadId === current && candidate.movement === movement);
      if (!connection || visited.has(connection.toRoadId)) return route;
      route.push(connection.toRoadId);
      visited.add(connection.toRoadId);
      current = connection.toRoadId;
    }
  }

  private admitQueued(lane: DemandLane): void {
    const queue = this.waiting.get(lane.laneId);
    const road = this.roads.get(lane.roadId);
    if (!queue || !road) return;
    const laneIndex = lane.laneIndex ?? (Number(lane.laneId.replace(/\D/g, "")) || 0);
    while (queue.length > 0 && this.hasEntrySpace(road, laneIndex)) {
      const next = queue.shift();
      if (!next) return;
      this.vehicles.push({
        id: this.nextVehicleId++, type: next.type, lengthM: VEHICLE_LENGTH_M[next.type], roadId: road.id,
        lane: Math.min(laneIndex, road.lanes - 1), positionM: 0, speedMps: 0, movement: next.movement,
        enteredAtS: next.enteredAtS, route: next.route, routeIndex: 0,
      });
    }
  }

  private hasEntrySpace(road: RoadSegment, lane: number): boolean {
    return !this.vehicles.some((vehicle) => vehicle.roadId === road.id && vehicle.lane === lane && vehicle.positionM < vehicle.lengthM + 8);
  }

  private updateVehicles(): void {
    const dt = this.config.dtS ?? 0.1;
    const ordered = [...this.vehicles].sort((a, b) => b.positionM - a.positionM || a.id - b.id);
    for (const vehicle of ordered) {
      if (!this.vehicles.includes(vehicle)) continue;
      const road = this.roads.get(vehicle.roadId);
      if (!road) continue;
      this.tryLaneChange(vehicle, road, ordered);
      const leader = this.findLeader(vehicle, ordered);
      const gap = leader ? leader.positionM - vehicle.positionM - leader.lengthM : Number.POSITIVE_INFINITY;
      const intersection = this.getEndIntersection(vehicle, road);
      const atStopLine = this.distanceToEnd(vehicle, road) <= Math.max(8, vehicle.speedMps * vehicle.speedMps / (2 * MAX_BRAKING_MPS2));
      const allowed = !intersection || this.mayEnterIntersection(vehicle, intersection);
      const outgoingBlocked = this.isOutgoingBlocked(vehicle);
      const blocked = gap < this.safeGap(vehicle) || (atStopLine && (!allowed || outgoingBlocked));
      const targetGap = Math.min(gap, this.distanceToEnd(vehicle, road) - STOP_LINE_BUFFER_M);
      const targetSpeed = blocked ? this.speedForGap(targetGap) : road.speedLimitMps;
      const acceleration = Math.max(-MAX_BRAKING_MPS2, Math.min(MAX_ACCELERATION_MPS2, (targetSpeed - vehicle.speedMps) / dt));
      vehicle.speedMps = Math.max(0, Math.min(road.speedLimitMps, vehicle.speedMps + acceleration * dt));
      vehicle.positionM += vehicle.speedMps * dt;
      if (vehicle.positionM >= road.lengthM) this.finishOrTransition(vehicle, road, intersection, allowed && !outgoingBlocked);
    }
    this.detectCollisions();
  }

  private findLeader(vehicle: Vehicle, ordered: Vehicle[]): Vehicle | undefined {
    return ordered.find((candidate) => candidate.id !== vehicle.id && candidate.roadId === vehicle.roadId && candidate.lane === vehicle.lane && candidate.positionM > vehicle.positionM);
  }

  private safeGap(vehicle: Vehicle): number {
    return 2 + 1.5 * vehicle.speedMps;
  }

  private speedForGap(gap: number): number {
    if (!Number.isFinite(gap)) return 0;
    return Math.sqrt(Math.max(0, gap) * 2 * MAX_BRAKING_MPS2);
  }

  private distanceToEnd(vehicle: Vehicle, road: RoadSegment): number {
    return Math.max(0, road.lengthM - vehicle.positionM);
  }

  private getEndIntersection(vehicle: Vehicle, road: RoadSegment): Intersection | undefined {
    const connection = (this.config.connections ?? []).find((candidate) => candidate.fromRoadId === vehicle.roadId && candidate.toRoadId === vehicle.route[vehicle.routeIndex + 1] && candidate.movement === vehicle.movement);
    const intersectionId = connection?.intersectionId ?? road.endIntersectionId;
    const intersection = intersectionId ? this.intersections.get(intersectionId) : undefined;
    if (intersection) return intersection;
    if (road.signalId) return { id: road.signalId, position: road.end, control: "signal", signalId: road.signalId };
    return undefined;
  }

  private mayEnterIntersection(vehicle: Vehicle, intersection: Intersection): boolean {
    if (intersection.control === "signal") {
      const signal = this.config.signals.find((candidate) => candidate.id === intersection.signalId);
      if (!signal) return false;
      const state = getSignalState(signal, this.timeS);
      if (state.color !== "green" || !state.permittedMovements.includes(vehicle.movement)) return false;
    }
    const reservation = this.reservations.get(intersection.id);
    if (reservation !== undefined && reservation !== vehicle.id) return false;
    this.reservations.set(intersection.id, vehicle.id);
    return true;
  }

  private isOutgoingBlocked(vehicle: Vehicle): boolean {
    const nextRoadId = vehicle.route[vehicle.routeIndex + 1];
    if (!nextRoadId) return false;
    const nextRoad = this.roads.get(nextRoadId);
    if (!nextRoad) return true;
    return !this.hasEntrySpace(nextRoad, Math.min(vehicle.lane, nextRoad.lanes - 1));
  }

  private finishOrTransition(vehicle: Vehicle, road: RoadSegment, intersection: Intersection | undefined, allowed: boolean): void {
    if (!allowed) {
      vehicle.positionM = Math.max(0, road.lengthM - STOP_LINE_BUFFER_M);
      vehicle.speedMps = 0;
      return;
    }
    const nextRoadId = vehicle.route[vehicle.routeIndex + 1];
    if (nextRoadId) {
      const nextRoad = this.roads.get(nextRoadId);
      if (!nextRoad) return;
      vehicle.roadId = nextRoad.id;
      vehicle.routeIndex += 1;
      vehicle.lane = Math.min(vehicle.lane, nextRoad.lanes - 1);
      vehicle.positionM = 0;
      if (intersection) this.reservations.delete(intersection.id);
      return;
    }
    if (intersection) this.reservations.delete(intersection.id);
    this.completedTrips += 1;
    const expectedTravelTimeS = vehicle.route.reduce((total, routeRoadId) => {
      const routeRoad = this.roads.get(routeRoadId);
      return routeRoad ? total + routeRoad.lengthM / routeRoad.speedLimitMps : total;
    }, 0);
    this.totalDelayS += Math.max(0, this.timeS - vehicle.enteredAtS - expectedTravelTimeS);
    this.vehicles = this.vehicles.filter((candidate) => candidate.id !== vehicle.id);
  }

  private tryLaneChange(vehicle: Vehicle, road: RoadSegment, ordered: Vehicle[]): void {
    if (vehicle.positionM > road.lengthM - 20) return;
    const leader = this.findLeader(vehicle, ordered);
    if (!leader || leader.speedMps >= road.speedLimitMps * 0.8) return;
    for (const targetLane of [vehicle.lane - 1, vehicle.lane + 1]) {
      if (targetLane < 0 || targetLane >= road.lanes) continue;
      const nearby = ordered.filter((candidate) => candidate.id !== vehicle.id && candidate.roadId === vehicle.roadId && candidate.lane === targetLane);
      const ahead = nearby.filter((candidate) => candidate.positionM >= vehicle.positionM).sort((a, b) => a.positionM - b.positionM)[0];
      const behind = nearby.filter((candidate) => candidate.positionM < vehicle.positionM).sort((a, b) => b.positionM - a.positionM)[0];
      const aheadGap = ahead ? ahead.positionM - vehicle.positionM - ahead.lengthM : Number.POSITIVE_INFINITY;
      const behindGap = behind ? vehicle.positionM - behind.positionM - vehicle.lengthM : Number.POSITIVE_INFINITY;
      if (aheadGap >= this.safeGap(vehicle) && behindGap >= this.safeGap(vehicle)) {
        vehicle.lane = targetLane;
        return;
      }
    }
  }

  private detectCollisions(): void {
    for (let firstIndex = 0; firstIndex < this.vehicles.length; firstIndex += 1) {
      for (let secondIndex = firstIndex + 1; secondIndex < this.vehicles.length; secondIndex += 1) {
        const first = this.vehicles[firstIndex];
        const second = this.vehicles[secondIndex];
        if (first.roadId === second.roadId && first.lane === second.lane && Math.abs(first.positionM - second.positionM) < Math.max(first.lengthM, second.lengthM)) this.collisions += 1;
      }
    }
  }
}
