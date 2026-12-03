import { describe, expect, it } from "vitest";
import { TrafficSimulator } from "../src/sim/simulator";
import { validateConfig } from "../src/sim/validation";
import { MPH_TO_MPS } from "../src/sim/types";

const config = {
  seed: 42,
  roads: [{ id: "road", lengthM: 200, lanes: 1, speedLimitMps: 35 * MPH_TO_MPS }],
  demand: [{ laneId: "lane-0", roadId: "road", spawnRateVph: 900, movementWeights: { through: 1 }, vehicleMix: { car: 1, bus: 0, truck: 0 } }],
  signals: [],
};

describe("traffic simulator", () => {
  it("rejects invalid road and demand configuration", () => {
    const result = validateConfig({ ...config, roads: [{ ...config.roads[0], lanes: 5 }], demand: [{ ...config.demand[0], vehicleMix: { car: 0.5, bus: 0, truck: 0 } }] });
    expect(result.valid).toBe(false);
    expect(result.errors.length).toBeGreaterThan(0);
  });

  it("replays the same seeded run exactly", () => {
    const first = new TrafficSimulator(config);
    const second = new TrafficSimulator(config);
    for (let tick = 0; tick < 200; tick += 1) {
      expect(first.step()).toEqual(second.step());
    }
  });

  it("reset restores the initial state", () => {
    const simulator = new TrafficSimulator({ ...config, demand: [{ ...config.demand[0], spawnRateVph: 0 }] });
    simulator.step();
    simulator.reset();
    expect(simulator.snapshot()).toEqual({ timeS: 0, vehicles: [], completedTrips: 0, collisions: 0, redLightViolations: 0 });
  });
});
