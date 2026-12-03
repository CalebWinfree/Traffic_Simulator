# Traffic Simulator — Specification (`spec.md`)

## 1. Purpose (Spec: 10 pts)
Build an interactive 2D traffic simulator that models vehicle flow, intersection control, and congestion bottlenecks 

The simulator will allow users to configure road layouts, traffic demand, and traffic signal timing, then observe how these settings affect traffic efficiency. 

The app will use deterministic simulation reules, measurable traffic metrics, and automated validation tests to ensure consistent and reproducible results.

Primary Objectives:
- Simulate realistic vehicle movement and congestion.
- Allow users to modify traffic conditions before and during simulations.
- Visualize traffic behavior through an interactive 2D display.
- Measure traffic performance using clearly defined metrics.
- Support reproducible experiemnts through fixed simulation timesteps and random seeds. 

The MVP will prioritize accurate, understandable traffic behvaior over comoplex physical realism.

## 2. Users
- Traffic / Urban Planner: Tests how lane counts, merge zones, and signal timings affect delay and throughput.
- Student / Learner: Experiments with traffic flow concepts (e.g., phantom jams, green waves, queue spillback) through visual feedback.
- Developer / Contributor: Extends simulation rules, road network editing, or metrics views in a modular codebase.

## 3. Inputs
- Road Network Configuration: Users can configure road segments and their connections, lane counts (1-8 lanes per direction), speed limits (10-100mph (include the option to switch between mph and km/h)), segment lengths (50-2000 meters (include the option to switch between meters/kilometers and feet/miles)), intersections (stop signs, yield, or traffic signals), permitted turning movements, and lane merge locations.
    - Each road segment must have a unique ID, valid geometry, positive length, and at least one lane
    - Make the system rejet invalid configurations, including disconnected required routes, negative lengths, unsupported lane counts, and invalid signal durations.
    - Roads use straight segments connected at defined endpoints. Intersections connect incoming and outgoing lanes through permitted left, right, or straight movements.
    - Routes must follow connected roads. Unavailable turns are excluded, and remaining turn probabilities are normalized to total 1.0. Configurations with no valid route are rejected.
- Traffic Demand: 
Users can configure vehicle spawn rates per entry lane (0–1800 vehicles/hour/lane), route/turn probabilities (right, left, and straight movements), vehicle types (cars (default length: 4.5m), buses (default length: 12m), trucks (default length: 10m)), vehucle mix percentages (totaling 100%), and random seed for respoducible simulations.
    - Turn probabilities are normalized to total 1.0 after unavailable turns are excluded. Configurations with no valid outgoing movement are rejected.
    - Spawn Behavior:
        - Vehicle arrivals use seeded random sampling. Each entry lane independently generates arrivals using a Poisson distribution with mean spawnRate × dt / 3600, where spawnRate is measured in vehicles/hour/lane. Total entry demand is the sum of its lane rates.
        - Vehicles spawn only when sufficient safe space exists in the entry lane.
        - If an entry lane is blocked, the arrival joins a FIFO waiting queue.
        - Queued arrivals enter when space becomes available.
        - Invalid routes are rejected during configuration validation.
        - Vehicles do not automatically reroute during the MVP.

        All random decisions use a seeded pseudo-random number generator.
- Signal & Control Parameters: 
Users can configure phase durations (green: 5–120 seconds, yellow: 2–6 seconds, all-red clearance: 0–7 seconds), phase order, signal offsets, and stop-sign or yield-controlled intersections. The standalone traffic-light preset uses a 12-second green phase, a 3-second yellow phase, and a 7-second red phase. Cycle length is calculated automatically from the phase durations.

Signal cycle length is calculated as the sum of all phase durations, including yellow and all-red intervals.

Signals use determinisitc timers based on simulated time.

Signal timing is configured per intersection phase. Each phase defines permitted movements, and conflicting movements cannot receive green simultaneously. Cycle length is automatically calculated from all phase durations. Invalid phase combinations are rejected.

- Simulation Controls: 
The app will provide play, pause, step forward by one simulation tick, simulation speed multiplier (`1x`, `2x`, `5x`), reset, random seed input, and preset selection.
    - Simulation Timing:
        - Fixed timestep: dt = 0.1 seconds.
        - At 1x, one wall-clock second advances approximately one simulated second.
        - At 2x, one wall-clock second advances approximately two simulated seconds.
        - At 5x, one wall-clock second advances approximately five simulated seconds.
        - Each tick uses the same dt regardless of playback speed.
        - Playback speed changes the number of simulation ticks executed per wall-clock second, not the physics calculations.
        - Pausing stops simulation time.
        - Step advances exactly one tick (0.1 simulated seconds)

Rendering may occur independently of simulation ticks, with a target of 60 FPS.

- Unit Conventions:
    - Distance, Internal Unit: Meters (m), Display Unit: Have the option to togle between meters/kilometes, and feet/miles
    - Speed, Internal Unit: Meters/second (m/s), Display Unit: Have the option to togle between km/h and mph
    - Time, Internal Unit: Seconds (s), Display Unit: s/min
    - Acceleration, Internal Unit: m/s^2, Display Unit: m/s^2
    - Traffic Flow, Internal Unit: Vehicles/second, Display Unit: Vehicles/hour
    - Density, Internal Unit: Vehicles/meter, Display Unit: Have the option to togle between vehicles/km/lane and vehicles/mi/lane
    -Delay, Internal Unit: Seconds (s), Display Unit: s/vehicle

    All physics calculations use SI units interally but users have the option to display all units in SI or imperial units. 

    Changing between metric and imperial units only affects displayed values. All simulation calculations continue using SI units to maintain consistency.

    All displayed values, charts, and exports include units. Travel time displays in seconds or minutes, delay in seconds/vehicle, and flow in vehicles/hour. Switching units converts displayed distances, speeds, and densities without changing simulation calculations.


## 4. Calculations
- Car-Following & Acceleration: Every 0.1-second tick, vehicles adjust speed based on the speed limit and distance to the vehicle ahead. Safe following distance is 2 + 1.5 × speed meters (speed in m/s). Maximum braking is 4 m/s^2. Vehicles must also account for stopping distance (speed^2 / 8) when approaching stationary obstacles and begin braking early enough to prevent collisions.
- Lane Changing & Merging: Occasionally attempt a lane change using the seeded random stream, and only change lanes when a safe gap exists ahead and behind in the target lane.
- Driver behavior: Each vehicle receives a seeded cautious, balanced, or aggressive personality that changes its cruising speed, following gap, lane-change tendency, and likelihood of making a brief stop.
- Flow interruptions: A seeded fraction of cars may make one visible full stop after entering the road, then resume normal driving to create occasional realistic flow disruptions. Vehicles approaching a stopped leader actively seek a safe adjacent lane before braking.
- Intersection & Signal State Machine: Cycle signal phases on a deterministic timer and enforce right-of-way / stop-line rules so vehicles do not enter blocked conflict zones.
- Blocked Intersections: Vehicles reserve intersection space before entering. Conflicting movements are prioritized by right-of-way, then arrival time, then vehicle ID. Vehicles wait if the intersection or outgoing road is blocked. Reservations are released after crossing.
- Traffic Metrics:
    - Throughput: Vehicles completing routes per simulated hour (vehicles/hour).
    - Average Speed & Delay: Mean vehicle speed (km/h or mph). Delay is actual travel time from entry to exit minus expected travel time along the assigned route at posted speed limits (seconds/vehicle).
    - Queue Length / Density: Queued vehicles travel below 1 m/s due to congestion or signals. Queue length is reported in vehicles per lane. Density is vehicles per kilometer per lane, or vehicles per mile per lane.

## 5. Outputs
- Live Canvas View: Animated 2D roads, lanes, signal states, and moving vehicles color-coded by speed or state.
- Summary HUD / Metrics Panel: Real-time readouts for throughput, average speed, total delay, active vehicles, and simulated elapsed time.
- Trend / Bottleneck View: Time-series or per-segment breakdown highlighting congested links and queue buildup.
- Run Export (Optional / Post-MVP): Snapshot or CSV/JSON summary of a completed simulation run.

## 6. Screens
- Main Simulation View: Primary split/overlay layout with the interactive road canvas, play/speed controls, live KPI cards, and an inspector/editor drawer for roads, demand, and signals.
- Scenario / Preset Selector: Quick-load presets (e.g., single signalized intersection, arterial corridor, merge bottleneck) and reset/seed options.
- Validation & Diagnostics Panel (or Dev View): Displays scenario pass/fail checks, invariant status, and step/tick inspection during testing.

Platform: Standalone HTML, CSS, and JavaScript application using HTML Canvas, designed for screens at least 1024 pixels wide. The simulator must open directly from index.html without a TypeScript, React, or bundler runtime.

Users can select roads or intersections to adjust lane counts, speed limits, traffic demand, and signal timing. Road layout and lane-count changes require pausing and resetting the simulation. Traffic demand edits apply on the next simulation tick, while signal timing edits take effect at the next phase transition. These behaviors will be checked during UI testing.

## 7. Out of Scope
- 3D graphics, photorealistic rendering, or custom vehicle physics (suspension, tire slip, weather/lighting).
- Multi-modal transit schedules, pedestrians/cyclists/emergency sirens, or real-time live map/GPS feeds.
- Multi-user cloud accounts, collaborative editing, or backend databases.

## 8. Validation Plan (10 pts)

### Test method

Every automated simulation test uses a named fixture containing the road layout, lane count, speed limit, demand, signal plan, vehicle mix, random seed, timestep, and duration. Tests record the final snapshot and the time-series values needed for the assertion. Unless a test explicitly allows a tolerance, all deterministic values must match exactly. Any failure must include the fixture name, seed, simulated time, vehicle IDs, and the first failed invariant.

The default automated timestep is 0.1 simulated seconds. Long-running scenarios use 600 simulated seconds, and the zero-demand scenario uses 300 simulated seconds. Tests report physical quantities with their units: distance in meters or feet, speed in meters/second or miles/hour, time in seconds, demand in vehicles/hour/lane, flow in vehicles/hour, density in vehicles/mile/lane, and delay in seconds/vehicle.

### Normal behavior tests

| Test | What is tested | Expected result | Evidence of success |
| --- | --- | --- | --- |
| Zero demand | Run an unobstructed road with zero vehicles/hour/lane for 300 simulated seconds. | Vehicle count remains zero, no queues form, and no safety invariant fails. | Automated assertion over every recorded timestep. |
| Free flow | Run an unobstructed road with a valid demand and no control device. | Every vehicle reaches at least 95% of the posted speed limit within 30 simulated seconds unless it is blocked by another vehicle. | Speed trace and vehicle travel-time report. |
| Arrival generation | Run a fixed seed long enough to observe arrivals on several independent entry lanes. | The same seed produces the same arrivals and vehicle attributes. Across repeated seeds, the measured mean approaches the configured Poisson mean within a documented statistical tolerance. | Seeded event log and aggregate arrival report. |
| Routing | Configure permitted left, right, and through movements with unavailable turns removed. | Invalid movements never occur, remaining probabilities normalize to 1.0, and every vehicle follows a connected route. | Route audit for every spawned and completed vehicle. |
| Signal timing | Run a signal with green, yellow, and all-red phases, including an offset. | Cycle length equals the sum of phase durations; phase changes occur at the configured simulated times; only permitted movements enter on green. | Signal state trace and stop-line event log. |
| Right-of-way | Run stop-sign, yield, and signal-controlled intersections with conflicting arrivals. | Vehicles obey right-of-way, enter only when the conflict zone is available, and do not starve indefinitely when demand is present. | Entry reservation trace, waiting-time limits, and conflict checks. |
| Congestion response | Compare a demand below capacity with demand above capacity on the same road. | Higher demand produces non-decreasing queue length and delay, while completed flow does not exceed the road capacity. | Paired queue, delay, density, and throughput reports. |
| Blocked exit | Hold an outgoing lane full while vehicles approach an intersection, then clear it. | Vehicles stop before the intersection, no conflicting entry occurs, and queued vehicles resume after the exit becomes available. | Stop-line positions, reservation states, and recovery trace. |
| Car following | Place vehicles at different gaps and speeds on one lane. | Vehicles maintain the specified safe following distance, never overlap, and decelerate within the maximum braking limit. | Per-timestep gap, acceleration, and collision assertions. |
| Stopping distance | Start a vehicle at 75 miles/hour approaching a stationary obstacle. | The vehicle stops before the obstacle with zero overlap and no braking-rate violation. | Minimum obstacle gap and acceleration trace. |

### Determinism, controls, and presentation tests

- Run the same 600-second fixture twice with the same seed. The complete snapshots, event order, vehicle IDs, and metric time series must match exactly.
- Run the same fixture with a different seed. At least one stochastic event must differ while all safety invariants still pass.
- Run, pause, and resume. Simulated time must stop while paused and continue from the same state after resuming.
- Step once while paused. Simulated time must advance exactly 0.1 seconds and exactly one physics update must occur.
- Run at 1x, 2x, and 5x playback speed. The final state after the same simulated duration must match; only wall-clock completion time may differ.
- Reset after a partial run. The state, clock, vehicle IDs, queues, metrics, and random stream must equal a fresh simulator created from the same configuration and seed.
- Change traffic demand while running. The change must apply on the next simulation tick. Change signal timing while a phase is active. The new timing must apply at the next phase transition.
- Switch between SI and US customary display units. Displayed values must convert correctly, while internal snapshots and vehicle trajectories remain unchanged.
- Exercise the browser controls at a viewport at least 1024 pixels wide and at a narrow mobile-sized viewport. Controls must remain usable, the canvas must render, and the browser must not report uncaught errors.

### Invalid-input and adversarial tests

The test suite must try to break the simulator, not only demonstrate successful scenarios:

- Submit duplicate road IDs, missing road IDs, disconnected required routes, zero or negative lengths, fractional lane counts, lane counts outside 1–8 lanes, and speed limits outside 10–100 miles/hour. Each input must be rejected with a useful error and must not mutate the current valid simulation.
- Submit negative demand, demand above 1800 vehicles/hour/lane, vehicle mixes that do not total 100%, negative movement weights, all-zero movement weights, unknown road references, and routes with no valid outgoing movement. Each must be rejected without spawning a partial vehicle.
- Submit green phases outside 5–120 seconds, yellow phases outside 2–6 seconds, all-red phases outside 0–7 seconds, empty phase lists, duplicate movements, conflicting green movements, invalid offsets, and non-finite values. Each must be rejected without crashing or entering an invalid signal state.
- Use seeds at the smallest and largest supported integer values, seed zero, repeated seeds, and malformed seed input. Valid seeds must replay correctly and malformed input must be rejected.
- Use maximum demand on every entry lane, maximum vehicle lengths, a full queue, a blocked intersection, simultaneous conflicting arrivals, and a road shorter than one vehicle length. The simulator must remain responsive, preserve FIFO order, avoid overlaps, and either reject impossible configurations or report a bounded queue condition.
- Interrupt play/pause rapidly, click step during rendering, change speed repeatedly, reset during congestion, and edit configuration at a phase boundary. The UI must not create duplicate timers, skip a reset, advance while paused, or throw an uncaught exception.
- Fuzz valid and invalid JSON configurations, including missing fields, extra fields, `NaN`, infinities, extremely large values, and unexpected strings. The validator must fail safely and the application must remain usable.

### Success criteria

The release passes only if all normal-behavior and adversarial tests pass, there are zero collisions and red-light violations in the scripted safety scenarios, seeded runs are reproducible, reset restores the initial state, invalid inputs are rejected without crashes, and the UI controls remain responsive. A test report must identify any skipped case and explain why it could not run.

## 9. Platform, Structure, and Team Workflow (4 pts)
Platform: Plain HTML/CSS/JavaScript application developed in VS Code using HTML Canvas. The primary deliverable is index.html and its embedded JavaScript/CSS; no TypeScript compilation is required to run the simulator.

Suggested Folder Layout:

traffic-simulator/
├── spec.md
├── design-review-log.md
├── src/
│   ├── sim/
│   │   ├── vehicle.ts
│   │   ├── road.ts
│   │   ├── signals.ts
│   │   ├── routing.ts
│   │   └── metrics.ts
│   ├── ui/
│   │   ├── canvas/
│   │   ├── controls/
│   │   └── metrics/
│   └── scenarios/
└── tests/
- Team Workflow:
    - Update spec.md when simulation rules or project scope change.
    -Use small commits for individual features and fixes.
    - Run automated tests before merging changes.
    - Keep simulation calculations separate from UI rendering.
    - Record AI design reviews, feedback, and resulting changes in design-review-log.md
