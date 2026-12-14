import { useId } from "react";

export default function Logo({ className = "size-5" }: { className?: string }) {
  // Eindeutige ID je Instanz: Ist ein anderes Logo ausgeblendet (display:none), würde ein
  // geteilter Gradient dort „mitversteckt“ und dieses Logo unsichtbar.
  const id = `spark-logo-${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fde68a" />
          <stop offset="1" stopColor="#f59e0b" />
        </linearGradient>
      </defs>
      <path
        fill={`url(#${id})`}
        d="M10 3.5c.5 4.6 1.9 6 6.5 6.5-4.6.5-6 1.9-6.5 6.5-.5-4.6-1.9-6-6.5-6.5 4.6-.5 6-1.9 6.5-6.5ZM18 2c.2 1.9.8 2.5 2.7 2.7-1.9.2-2.5.8-2.7 2.7-.2-1.9-.8-2.5-2.7-2.7C17.2 4.5 17.8 3.9 18 2Z"
      />
    </svg>
  );
}
