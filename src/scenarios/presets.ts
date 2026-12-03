import { MPH_TO_MPS, type SimulationConfig } from "../sim/types";

export type PresetName = "signalized" | "arterial" | "merge" | "roundabout";

export interface ScenarioPreset {
  name: PresetName;
  label: string;
  description: string;
  config: SimulationConfig;
}

export const scenarioPresets: Record<PresetName, ScenarioPreset> = {
  signalized: {
    name: "signalized",
    label: "Single signalized intersection",
    description: "Explore phase timing and stop-line queues.",
    config: {
      seed: 270,
      roads: [
        { id: "approach", start: { xM: 0, yM: 0 }, end: { xM: 420, yM: 0 }, lengthM: 420, lanes: 2, speedLimitMps: 35 * MPH_TO_MPS, endIntersectionId: "junction" },
        { id: "exit", start: { xM: 420, yM: 0 }, end: { xM: 820, yM: 0 }, lengthM: 400, lanes: 2, speedLimitMps: 35 * MPH_TO_MPS },
      ],
      intersections: [{ id: "junction", position: { xM: 420, yM: 0 }, control: "signal", signalId: "main-signal" }],
      connections: [{ fromRoadId: "approach", toRoadId: "exit", intersectionId: "junction", movement: "through" }],
      demand: [{ laneId: "lane-0", roadId: "approach", laneIndex: 0, spawnRateVph: 1500, movementWeights: { through: 1 }, vehicleMix: { car: 0.85, bus: 0.05, truck: 0.1 } }],
      signals: [{ id: "main-signal", phases: [
        { name: "green", color: "green", durationS: 12, permittedMovements: ["through"] },
        { name: "yellow", color: "yellow", durationS: 3, permittedMovements: ["through"] },
        { name: "all-red", color: "all-red", durationS: 2, permittedMovements: [] },
      ] }],
    },
  },
  arterial: {
    name: "arterial",
    label: "Arterial corridor",
    description: "Compare connected road segments and route throughput.",
    config: {
      seed: 271,
      roads: [
        { id: "west", start: { xM: 0, yM: 0 }, end: { xM: 350, yM: 0 }, lengthM: 350, lanes: 2, speedLimitMps: 40 * MPH_TO_MPS },
        { id: "east", start: { xM: 350, yM: 0 }, end: { xM: 700, yM: 0 }, lengthM: 350, lanes: 2, speedLimitMps: 40 * MPH_TO_MPS },
      ],
      intersections: [{ id: "junction", position: { xM: 350, yM: 0 }, control: "stop" }],
      connections: [{ fromRoadId: "west", toRoadId: "east", intersectionId: "junction", movement: "through" }],
      demand: [{ laneId: "lane-0", roadId: "west", laneIndex: 0, spawnRateVph: 900, movementWeights: { through: 1 }, vehicleMix: { car: 0.8, bus: 0.1, truck: 0.1 } }],
      signals: [],
    },
  },
  merge: {
    name: "merge",
    label: "Merge bottleneck",
    description: "Observe queue growth across a high-demand multi-lane link.",
    config: {
      seed: 272,
      roads: [{ id: "merge", start: { xM: 0, yM: 0 }, end: { xM: 700, yM: 0 }, lengthM: 700, lanes: 3, speedLimitMps: 45 * MPH_TO_MPS }],
      demand: [
        { laneId: "lane-0", roadId: "merge", laneIndex: 0, spawnRateVph: 850, movementWeights: { through: 1 }, vehicleMix: { car: 1, bus: 0, truck: 0 } },
        { laneId: "lane-1", roadId: "merge", laneIndex: 1, spawnRateVph: 500, movementWeights: { through: 1 }, vehicleMix: { car: 0.8, bus: 0.1, truck: 0.1 } },
      ],
      signals: [],
    },
  },
  roundabout: {
    name: "roundabout",
    label: "Roundabout",
    description: "Watch vehicles yield, enter the circle, and exit without a traffic signal.",
    config: {
      seed: 273,
      roads: [
        { id: "south-entry", start: { xM: 400, yM: 700 }, end: { xM: 400, yM: 500 }, lengthM: 200, lanes: 1, speedLimitMps: 25 * MPH_TO_MPS, endIntersectionId: "roundabout" },
        { id: "south-exit", start: { xM: 400, yM: 500 }, end: { xM: 400, yM: 700 }, lengthM: 200, lanes: 1, speedLimitMps: 25 * MPH_TO_MPS },
        { id: "east-exit", start: { xM: 500, yM: 400 }, end: { xM: 700, yM: 400 }, lengthM: 200, lanes: 1, speedLimitMps: 25 * MPH_TO_MPS },
        { id: "east-entry", start: { xM: 700, yM: 400 }, end: { xM: 500, yM: 400 }, lengthM: 200, lanes: 1, speedLimitMps: 25 * MPH_TO_MPS, endIntersectionId: "roundabout" },
        { id: "north-exit", start: { xM: 400, yM: 300 }, end: { xM: 400, yM: 100 }, lengthM: 200, lanes: 1, speedLimitMps: 25 * MPH_TO_MPS },
        { id: "north-entry", start: { xM: 400, yM: 100 }, end: { xM: 400, yM: 300 }, lengthM: 200, lanes: 1, speedLimitMps: 25 * MPH_TO_MPS, endIntersectionId: "roundabout" },
        { id: "west-exit", start: { xM: 300, yM: 400 }, end: { xM: 100, yM: 400 }, lengthM: 200, lanes: 1, speedLimitMps: 25 * MPH_TO_MPS },
        { id: "west-entry", start: { xM: 100, yM: 400 }, end: { xM: 300, yM: 400 }, lengthM: 200, lanes: 1, speedLimitMps: 25 * MPH_TO_MPS, endIntersectionId: "roundabout" },
      ],
      intersections: [{ id: "roundabout", position: { xM: 400, yM: 400 }, control: "roundabout" }],
      connections: [
        { fromRoadId: "south-entry", toRoadId: "east-exit", intersectionId: "roundabout", movement: "right" },
        { fromRoadId: "east-entry", toRoadId: "north-exit", intersectionId: "roundabout", movement: "right" },
        { fromRoadId: "north-entry", toRoadId: "west-exit", intersectionId: "roundabout", movement: "right" },
        { fromRoadId: "west-entry", toRoadId: "south-exit", intersectionId: "roundabout", movement: "right" },
      ],
      demand: [
        { laneId: "south-entry-lane", roadId: "south-entry", laneIndex: 0, spawnRateVph: 900, movementWeights: { right: 1 }, vehicleMix: { car: 0.9, bus: 0.05, truck: 0.05 } },
        { laneId: "east-entry-lane", roadId: "east-entry", laneIndex: 0, spawnRateVph: 700, movementWeights: { right: 1 }, vehicleMix: { car: 0.9, bus: 0.05, truck: 0.05 } },
      ],
      signals: [],
    },
  },
};

export function cloneScenario(name: PresetName): SimulationConfig {
  return structuredClone(scenarioPresets[name].config);
}
