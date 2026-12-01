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
- Road Network Configuration: Users can configure road segments and their connections, lane counts (1-4 lanes per direction), speed limits (10-75mph (include the option to switch between mph and km/h)), segment lengths (50-2000 meters (include the option to switch between meters/kilometers and feet/miles)), intersections (stop signs, yield, or traffic signals), permitted turning movements, and lane merge locations.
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
Users can configure phase durations (green: 5–120 seconds, yellow: 2–6 seconds, all-red clearance: 0–5 seconds), phase order, signal offsets, and stop-sign or yield-controlled intersections. Cycle length is calculated automatically from the phase durations.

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
- Lane Changing & Merging: Evaluate incentive (faster leader or approaching turn) and safety (gap ahead and behind in target lane) before switching lanes.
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

Platform: Desktop web browser, designed for screens at least 1024 pixels wide.

Users can select roads or intersections to adjust lane counts, speed limits, traffic demand, and signal timing. Road layout and lane-count changes require pausing and resetting the simulation. Traffic demand edits apply on the next simulation tick, while signal timing edits take effect at the next phase transition. These behaviors will be checked during UI testing.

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
6. Invalid inputs
7. Blocked intersections and stopping distance

Expected Result for Corresponding Test:
1. Zero-demand runs maintain zero vehicles for 300 simulated seconds. On an unobstructed road, vehicles reach at least 95% of the speed limit within 30 seconds, measured every 0.1 seconds.
2. Over a 600-second intersection test, there must be zero collisions, red-light violations, or conflicting intersection entries.
3. Increasing demand beyond capacity increases queues and delays.
4. Two 600-second runs with identical inputs and seeds must produce exactly matching simulation snapshots. Reset restores the initial state.
5. Play, pause, step, speed, and reset work correctly without freezing.
6. Invalid road settings, signal timings, and routes are rejected without crashing.
7. At the maximum speed limit (75 mph), vehicles must stop safely before a stationary obstacle without collisions. Blocked intersections must prevent conflicting entries and allow traffic to resume when space becomes available.

How We Will Check Corresponding Result:
1. Automated vehicle count and speed tests.
2. Scripted intersection tests checking stop lines and collisions.
3. Compare normal and high-demand simulations over 10 simulated minutes.
4. Compare two seeded runs and test reset behavior.
5. Manual browser tests and automated UI tests.
6. Automated input validation tests.
7. Run automated maximum-speed braking and blocked-intersection scenarios for 600 simulated seconds, checking stopping distance, zero overlaps, and traffic recovery.

Success Criteria: No vehicle collisions or red-light violations in test scenarios, repeatable simulation results, and functioning UI controls

## 9. Platform, Structure, and Team Workflow (4 pts)
Platform: Web application developed in VS Code using TypeScript, React, and HTML Canvas.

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
