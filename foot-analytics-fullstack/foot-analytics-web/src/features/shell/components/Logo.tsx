// src/features/shell/components/Logo.tsx
//
// Marque de l'application : un terrain vu de dessus, d'un trait, dans la couleur d'accent du theme.

export function Logo({ size = 40, className = "" }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" className={className} aria-hidden="true"
      fill="none" stroke="rgb(var(--accent))" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
      <rect x="4" y="8" width="32" height="24" rx="3" />
      <path d="M20 8v24" />
      <circle cx="20" cy="20" r="5" />
    </svg>
  );
}
