import { useEffect, useMemo, useRef, useState } from "react";
import { runDiagnostics, type DiagnosticReport } from "../sim/diagnostics";
import { TrafficSimulator } from "../sim/simulator";
import { getSignalState } from "../sim/signals";
import { calculateMetrics, bottleneckSegment, type SimulationMetrics } from "../sim/metrics";
import { cloneScenario, scenarioPresets, type PresetName } from "../scenarios/presets";
import { MPH_TO_MPS, type RoadSegment, type SimulationConfig, type SimulationSnapshot } from "../sim/types";

type UnitSystem = "si" | "us";
function formatSpeed(speedMps: number, units: UnitSystem): string { return units === "us" ? `${(speedMps / MPH_TO_MPS).toFixed(0)} mph` : `${(speedMps * 3.6).toFixed(0)} km/h`; }

interface NumericInputProps {
  value: number;
  min: number;
  max: number;
  step?: number;
  ariaLabel?: string;
  onCommit: (value: number) => void;
}

function NumericInput({ value, min, max, step = 1, ariaLabel, onCommit }: NumericInputProps) {
  const [draft, setDraft] = useState(String(value));

  useEffect(() => setDraft(String(value)), [value]);

  const commit = () => {
    if (draft.trim() === "") {
      setDraft(String(value));
      return;
    }
    const parsed = Number(draft);
    if (!Number.isFinite(parsed)) {
      setDraft(String(value));
      return;
    }
    const clamped = Math.min(max, Math.max(min, parsed));
    const next = step === 1 ? Math.round(clamped) : clamped;
    setDraft(String(next));
    if (next !== value) onCommit(next);
  };

  return <input type="number" min={min} max={max} step={step} aria-label={ariaLabel} value={draft} onChange={(event) => setDraft(event.target.value)} onBlur={commit} onKeyDown={(event) => { if (event.key === "Enter") event.currentTarget.blur(); }} />;
}

function drawScene(canvas: HTMLCanvasElement, config: SimulationConfig, snapshot: SimulationSnapshot, units: UnitSystem): void {
  const context = canvas.getContext("2d");
  if (!context) return;
  const width = canvas.clientWidth || 900;
  const height = 360;
  const points = config.roads.flatMap((road) => [road.start, road.end]);
  const minX = Math.min(...points.map((point) => point.xM));
  const maxX = Math.max(...points.map((point) => point.xM));
  const minY = Math.min(...points.map((point) => point.yM));
  const maxY = Math.max(...points.map((point) => point.yM));
  const worldWidth = Math.max(maxX - minX, 1);
  const worldHeight = Math.max(maxY - minY, 1);
  const scale = Math.min((width - 100) / worldWidth, 260 / Math.max(worldHeight, 220));
  const offsetX = 50 + ((width - 100) - worldWidth * scale) / 2 - minX * scale;
  const offsetY = height / 2 - ((minY + maxY) / 2) * scale;
  const pixelRatio = window.devicePixelRatio || 1;
  canvas.width = width * pixelRatio;
  canvas.height = height * pixelRatio;
  context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
  context.clearRect(0, 0, width, height);
  context.fillStyle = "#f8fafc";
  context.fillRect(0, 0, width, height);
  for (const road of config.roads) {
    const roadX = offsetX + road.start.xM * scale;
    const roadY = offsetY + road.start.yM * scale;
    const angle = Math.atan2(road.end.yM - road.start.yM, road.end.xM - road.start.xM);
    const roadWidth = Math.max(52, road.lanes * 28);
    context.save();
    context.translate(roadX, roadY);
    context.rotate(angle);
    context.fillStyle = "#243047";
    context.fillRect(0, -roadWidth / 2, road.lengthM * scale, roadWidth);
    context.strokeStyle = "#8491a7";
    context.lineWidth = 1;
    context.setLineDash([14, 10]);
    for (let lane = 1; lane < road.lanes; lane += 1) {
      const laneY = -roadWidth / 2 + lane * (roadWidth / road.lanes);
      context.beginPath(); context.moveTo(0, laneY); context.lineTo(road.lengthM * scale, laneY); context.stroke();
    }
    context.setLineDash([]);
    context.fillStyle = "#d7deea";
    context.font = "12px ui-sans-serif";
    context.fillText(`${road.id} · ${formatSpeed(road.speedLimitMps, units)}`, 0, -roadWidth / 2 - 12);
    context.restore();
  }

  for (const intersection of config.intersections ?? []) {
    const intersectionX = offsetX + intersection.position.xM * scale;
    const intersectionY = offsetY + intersection.position.yM * scale;
    context.save();
    context.translate(intersectionX, intersectionY);
    if (intersection.control === "roundabout") {
      context.fillStyle = "#94a3b8";
      context.beginPath(); context.arc(0, 0, 58 * scale, 0, Math.PI * 2); context.fill();
      context.fillStyle = "#f8fafc";
      context.beginPath(); context.arc(0, 0, 27 * scale, 0, Math.PI * 2); context.fill();
      context.fillStyle = "#475569";
      context.font = "12px ui-sans-serif";
      context.fillText("Roundabout", -38, 78 * scale);
    } else if (intersection.control === "signal" && intersection.signalId) {
      const plan = config.signals.find((signal) => signal.id === intersection.signalId);
      const state = plan ? getSignalState(plan, snapshot.timeS) : undefined;
      const color = state?.color === "green" ? "#22c55e" : state?.color === "yellow" ? "#f59e0b" : "#ef4444";
      context.strokeStyle = "#17233a"; context.lineWidth = 3;
      context.beginPath(); context.moveTo(0, -30); context.lineTo(0, 0); context.stroke();
      context.fillStyle = color; context.beginPath(); context.arc(0, -38, 8, 0, Math.PI * 2); context.fill();
      context.strokeStyle = "#ffffff"; context.lineWidth = 2; context.stroke();
    }
    context.restore();
  }
  for (const vehicle of snapshot.vehicles) {
    const road = config.roads.find((candidate) => candidate.id === vehicle.roadId);
    if (!road) continue;
    const roadWidth = Math.max(52, road.lanes * 28);
    const angle = Math.atan2(road.end.yM - road.start.yM, road.end.xM - road.start.xM);
    const vehicleX = vehicle.positionM * scale;
    const laneY = -roadWidth / 2 + (vehicle.lane + 0.5) * (roadWidth / road.lanes);
    const roadX = offsetX + road.start.xM * scale;
    const roadY = offsetY + road.start.yM * scale;
    context.save();
    context.translate(roadX, roadY);
    context.rotate(angle);
    const bodyColor = vehicle.speedMps < 2 ? "#fb7185" : vehicle.speedMps < road.speedLimitMps * 0.7 ? "#fbbf24" : "#38bdf8";
    const vehicleWidth = Math.max(14, vehicle.lengthM * scale);
    const vehicleHeight = Math.min(18, Math.max(12, (roadWidth / road.lanes) * 0.68));
    const bodyY = laneY - vehicleHeight / 2;
    const radius = Math.min(4, vehicleHeight / 3);
    context.beginPath();
    context.moveTo(vehicleX + radius, bodyY);
    context.lineTo(vehicleX + vehicleWidth - radius, bodyY);
    context.arcTo(vehicleX + vehicleWidth, bodyY, vehicleX + vehicleWidth, bodyY + radius, radius);
    context.lineTo(vehicleX + vehicleWidth, bodyY + vehicleHeight - radius);
    context.arcTo(vehicleX + vehicleWidth, bodyY + vehicleHeight, vehicleX + vehicleWidth - radius, bodyY + vehicleHeight, radius);
    context.lineTo(vehicleX + radius, bodyY + vehicleHeight);
    context.arcTo(vehicleX, bodyY + vehicleHeight, vehicleX, bodyY + vehicleHeight - radius, radius);
    context.lineTo(vehicleX, bodyY + radius);
    context.arcTo(vehicleX, bodyY, vehicleX + radius, bodyY, radius);
    context.closePath();
    context.fillStyle = bodyColor;
    context.fill();
    context.strokeStyle = "#17233a";
    context.lineWidth = 1;
    context.stroke();

    const cabWidth = vehicle.type === "bus" ? vehicleWidth * 0.24 : vehicle.type === "truck" ? vehicleWidth * 0.34 : vehicleWidth * 0.42;
    context.fillStyle = "#dbeafe";
    context.fillRect(vehicleX + vehicleWidth - cabWidth - 2, bodyY + 3, cabWidth, vehicleHeight - 6);
    if (vehicle.type === "bus") {
      context.fillStyle = "#eff6ff";
      for (let windowIndex = 0; windowIndex < 3; windowIndex += 1) {
        context.fillRect(vehicleX + 3 + windowIndex * Math.max(4, (vehicleWidth - cabWidth - 8) / 3), bodyY + 3, Math.max(3, (vehicleWidth - cabWidth - 12) / 3), vehicleHeight - 6);
      }
    }
    context.fillStyle = "#17233a";
    for (const wheelX of [vehicleX + vehicleWidth * 0.24, vehicleX + vehicleWidth * 0.76]) {
      context.beginPath();
      context.arc(wheelX, bodyY + vehicleHeight, 2.2, 0, Math.PI * 2);
      context.fill();
      context.beginPath();
      context.arc(wheelX, bodyY, 2.2, 0, Math.PI * 2);
      context.fill();
    }
    context.restore();
  }
  context.fillStyle = "#65748b";
  context.font = "12px ui-sans-serif";
  context.fillText(`Canvas view · ${units === "us" ? "US customary" : "SI"} display`, 18, height - 18);
}

export function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [preset, setPreset] = useState<PresetName>("signalized");
  const [config, setConfig] = useState<SimulationConfig>(() => cloneScenario("signalized"));
  const simulator = useMemo(() => new TrafficSimulator(config), [config]);
  const [running, setRunning] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [units, setUnits] = useState<UnitSystem>("us");
  const [snapshot, setSnapshot] = useState<SimulationSnapshot>(() => simulator.snapshot());
  const [metrics, setMetrics] = useState<SimulationMetrics>(() => calculateMetrics(config, simulator.snapshot()));
  const [trend, setTrend] = useState<SimulationMetrics[]>([]);
  const [diagnosticReport, setDiagnosticReport] = useState<DiagnosticReport | undefined>();
  const selectedRoad = config.roads[0];

  useEffect(() => {
    const nextSnapshot = simulator.snapshot();
    setSnapshot(nextSnapshot);
    setMetrics(calculateMetrics(config, nextSnapshot));
    setTrend([]);
    setDiagnosticReport(undefined);
  }, [simulator, config]);
  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => {
      for (let index = 0; index < speed; index += 1) simulator.step();
      const nextSnapshot = simulator.snapshot();
      const nextMetrics = calculateMetrics(config, nextSnapshot);
      setSnapshot(nextSnapshot);
      setMetrics(nextMetrics);
      setTrend((current) => [...current.slice(-19), nextMetrics]);
    }, 100);
    return () => window.clearInterval(timer);
  }, [config, running, simulator, speed]);
  useEffect(() => {
    const render = () => { if (canvasRef.current) drawScene(canvasRef.current, config, snapshot, units); };
    render(); window.addEventListener("resize", render); return () => window.removeEventListener("resize", render);
  }, [config, snapshot, units]);

  const updateRoad = (changes: Partial<RoadSegment>) => { setConfig((current) => ({ ...current, roads: current.roads.map((road, index) => index === 0 ? { ...road, ...changes } : road) })); setRunning(false); };
  const updateDemand = (spawnRateVph: number) => { setConfig((current) => ({ ...current, demand: current.demand.map((lane, index) => index === 0 ? { ...lane, spawnRateVph } : lane) })); };
  const reset = () => { simulator.reset(); const nextSnapshot = simulator.snapshot(); setSnapshot(nextSnapshot); setMetrics(calculateMetrics(config, nextSnapshot)); setTrend([]); setRunning(false); };
  const selectPreset = (value: PresetName) => { setPreset(value); setConfig(cloneScenario(value)); setRunning(false); };
  const step = () => { setRunning(false); simulator.step(); const nextSnapshot = simulator.snapshot(); setSnapshot(nextSnapshot); setMetrics(calculateMetrics(config, nextSnapshot)); setTrend((current) => [...current.slice(-19), calculateMetrics(config, nextSnapshot)]); };
  const runValidation = () => setDiagnosticReport(runDiagnostics(config, 100));
  const bottleneck = bottleneckSegment(metrics);
  const maxQueue = Math.max(...trend.map((point) => point.queueLengthVehicles), metrics.queueLengthVehicles, 1);

  return <main className="app-shell">
    <header className="app-header"><div><p className="eyebrow">CCE 270 · deterministic MVP</p><h1>Traffic Simulator</h1><p className="subtitle">Explore traffic flow, queues, and signal timing in an interactive canvas.</p></div><div className={`status-pill ${running ? "is-running" : ""}`}><span className="status-dot" />{running ? "Running" : "Paused"}</div></header>
    <section className="control-bar" aria-label="Simulation controls"><div className="button-group"><button className="primary" onClick={() => setRunning((value) => !value)}>{running ? "Pause" : "Play"}</button><button onClick={step}>Step <small>0.1 s</small></button><button onClick={reset}>Reset</button></div><label>Speed<select value={speed} onChange={(event) => setSpeed(Number(event.target.value))}><option value="1">1x</option><option value="2">2x</option><option value="5">5x</option></select></label><label>Display<select value={units} onChange={(event) => setUnits(event.target.value as UnitSystem)}><option value="us">US customary</option><option value="si">SI units</option></select></label></section>
    <div className="workspace-grid"><section className="main-column"><div className="section-heading"><div><p className="eyebrow">Live view</p><h2>Network canvas</h2></div><span className="live-label">● LIVE</span></div><div className="simulation-card"><canvas ref={canvasRef} aria-label="Interactive 2D traffic simulation canvas" /><div className="legend"><span><i className="legend-swatch moving" />Free flow</span><span><i className="legend-swatch slowing" />Slowing</span><span><i className="legend-swatch stopped" />Stopped</span></div></div><div className="metrics"><article><span>Throughput</span><strong>{metrics.throughputVph.toFixed(0)} <small>vehicles/hour</small></strong></article><article><span>Average speed</span><strong>{formatSpeed(metrics.averageSpeedMps, units)}</strong></article><article><span>Average delay</span><strong>{metrics.averageDelaySPerVehicle.toFixed(1)} <small>seconds/vehicle</small></strong></article><article><span>Queue length</span><strong>{metrics.queueLengthVehicles} <small>vehicles</small></strong></article></div><div className="trend-card"><div className="section-heading"><div><p className="eyebrow">Diagnostics</p><h2>Bottleneck trend</h2></div><span className="edit-label">{bottleneck ? bottleneck.roadId : "No data"}</span></div><div className="trend-chart" aria-label="Queue length trend"><div className="trend-baseline" />{trend.length === 0 ? <p className="empty-state">Start or step the simulation to record queue and density trends.</p> : trend.map((point, index) => <span className="trend-bar" key={`${point.queueLengthVehicles}-${index}`} title={`${point.queueLengthVehicles} queued vehicles`} style={{ height: `${Math.max(4, point.queueLengthVehicles / maxQueue * 100)}%` }} />)}</div><div className="trend-summary"><span>Current density: <strong>{bottleneck?.densityVehiclesPerKmPerLane.toFixed(1) ?? "0.0"} vehicles/km/lane</strong></span><span>Safety events: <strong className={snapshot.collisions + snapshot.redLightViolations ? "danger" : "success"}>{snapshot.collisions + snapshot.redLightViolations}</strong></span></div></div></section>
      <aside className="inspector" aria-label="Scenario inspector"><div className="section-heading"><div><p className="eyebrow">Configure</p><h2>Scenario inspector</h2></div><span className="edit-label">Editable</span></div><label className="field-label">Preset<select value={preset} onChange={(event) => selectPreset(event.target.value as PresetName)}>{Object.values(scenarioPresets).map((scenario) => <option value={scenario.name} key={scenario.name}>{scenario.label}</option>)}</select></label><p className="scenario-description">{scenarioPresets[preset].description}</p><div className="inspector-section"><h3>Road segment</h3><label className="field-label">Selected road<select value={selectedRoad?.id ?? ""} disabled><option>{selectedRoad?.id ?? "No road"}</option></select></label><div className="field-row"><label className="field-label">Lanes<NumericInput value={selectedRoad?.lanes ?? 1} min={1} max={4} ariaLabel="Lanes" onCommit={(lanes) => updateRoad({ lanes })} /></label><label className="field-label">Speed ({units === "us" ? "mph" : "km/h"})<NumericInput value={units === "us" ? Math.round((selectedRoad?.speedLimitMps ?? 0) / MPH_TO_MPS) : Math.round((selectedRoad?.speedLimitMps ?? 0) * 3.6)} min={10} max={75} ariaLabel={`Speed (${units === "us" ? "mph" : "km/h"})`} onCommit={(value) => updateRoad({ speedLimitMps: units === "us" ? value * MPH_TO_MPS : value / 3.6 })} /></label></div><p className="hint">Road edits pause and reset the simulation.</p></div><div className="inspector-section"><h3>Traffic demand</h3><label className="field-label">Entry demand (vehicles/hour/lane)<NumericInput value={config.demand[0]?.spawnRateVph ?? 0} min={0} max={1800} ariaLabel="Entry demand (vehicles/hour/lane)" onCommit={updateDemand} /></label><p className="hint">Demand edits apply on the next simulation tick.</p></div><div className="inspector-section diagnostics-section"><div className="diagnostics-heading"><h3>Validation &amp; diagnostics</h3><span className={diagnosticReport?.passed ? "diagnostic-pass" : "diagnostic-idle"}>{diagnosticReport ? (diagnosticReport.passed ? "PASS" : "CHECK") : "READY"}</span></div><button className="diagnostic-button" onClick={runValidation}>Run scenario checks</button>{diagnosticReport && <ul className="diagnostic-list">{diagnosticReport.checks.map((check) => <li key={check.name}><span className={check.passed ? "check-icon pass" : "check-icon fail"}>{check.passed ? "✓" : "!"}</span><span><strong>{check.name}</strong><small>{check.message} · {check.simulatedTimeS.toFixed(1)} s simulated · seed {check.seed}</small>{check.firstFailedInvariant && <small className="danger">First failed invariant: {check.firstFailedInvariant}</small>}</span></li>)}</ul>}</div><div className="inspector-footer"><span>Seed <strong>{config.seed}</strong></span><span>Fixed timestep <strong>0.1 s</strong></span></div></aside></div>
  </main>;
}
