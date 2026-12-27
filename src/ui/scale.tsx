export function Scale({ kind }: { kind: string }) {
  return (
    <svg class="scale-ref" viewBox="0 0 120 80" aria-hidden="true">
      <rect width="120" height="80" rx="12" fill="#e8f1f9" />
      <path d="M5 68H115" stroke="#76889b" />
      {kind === 'Desk' ? (
        <g fill="#63788e">
          <rect x="12" y="40" width="25" height="28" rx="5" />
          <circle cx="37" cy="52" r="8" fill="none" stroke="#63788e" strokeWidth="4" />
        </g>
      ) : kind === 'Wall' ? (
        <g fill="#496379">
          <circle cx="26" cy="14" r="5" />
          <path d="M21 21Q26 18 31 21L36 42H32L29 30L32 68H27L26 45L24 68H19L22 30L18 42H14Z" />
        </g>
      ) : (
        <path fill="#bfd2e2" stroke="#6583a1" d="M10 68V10H110V68H93V40H70V68H60V40H21V68Z" />
      )}
      <text
        x={kind === 'Desk' ? 50 : kind === 'Wall' ? 42 : 33}
        y={kind === 'Desk' ? 67 : kind === 'Wall' ? 30 : 32}
        fontFamily="Anton"
        fontSize={kind === 'Desk' ? 32 : kind === 'Wall' ? 9 : 21}
        fill="#164881"
      >
        OPEN
      </text>
    </svg>
  );
}
