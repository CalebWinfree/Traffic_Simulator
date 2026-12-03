import { MPH_TO_MPS, type SimulationConfig } from "../sim/types";

export type PresetName = "signalized" | "arterial" | "merge";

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
      roads: [{ id: "approach", start: { xM: 0, yM: 0 }, end: { xM: 500, yM: 0 }, lengthM: 500, lanes: 2, speedLimitMps: 35 * MPH_TO_MPS, endIntersectionId: "junction" }],
      intersections: [{ id: "junction", position: { xM: 500, yM: 0 }, control: "signal", signalId: "main-signal" }],
      demand: [{ laneId: "lane-0", roadId: "approach", laneIndex: 0, spawnRateVph: 600, movementWeights: { through: 1 }, vehicleMix: { car: 1, bus: 0, truck: 0 } }],
      signals: [{ id: "main-signal", phases: [{ name: "green", color: "green", durationS: 25, permittedMovements: ["through"] }, { name: "yellow", color: "yellow", durationS: 4, permittedMovements: ["through"] }] }],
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
};

export function cloneScenario(name: PresetName): SimulationConfig {
  return structuredClone(scenarioPresets[name].config);
}
