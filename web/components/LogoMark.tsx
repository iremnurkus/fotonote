// Kadraj logosu: vizör köşeleri ve ortada not iğnesi. Renkler temadan gelir.
export default function LogoMark({ className = "h-6 w-6" }: { className?: string }) {
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden="true">
      <g fill="none" stroke="var(--accent)" strokeWidth="8" strokeLinecap="square">
        <path d="M14 36V14h22" />
        <path d="M64 14h22v22" />
        <path d="M86 64v22H64" />
        <path d="M36 86H14V64" />
      </g>
      <circle cx="50" cy="50" r="10" fill="var(--pin)" />
    </svg>
  );
}
