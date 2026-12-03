import { calculateMetrics } from "./metrics";
import { TrafficSimulator } from "./simulator";
import { validateConfig } from "./validation";
import type { SimulationConfig, SimulationSnapshot } from "./types";

export interface DiagnosticCheck {
  name: string;
  passed: boolean;
  message: string;
  simulatedTimeS: number;
  seed: number;
  firstFailedInvariant?: string;
}

export interface DiagnosticReport {
  passed: boolean;
  checks: DiagnosticCheck[];
  snapshot?: SimulationSnapshot;
}

function check(name: string, passed: boolean, message: string, snapshot: SimulationSnapshot, seed: number, firstFailedInvariant?: string): DiagnosticCheck {
  return { name, passed, message, simulatedTimeS: snapshot.timeS, seed, ...(firstFailedInvariant ? { firstFailedInvariant } : {}) };
}

function snapshotsMatch(first: SimulationSnapshot, second: SimulationSnapshot): boolean {
  return JSON.stringify(first) === JSON.stringify(second);
}

export function runDiagnostics(config: SimulationConfig, durationTicks = 100): DiagnosticReport {
  const validation = validateConfig(config);
  const emptySnapshot: SimulationSnapshot = { timeS: 0, vehicles: [], completedTrips: 0, totalDelayS: 0, collisions: 0, redLightViolations: 0 };
  if (!validation.valid) {
    const message = validation.errors[0] ?? "Configuration validation failed.";
    return { passed: false, checks: [check("Configuration validation", false, message, emptySnapshot, config.seed, message)] };
  }

  const first = new TrafficSimulator(config);
  const second = new TrafficSimulator(config);
  let snapshot = first.snapshot();
  let deterministic = true;
  for (let tick = 0; tick < durationTicks; tick += 1) {
    const firstSnapshot = first.step();
    const secondSnapshot = second.step();
    snapshot = firstSnapshot;
    if (!snapshotsMatch(firstSnapshot, secondSnapshot)) deterministic = false;
  }
  const metrics = calculateMetrics(config, snapshot);
  const checks = [
    check("Configuration validation", true, "Configuration is valid.", snapshot, config.seed),
    check("Seeded determinism", deterministic, deterministic ? "Repeated seeded runs match exactly." : "Repeated seeded runs diverged.", snapshot, config.seed, deterministic ? undefined : "snapshot mismatch between identical seeds"),
    check("Safety invariants", snapshot.collisions === 0 && snapshot.redLightViolations === 0, snapshot.collisions === 0 && snapshot.redLightViolations === 0 ? "No collisions or red-light violations recorded." : `Safety events: ${snapshot.collisions} collision(s), ${snapshot.redLightViolations} red-light violation(s).`, snapshot, config.seed, snapshot.collisions > 0 ? "collision invariant" : "red-light invariant"),
    check("Metric bounds", metrics.throughputVph >= 0 && metrics.averageDelaySPerVehicle >= 0 && metrics.queueLengthVehicles >= 0, "Throughput, delay, and queue values are non-negative with declared units.", snapshot, config.seed, "metric bounds"),
  ];
  return { passed: checks.every((item) => item.passed), checks, snapshot };
}
