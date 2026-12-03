import { useEffect, useMemo, useRef, useState } from "react";
import { TrafficSimulator } from "../sim/simulator";
import { MPH_TO_MPS, type RoadSegment, type SimulationConfig, type SimulationSnapshot } from "../sim/types";

type UnitSystem = "si" | "us";
type PresetName = "signalized" | "arterial" | "merge";

const presets: Record<PresetName, SimulationConfig> = {
  signalized: {
    seed: 270,
    roads: [{ id: "approach", start: { xM: 0, yM: 0 }, end: { xM: 500, yM: 0 }, lengthM: 500, lanes: 2, speedLimitMps: 35 * MPH_TO_MPS, endIntersectionId: "junction" }],
    intersections: [{ id: "junction", position: { xM: 500, yM: 0 }, control: "signal", signalId: "main-signal" }],
    demand: [{ laneId: "lane-0", roadId: "approach", laneIndex: 0, spawnRateVph: 600, movementWeights: { through: 1 }, vehicleMix: { car: 1, bus: 0, truck: 0 } }],
    signals: [{ id: "main-signal", phases: [{ name: "green", color: "green", durationS: 25, permittedMovements: ["through"] }, { name: "yellow", color: "yellow", durationS: 4, permittedMovements: ["through"] }] }],
  },
  arterial: {
    seed: 271,
    roads: [
      { id: "west", start: { xM: 0, yM: 0 }, end: { xM: 350, yM: 0 }, lengthM: 350, lanes: 2, speedLimitMps: 40 * MPH_TO_MPS },
      { id: "east", start: { xM: 350, yM: 0 }, end: { xM: 700, yM: 0 }, lengthM: 350, lanes: 2, speedLimitMps: 40 * MPH_TO_MPS },
    ],
    intersections: [{ id: "junction", position: { xM: 350, yM: 0 }, control: "stop" }],
    connections: [{ fromRoadId: "west", toRoadId: "east", intersectionId: "junction", movement: "through" }],
    demand: [{ laneId: "lane-0", roadId: "west", laneIndex: 0, spawnRateVph: 900, movementWeights: { through: 1 }, vehicleMix: { car: 0.8, bus: 0.1, truck: 0.1 } }],
    signals: [],
  },
  merge: {
    seed: 272,
    roads: [{ id: "merge", start: { xM: 0, yM: 0 }, end: { xM: 700, yM: 0 }, lengthM: 700, lanes: 3, speedLimitMps: 45 * MPH_TO_MPS }],
    demand: [
      { laneId: "lane-0", roadId: "merge", laneIndex: 0, spawnRateVph: 850, movementWeights: { through: 1 }, vehicleMix: { car: 1, bus: 0, truck: 0 } },
      { laneId: "lane-1", roadId: "merge", laneIndex: 1, spawnRateVph: 500, movementWeights: { through: 1 }, vehicleMix: { car: 0.8, bus: 0.1, truck: 0.1 } },
    ],
    signals: [],
  },
};

function cloneConfig(source: SimulationConfig): SimulationConfig { return structuredClone(source); }
function formatSpeed(speedMps: number, units: UnitSystem): string { return units === "us" ? `${(speedMps / MPH_TO_MPS).toFixed(0)} mph` : `${(speedMps * 3.6).toFixed(0)} km/h`; }

function drawScene(canvas: HTMLCanvasElement, config: SimulationConfig, snapshot: SimulationSnapshot, units: UnitSystem): void {
  const context = canvas.getContext("2d");
  if (!context) return;
  const width = canvas.clientWidth || 900;
  const height = 360;
  const scale = Math.min(width - 100, 820) / Math.max(...config.roads.map((road) => road.end.xM), 700);
  const offsetX = 50;
  const centerY = height / 2;
  const pixelRatio = window.devicePixelRatio || 1;
  canvas.width = width * pixelRatio;
  canvas.height = height * pixelRatio;
  context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
  context.clearRect(0, 0, width, height);
  context.fillStyle = "#f8fafc";
  context.fillRect(0, 0, width, height);
  for (const road of config.roads) {
    const roadX = offsetX + road.start.xM * scale;
    const roadWidth = Math.max(52, road.lanes * 28);
    context.fillStyle = "#243047";
    context.fillRect(roadX, centerY - roadWidth / 2, road.lengthM * scale, roadWidth);
    context.strokeStyle = "#8491a7";
    context.lineWidth = 1;
    context.setLineDash([14, 10]);
    for (let lane = 1; lane < road.lanes; lane += 1) {
      const laneY = centerY - roadWidth / 2 + lane * (roadWidth / road.lanes);
      context.beginPath(); context.moveTo(roadX, laneY); context.lineTo(roadX + road.lengthM * scale, laneY); context.stroke();
    }
    context.setLineDash([]);
    context.fillStyle = "#d7deea";
    context.font = "12px ui-sans-serif";
    context.fillText(`${road.id} · ${formatSpeed(road.speedLimitMps, units)}`, roadX, centerY - roadWidth / 2 - 12);
  }
  for (const vehicle of snapshot.vehicles) {
    const road = config.roads.find((candidate) => candidate.id === vehicle.roadId);
    if (!road) continue;
    const roadWidth = Math.max(52, road.lanes * 28);
    const vehicleX = offsetX + (road.start.xM + vehicle.positionM) * scale;
    const laneY = centerY - roadWidth / 2 + (vehicle.lane + 0.5) * (roadWidth / road.lanes);
    context.fillStyle = vehicle.speedMps < 2 ? "#fb7185" : vehicle.speedMps < road.speedLimitMps * 0.7 ? "#fbbf24" : "#38bdf8";
    context.fillRect(vehicleX, laneY - 7, Math.max(8, vehicle.lengthM * scale), 14);
  }
  context.fillStyle = "#65748b";
  context.font = "12px ui-sans-serif";
  context.fillText(`Canvas view · ${units === "us" ? "US customary" : "SI"} display`, 18, height - 18);
}

export function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [preset, setPreset] = useState<PresetName>("signalized");
  const [config, setConfig] = useState<SimulationConfig>(() => cloneConfig(presets.signalized));
  const simulator = useMemo(() => new TrafficSimulator(config), [config]);
  const [running, setRunning] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [units, setUnits] = useState<UnitSystem>("us");
  const [snapshot, setSnapshot] = useState<SimulationSnapshot>(() => simulator.snapshot());
  const selectedRoad = config.roads[0];

  useEffect(() => { setSnapshot(simulator.snapshot()); }, [simulator]);
  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => { for (let index = 0; index < speed; index += 1) simulator.step(); setSnapshot(simulator.snapshot()); }, 100);
    return () => window.clearInterval(timer);
  }, [running, simulator, speed]);
  useEffect(() => {
    const render = () => { if (canvasRef.current) drawScene(canvasRef.current, config, snapshot, units); };
    render(); window.addEventListener("resize", render); return () => window.removeEventListener("resize", render);
  }, [config, snapshot, units]);

  const updateRoad = (changes: Partial<RoadSegment>) => { setConfig((current) => ({ ...current, roads: current.roads.map((road, index) => index === 0 ? { ...road, ...changes } : road) })); setRunning(false); };
  const updateDemand = (spawnRateVph: number) => { setConfig((current) => ({ ...current, demand: current.demand.map((lane, index) => index === 0 ? { ...lane, spawnRateVph } : lane) })); };
  const reset = () => { simulator.reset(); setSnapshot(simulator.snapshot()); setRunning(false); };
  const selectPreset = (value: PresetName) => { setPreset(value); setConfig(cloneConfig(presets[value])); setRunning(false); };
  const step = () => { setRunning(false); simulator.step(); setSnapshot(simulator.snapshot()); };

  return <main className="app-shell">
    <header className="app-header"><div><p className="eyebrow">CCE 270 · deterministic MVP</p><h1>Traffic Simulator</h1><p className="subtitle">Explore traffic flow, queues, and signal timing in an interactive canvas.</p></div><div className={`status-pill ${running ? "is-running" : ""}`}><span className="status-dot" />{running ? "Running" : "Paused"}</div></header>
    <section className="control-bar" aria-label="Simulation controls"><div className="button-group"><button className="primary" onClick={() => setRunning((value) => !value)}>{running ? "Pause" : "Play"}</button><button onClick={step}>Step <small>0.1 s</small></button><button onClick={reset}>Reset</button></div><label>Speed<select value={speed} onChange={(event) => setSpeed(Number(event.target.value))}><option value="1">1x</option><option value="2">2x</option><option value="5">5x</option></select></label><label>Display<select value={units} onChange={(event) => setUnits(event.target.value as UnitSystem)}><option value="us">US customary</option><option value="si">SI units</option></select></label></section>
    <div className="workspace-grid"><section className="main-column"><div className="section-heading"><div><p className="eyebrow">Live view</p><h2>Network canvas</h2></div><span className="live-label">● LIVE</span></div><div className="simulation-card"><canvas ref={canvasRef} aria-label="Interactive 2D traffic simulation canvas" /><div className="legend"><span><i className="legend-swatch moving" />Free flow</span><span><i className="legend-swatch slowing" />Slowing</span><span><i className="legend-swatch stopped" />Stopped</span></div></div><div className="metrics"><article><span>Simulated time</span><strong>{snapshot.timeS.toFixed(1)} <small>s</small></strong></article><article><span>Active vehicles</span><strong>{snapshot.vehicles.length} <small>vehicles</small></strong></article><article><span>Completed trips</span><strong>{snapshot.completedTrips} <small>trips</small></strong></article><article><span>Safety violations</span><strong className={snapshot.collisions + snapshot.redLightViolations ? "danger" : "success"}>{snapshot.collisions + snapshot.redLightViolations} <small>events</small></strong></article></div></section>
      <aside className="inspector" aria-label="Scenario inspector"><div className="section-heading"><div><p className="eyebrow">Configure</p><h2>Scenario inspector</h2></div><span className="edit-label">Editable</span></div><label className="field-label">Preset<select value={preset} onChange={(event) => selectPreset(event.target.value as PresetName)}><option value="signalized">Single signalized intersection</option><option value="arterial">Arterial corridor</option><option value="merge">Merge bottleneck</option></select></label><div className="inspector-section"><h3>Road segment</h3><label className="field-label">Selected road<select value={selectedRoad?.id ?? ""} disabled><option>{selectedRoad?.id ?? "No road"}</option></select></label><div className="field-row"><label className="field-label">Lanes<input type="number" min="1" max="4" value={selectedRoad?.lanes ?? 1} onChange={(event) => updateRoad({ lanes: Number(event.target.value) })} /></label><label className="field-label">Speed ({units === "us" ? "mph" : "km/h"})<input type="number" min="10" max="75" value={units === "us" ? Math.round((selectedRoad?.speedLimitMps ?? 0) / MPH_TO_MPS) : Math.round((selectedRoad?.speedLimitMps ?? 0) * 3.6)} onChange={(event) => updateRoad({ speedLimitMps: units === "us" ? Number(event.target.value) * MPH_TO_MPS : Number(event.target.value) / 3.6 })} /></label></div><p className="hint">Road edits pause and reset the simulation.</p></div><div className="inspector-section"><h3>Traffic demand</h3><label className="field-label">Entry demand (vehicles/hour/lane)<input type="number" min="0" max="1800" value={config.demand[0]?.spawnRateVph ?? 0} onChange={(event) => updateDemand(Number(event.target.value))} /></label><p className="hint">Demand edits apply on the next simulation tick.</p></div><div className="inspector-footer"><span>Seed <strong>{config.seed}</strong></span><span>Fixed timestep <strong>0.1 s</strong></span></div></aside></div>
  </main>;
}
