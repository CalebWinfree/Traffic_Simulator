# Traffic Simulator

Standalone HTML, CSS, JavaScript, and Canvas traffic simulator for the CCE 270 project.

## Development

Open `index.html` directly in a desktop browser, or serve the folder with any static HTTP server. No TypeScript compiler, React runtime, or package installation is required to run the simulator.

For local development, use `python -m http.server` from the project folder.

## Release validation

Before release, confirm the following from a clean checkout:

1. Open `index.html` without a browser console error.
2. The browser diagnostics panel reports passing configuration and safety checks.
3. The simulation controls remain usable at a desktop viewport of at least 1024 pixels wide and at a narrow mobile-sized viewport.
4. Displayed physical quantities retain their units when switching between SI and US customary display modes.

The diagnostics report includes the scenario seed, simulated time, and first failed invariant when a check fails.
