# Traffic Simulator

Interactive TypeScript, React, and Canvas traffic simulator for the CCE 270 project.

## Development

Install the project dependencies with `npm install`, then use:

- `npm run dev` — start the local development server.
- `npm run build` — run the TypeScript build and production bundle.
- `npm test` — run the deterministic simulation and diagnostics suites.

## Release validation

Before release, confirm the following from a clean checkout:

1. `npm run build` completes without TypeScript or bundler errors.
2. `npm test` passes the normal-behavior, determinism, invalid-input, metrics, and diagnostics cases.
3. The browser diagnostics panel reports passing configuration, seeded determinism, safety invariants, and metric-bound checks.
4. The Canvas controls remain usable at a desktop viewport of at least 1024 pixels wide and at a narrow mobile-sized viewport.
5. Displayed physical quantities retain their units when switching between SI and US customary display modes.

The diagnostics report includes the scenario seed, simulated time, and first failed invariant when a check fails.
