// src/features/joueurs/components/Stepper.tsx

/* ---- Stepper compact (-) [N] (+) pour les stats editables en cellule. ---- */
export function Stepper({
  value, onChange, min = 0, max = 99,
}: {
  value: number;
  onChange: (v: number) => void;
  min?: number; max?: number;
}) {
  const dec = () => onChange(Math.max(min, value - 1));
  const inc = () => onChange(Math.min(max, value + 1));
  return (
    <div className="inline-flex items-center gap-0.5">
      <button
        type="button"
        onClick={dec}
        className="w-5 h-5 grid place-items-center text-xs rounded text-faint hover:bg-line/60 hover:text-ink"
        aria-label="diminuer"
      >−</button>
      <span className={`text-sm tabular-nums w-5 text-center ${value > 0 ? "text-ink" : "text-faint"}`}>
        {value}
      </span>
      <button
        type="button"
        onClick={inc}
        className="w-5 h-5 grid place-items-center text-xs rounded text-faint hover:bg-line/60 hover:text-ink"
        aria-label="augmenter"
      >+</button>
    </div>
  );
}
