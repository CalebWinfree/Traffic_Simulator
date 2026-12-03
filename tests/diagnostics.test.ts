import { describe, expect, it } from "vitest";
import { runDiagnostics } from "../src/sim/diagnostics";
import { cloneScenario } from "../src/scenarios/presets";
import { MPH_TO_MPS } from "../src/sim/types";

describe("stage 5 diagnostics", () => {
  it("reports deterministic and safety checks for a valid scenario", () => {
    const report = runDiagnostics(cloneScenario("signalized"), 50);
    expect(report.passed).toBe(true);
    expect(report.checks.map((check) => check.name)).toEqual([
      "Configuration validation",
      "Seeded determinism",
      "Safety invariants",
      "Metric bounds",
    ]);
  });

  it("reports the first invalid configuration invariant", () => {
    const config = cloneScenario("merge");
    config.roads[0].speedLimitMps = 5 * MPH_TO_MPS;
    const report = runDiagnostics(config);
    expect(report.passed).toBe(false);
    expect(report.checks[0].firstFailedInvariant).toContain("speed");
  });
});
