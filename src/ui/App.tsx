import { useEffect, useMemo, useRef, useState } from "react";
import { TrafficSimulator } from "../sim/simulator";
import { MPH_TO_MPS, type SimulationSnapshot } from "../sim/types";

const config = {
  seed: 270,
  roads: [{ id: "main", start: { xM: 0, yM: 0 }, end: { xM: 500, yM: 0 }, lengthM: 500, lanes: 2, speedLimitMps: 35 * MPH_TO_MPS }],
  demand: [{ laneId: "lane-0", roadId: "main", spawnRateVph: 600, movementWeights: { through: 1 }, vehicleMix: { car: 1, bus: 0, truck: 0 } }],
  signals: [],
};

export function App() {
  const simulator = useMemo(() => new TrafficSimulator(config), []);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [running, setRunning] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [snapshot, setSnapshot] = useState<SimulationSnapshot>(simulator.snapshot());

  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => {
      for (let index = 0; index < speed; index += 1) simulator.step();
      setSnapshot(simulator.snapshot());
    }, 100);
    return () => window.clearInterval(timer);
  }, [running, simulator, speed]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const context = canvas.getContext("2d");
    if (!context) return;
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.fillStyle = "#d8dee9";
    context.fillRect(40, 130, 720, 70);
    context.strokeStyle = "#ffffff";
    context.setLineDash([18, 12]);
    context.beginPath(); context.moveTo(40, 165); context.lineTo(760, 165); context.stroke(); context.setLineDash([]);
    for (const vehicle of snapshot.vehicles) {
      context.fillStyle = vehicle.speedMps < 2 ? "#ef4444" : "#38bdf8";
      context.fillRect(40 + vehicle.positionM / 500 * 720, 145 + vehicle.lane * 20, 12, 8);
    }
  }, [snapshot]);

  const reset = () => { simulator.reset(); setSnapshot(simulator.snapshot()); setRunning(false); };
  return <main className="app-shell">
    <header><div><p className="eyebrow">CCE 270 • deterministic MVP</p><h1>Traffic Simulator</h1><p>Explore flow, queues, and signal timing with a fixed timestep.</p></div><div className="status-pill">{running ? "Running" : "Paused"}</div></header>
    <section className="toolbar"><button onClick={() => setRunning((value) => !value)}>{running ? "Pause" : "Play"}</button><button onClick={() => { simulator.step(); setSnapshot(simulator.snapshot()); }}>Step</button><button onClick={reset}>Reset</button><label>Speed <select value={speed} onChange={(event) => setSpeed(Number(event.target.value))}><option value="1">1x</option><option value="2">2x</option><option value="5">5x</option></select></label></section>
    <section className="metrics"><article><span>Simulated time</span><strong>{snapshot.timeS.toFixed(1)} s</strong></article><article><span>Active vehicles</span><strong>{snapshot.vehicles.length}</strong></article><article><span>Completed trips</span><strong>{snapshot.completedTrips}</strong></article><article><span>Safety violations</span><strong>{snapshot.collisions + snapshot.redLightViolations}</strong></article></section>
    <section className="simulation-card"><canvas ref={canvasRef} width="800" height="300" aria-label="Two-lane traffic simulation"></canvas><p className="legend"><span className="moving"></span> Moving <span className="stopped"></span> Stopped</p></section>
  </main>;
}
