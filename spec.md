# Traffic Simulator — Specification (`spec.md`)

## 1. Purpose (Spec: 10 pts)
Build an interactive 2D traffic simulator that models vehicle flow, intersection control, and congestion bottlenecks so users can test road layouts and signal timing before and during live runs.

## 2. Users
- Traffic / Urban Planner: Tests how lane counts, merge zones, and signal timings affect delay and throughput.
- Student / Learner: Experiments with traffic flow concepts (e.g., phantom jams, green waves, queue spillback) through visual feedback.
- Developer / Contributor: Extends simulation rules, road network editing, or metrics views in a modular codebase.

## 3. Inputs
- Road Network Configuration: Road segments, lane counts, speed limits, and intersections (stop signs, yield, or traffic signals).
- Traffic Demand: Vehicle spawn rates per entry point, route/turn probabilities, and vehicle mix (cars, buses/trucks).
- Signal & Control Parameters: Phase durations (green, yellow, red), cycle length, and offset/coordination settings.
- Simulation Controls: Play, pause, step forward, simulation speed multiplier (`1x`, `2x`, `5x`), reset, and random seed.

## 4. Calculations
- Car-Following & Acceleration: Compute target acceleration each tick from current speed, speed limit, headway distance to the leader vehicle, and safe following gap; clamp speed to `[0, maxSpeed]`.
- Lane Changing & Merging: Evaluate incentive (faster leader or approaching turn) and safety (gap ahead and behind in target lane) before switching lanes.
- Intersection & Signal State Machine: Cycle signal phases on a deterministic timer and enforce right-of-way / stop-line rules so vehicles do not enter blocked conflict zones.
- Traffic Metrics:
    - Throughput: Vehicles completing routes per minute/hour.
    - Average Speed & Delay: Mean vehicle speed and time spent waiting or moving below free-flow speed.
    - Queue Length / Density: Stopped or slow vehicles per lane/segment and occupancy ratio.

## 5. Outputs
- Live Canvas View: Animated 2D roads, lanes, signal states, and moving vehicles color-coded by speed or state.
- Summary HUD / Metrics Panel: Real-time readouts for throughput, average speed, total delay, active vehicles, and simulated elapsed time.
- Trend / Bottleneck View: Time-series or per-segment breakdown highlighting congested links and queue buildup.
- Run Export (Optional / Post-MVP): Snapshot or CSV/JSON summary of a completed simulation run.

## 6. Screens
- Main Simulation View: Primary split/overlay layout with the interactive road canvas, play/speed controls, live KPI cards, and an inspector/editor drawer for roads, demand, and signals.
- Scenario / Preset Selector: Quick-load presets (e.g., single signalized intersection, arterial corridor, merge bottleneck) and reset/seed options.
- Validation & Diagnostics Panel (or Dev View): Displays scenario pass/fail checks, invariant status, and step/tick inspection during testing.

## 7. Out of Scope
- 3D graphics, photorealistic rendering, or custom vehicle physics (suspension, tire slip, weather/lighting).
- Multi-modal transit schedules, pedestrians/cyclists/emergency sirens, or real-time live map/GPS feeds.
- Multi-user cloud accounts, collaborative editing, or backend databases.

## 8. Validation Plan (10 pts)
What will be Tested?:
1. Zero-demand and free-flow baseline
2. Red-light and right-of-way compliance
3. Congestion and queue response
4. Determinism and reset behavior
5. UI controls and responsiveness

Expected Result for Corresponding Test:
1. With zero spawns, vehicle count stays `0`; on an empty road at speed limit, vehicles cruise near max speed with no phantom braking.
2. Vehicles decelerate smoothly to a stop before the stop line on red/conflict and proceed only when permitted.
3. Raising spawn rate above capacity or shortening green time increases queue length and delay while lowering throughput.
4. Running with the same seed and inputs produces identical metrics; Reset restores initial state cleanly.
5. Play, pause, step, speed changes, and parameter edits update the simulation smoothly without freezing the UI.

How We Will Check Corresponding Result:
1. Run automated unit/simulation tests checking vehicle counts, steady-state speeds, and zero collisions.
2. Run scripted intersection scenarios and assert zero stop-line violations or overlapping vehicle bounds.
3. Compare baseline vs. high-demand/short-green runs via test assertions and UI metric readouts.
4. Run two identical seeded headless/tick tests and compare output snapshots; test Reset in UI.
5. Manual walkthrough in VS Code / browser dev tools plus component/interaction tests.

---

## 9. Platform, Structure, and Team Workflow (4 pts)
- Platform: Cross-platform web/desktop app developed in VS Code with a clean separation between simulation logic (`src/sim/`), UI/rendering (`src/ui/`), and tests (`tests/`).
- Suggested Folder Layout:
    - `spec.md` — Living product and technical specification.
    - `src/sim/` — Tick loop, vehicle/road/signal models, and metric calculations.
    - `src/ui/` — Canvas renderer, controls, and metrics/diagnostics views.
    - `tests/` — Automated tests for calculations, edge cases, and validation scenarios.
- Team Workflow:
    - Keep `spec.md` updated whenever scope, inputs, or formulas change.
    - Use small branches/commits per feature or fix and run tests before merging.
    - Log AI agent design-review prompts and resulting spec/code changes in a `design-review-log.md` (or dedicated section) so prompt logs clearly show agent critique and how the team acted on it.
