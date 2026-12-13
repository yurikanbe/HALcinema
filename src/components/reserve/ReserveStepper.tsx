import type { Step } from './reserveFlowTypes';
import s from './ReserveFlow.module.css';

interface ReserveStepperProps {
  steps: { id: Step; label: string }[];
  step: Step;
}

/** 予約の手順の進み具合 */
export default function ReserveStepper({ steps, step }: ReserveStepperProps) {
  const current = steps.findIndex((item) => item.id === step);
  return (
    <div className={s.stepper}>
      {steps.map((item, index) => {
        const isActive = index === current;
        const isDone = index < current;
        return (
          <div key={item.id} className={s.stepperItem}>
            <div className={`${s.stepperDot}${isActive ? ` ${s.stepperDotActive}` : ''}${isDone ? ` ${s.stepperDotDone}` : ''}`}>
              {index + 1}
            </div>
            <span className={`${s.stepperLabel}${isActive ? ` ${s.stepperLabelActive}` : ''}`}>{item.label}</span>
          </div>
        );
      })}
    </div>
  );
}
