import { describe, expect, it } from "vitest";
import { TrafficSimulator } from "../src/sim/simulator";
import { validateConfig } from "../src/sim/validation";
import { MPH_TO_MPS } from "../src/sim/types";
import { cloneScenario } from "../src/scenarios/presets";

const config = {
  seed: 42,
  roads: [{ id: "road", start: { xM: 0, yM: 0 }, end: { xM: 200, yM: 0 }, lengthM: 200, lanes: 1, speedLimitMps: 35 * MPH_TO_MPS }],
  demand: [{ laneId: "lane-0", roadId: "road", spawnRateVph: 900, movementWeights: { through: 1 }, vehicleMix: { car: 1, bus: 0, truck: 0 } }],
  signals: [],
};

describe("traffic simulator", () => {
  it("rejects invalid road and demand configuration", () => {
    const result = validateConfig({ ...config, roads: [{ ...config.roads[0], lanes: 5 }], demand: [{ ...config.demand[0], vehicleMix: { car: 0.5, bus: 0, truck: 0 } }] });
    expect(result.valid).toBe(false);
    expect(result.errors.length).toBeGreaterThan(0);
  });

  it("rejects invalid geometry, identifiers, and non-finite values", () => {
    const result = validateConfig({
      ...config,
      roads: [{ ...config.roads[0], id: "", end: { xM: 100, yM: 0 }, lengthM: Number.NaN }],
      demand: [{ ...config.demand[0], spawnRateVph: Number.POSITIVE_INFINITY }],
    });
    expect(result.valid).toBe(false);
    expect(result.errors).toEqual(expect.arrayContaining([
      "Road IDs must not be empty.",
      "Road  length must be between 50 and 2000 meters.",
      "Demand lane lane-0 must be between 0 and 1800 vehicles/hour/lane.",
    ]));
  });

  it("models connected intersections and rejects broken references", () => {
    const result = validateConfig({
      ...config,
      intersections: [{ id: "junction", position: { xM: 100, yM: 0 }, control: "stop" as const }],
      roads: [{ ...config.roads[0], startIntersectionId: "missing" }],
    });
    expect(result.valid).toBe(false);
    expect(result.errors).toContain("Road road references unknown intersection missing.");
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
    expect(simulator.snapshot()).toEqual({ timeS: 0, vehicles: [], completedTrips: 0, totalDelayS: 0, collisions: 0, redLightViolations: 0 });
  });

  it("advances connected routes without changing the fixed timestep", () => {
    const routeConfig = {
      seed: 7,
      roads: [
        { id: "approach", start: { xM: 0, yM: 0 }, end: { xM: 100, yM: 0 }, lengthM: 100, lanes: 1, speedLimitMps: 15 },
        { id: "exit", start: { xM: 100, yM: 0 }, end: { xM: 200, yM: 0 }, lengthM: 100, lanes: 1, speedLimitMps: 15 },
      ],
      intersections: [{ id: "junction", position: { xM: 100, yM: 0 }, control: "stop" as const }],
      connections: [{ fromRoadId: "approach", toRoadId: "exit", intersectionId: "junction", movement: "through" as const }],
      demand: [{ laneId: "lane-0", roadId: "approach", spawnRateVph: 1800, movementWeights: { through: 1 }, vehicleMix: { car: 1, bus: 0, truck: 0 } }],
      signals: [],
    };
    const simulator = new TrafficSimulator(routeConfig);
    for (let tick = 0; tick < 600; tick += 1) simulator.step();
    const snapshot = simulator.snapshot();
    expect(snapshot.timeS).toBeCloseTo(60, 10);
    expect(snapshot.completedTrips).toBeGreaterThan(0);
    expect(snapshot.collisions).toBe(0);
  });

  it("holds vehicles at a red signal until a permitted phase", () => {
    const signalConfig = {
      ...config,
      roads: [{ ...config.roads[0], endIntersectionId: "signal-junction" }],
      intersections: [{ id: "signal-junction", position: { xM: 200, yM: 0 }, control: "signal" as const, signalId: "signal" }],
      signals: [{ id: "signal", phases: [
        { name: "clearance", color: "all-red" as const, durationS: 5, permittedMovements: [] },
        { name: "through", color: "green" as const, durationS: 5, permittedMovements: ["through" as const] },
      ] }],
      demand: [{ ...config.demand[0], spawnRateVph: 1800 }],
    };
    const simulator = new TrafficSimulator(signalConfig);
    for (let tick = 0; tick < 40; tick += 1) simulator.step();
    const snapshot = simulator.snapshot();
    expect(snapshot.redLightViolations).toBe(0);
    expect(snapshot.collisions).toBe(0);
  });

  it("supports the roundabout preset with safe connected movement", () => {
    const roundabout = cloneScenario("roundabout");
    expect(validateConfig(roundabout).valid).toBe(true);
    const simulator = new TrafficSimulator(roundabout);
    for (let tick = 0; tick < 600; tick += 1) simulator.step();
    const snapshot = simulator.snapshot();
    expect(snapshot.completedTrips).toBeGreaterThan(0);
    expect(snapshot.collisions).toBe(0);
  });

  it("reset rewinds the deterministic random stream", () => {
    const simulator = new TrafficSimulator({ ...config, demand: [{ ...config.demand[0], spawnRateVph: 1800 }] });
    for (let tick = 0; tick < 100; tick += 1) simulator.step();
    simulator.reset();
    const replay = simulator.snapshot();
    const fresh = new TrafficSimulator({ ...config, demand: [{ ...config.demand[0], spawnRateVph: 1800 }] });
    expect(replay).toEqual(fresh.snapshot());
    for (let tick = 0; tick < 100; tick += 1) expect(simulator.step()).toEqual(fresh.step());
  });
});
