import { describe, expect, it } from "vitest";
import { calculateMetrics, bottleneckSegment } from "../src/sim/metrics";
import { cloneScenario, scenarioPresets } from "../src/scenarios/presets";
import { TrafficSimulator } from "../src/sim/simulator";

describe("stage 4 metrics and scenarios", () => {
  it("calculates throughput, queue length, and per-lane density", () => {
    const config = cloneScenario("merge");
    const simulator = new TrafficSimulator(config);
    for (let tick = 0; tick < 100; tick += 1) simulator.step();
    const metrics = calculateMetrics(config, simulator.snapshot());
    expect(metrics.throughputVph).toBeGreaterThanOrEqual(0);
    expect(metrics.segments).toHaveLength(config.roads.length);
    expect(metrics.queueLengthVehicles).toBeGreaterThanOrEqual(0);
    expect(metrics.segments[0].densityVehiclesPerKmPerLane).toBeGreaterThanOrEqual(0);
  });

  it("identifies the segment with the largest queue", () => {
    const config = cloneScenario("arterial");
    const simulator = new TrafficSimulator(config);
    for (let tick = 0; tick < 50; tick += 1) simulator.step();
    const metrics = calculateMetrics(config, simulator.snapshot());
    expect(bottleneckSegment(metrics)?.roadId).toBeDefined();
  });

  it("keeps scenario definitions independent when cloned", () => {
    const clone = cloneScenario("signalized");
    clone.roads[0].lanes = 1;
    expect(scenarioPresets.signalized.config.roads[0].lanes).toBe(2);
  });
});
