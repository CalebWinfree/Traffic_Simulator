import type { Movement, SignalColor, SignalPlan } from "./types";

export interface SignalState {
  color: SignalColor;
  permittedMovements: Movement[];
  phaseIndex: number;
  elapsedS: number;
}

export function getSignalState(plan: SignalPlan, timeS: number): SignalState {
  if (plan.phases.length === 0) throw new Error(`Signal ${plan.id} has no phases.`);
  const cycleS = plan.phases.reduce((sum, phase) => sum + phase.durationS, 0);
  let remaining = ((timeS + (plan.offsetS ?? 0)) % cycleS + cycleS) % cycleS;
  for (let index = 0; index < plan.phases.length; index += 1) {
    const phase = plan.phases[index];
    if (remaining < phase.durationS) {
      return { color: phase.color, permittedMovements: [...phase.permittedMovements], phaseIndex: index, elapsedS: remaining };
    }
    remaining -= phase.durationS;
  }
  const last = plan.phases[plan.phases.length - 1];
  return { color: last.color, permittedMovements: [...last.permittedMovements], phaseIndex: plan.phases.length - 1, elapsedS: last.durationS };
}
