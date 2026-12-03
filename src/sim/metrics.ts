import type { RoadSegment, SimulationConfig, SimulationSnapshot } from "./types";

export interface SegmentMetrics {
  roadId: string;
  activeVehicles: number;
  averageSpeedMps: number;
  queueLengthVehicles: number;
  densityVehiclesPerKmPerLane: number;
}

export interface SimulationMetrics {
  throughputVph: number;
  averageSpeedMps: number;
  averageDelaySPerVehicle: number;
  totalDelayS: number;
  activeVehicles: number;
  queueLengthVehicles: number;
  segments: SegmentMetrics[];
}

function average(values: number[]): number {
  return values.length === 0 ? 0 : values.reduce((total, value) => total + value, 0) / values.length;
}

function segmentMetrics(road: RoadSegment, snapshot: SimulationSnapshot): SegmentMetrics {
  const vehicles = snapshot.vehicles.filter((vehicle) => vehicle.roadId === road.id);
  const speeds = vehicles.map((vehicle) => vehicle.speedMps);
  return {
    roadId: road.id,
    activeVehicles: vehicles.length,
    averageSpeedMps: average(speeds),
    queueLengthVehicles: vehicles.filter((vehicle) => vehicle.speedMps < 1).length,
    densityVehiclesPerKmPerLane: road.lengthM <= 0 ? 0 : (vehicles.length / (road.lengthM / 1000)) / road.lanes,
  };
}

export function calculateMetrics(config: SimulationConfig, snapshot: SimulationSnapshot): SimulationMetrics {
  const segments = config.roads.map((road) => segmentMetrics(road, snapshot));
  return {
    throughputVph: snapshot.timeS <= 0 ? 0 : (snapshot.completedTrips / snapshot.timeS) * 3600,
    averageSpeedMps: average(snapshot.vehicles.map((vehicle) => vehicle.speedMps)),
    averageDelaySPerVehicle: snapshot.completedTrips === 0 ? 0 : snapshot.totalDelayS / snapshot.completedTrips,
    totalDelayS: snapshot.totalDelayS,
    activeVehicles: snapshot.vehicles.length,
    queueLengthVehicles: segments.reduce((total, segment) => total + segment.queueLengthVehicles, 0),
    segments,
  };
}

export function bottleneckSegment(metrics: SimulationMetrics): SegmentMetrics | undefined {
  return [...metrics.segments].sort((first, second) => second.queueLengthVehicles - first.queueLengthVehicles || second.densityVehiclesPerKmPerLane - first.densityVehiclesPerKmPerLane)[0];
}
