import { memo, useId } from "react";

/** Fixed chart layer. Coastlines belong to the moving island, the compass stays on the page. */
export const Sea = memo(function Sea({ compass = false }: { compass?: boolean }) {
  const pattern = useId();
  return (
    <div className="sea" aria-hidden="true">
      <svg className="sea-waves" width="100%" height="100%">
        <defs>
          <pattern id={pattern} patternUnits="userSpaceOnUse" width="292" height="226">
            <path d="M8 32q4-3 9 0t9 0 9 0M79 15q3-2 7 0t7 0 7 0M199 62q4-3 9 0t9 0 9 0M103 91q4-3 8 0t8 0 8 0M52 157q3-2.5 7 0t7 0 7 0M244 182q4-3 9 0t9 0 9 0M148 192q3-2 7 0t7 0 7 0M260 105q3-2 6 0t6 0 6 0M172 130q3-2 7 0t7 0 7 0"
              stroke="#bce2cc" strokeWidth=".95" strokeLinecap="round" fill="none"/>
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill={`url(#${pattern})`}/>
      </svg>
      <svg className="sea-chart" viewBox="-600 -600 1200 1200" fill="none" stroke="#dac594">
        {Array.from({ length: 10 }, (_, n) =>
          <circle key={n} r={312 + n * 16} strokeWidth=".85"/>
        )}
        <circle r="485" strokeDasharray="1 9" strokeWidth="5"/>
        <path d="M0-600V600M-600 0H600M-600-347 600 347M-600 347 600-347M-347-600 347 600M347-600-347 600"/>
      </svg>
      {compass && <CompassRose />}
    </div>
  );
});

export function CompassRose() {
  return (
    <svg className="compass-rose" viewBox="-65 -79 130 145" fill="none" stroke="currentColor"
      strokeWidth=".75" aria-hidden="true">
      <circle r="47"/>
      <circle r="45" strokeWidth="3" strokeDasharray=".75 3.18"/>
      <circle r="42"/>
      <circle r="37"/>
      <text x="0" y="-65" fill="currentColor" stroke="none" fontFamily="Georgia, serif"
        fontWeight="bold" fontSize="12" textAnchor="middle">N</text>
      {[45, 135, 225, 315, 0, 90, 180, 270].map((angle) => (
        <g key={angle} transform={`rotate(${angle}) scale(${angle % 90 ? 0.64 : 1})`}>
          <path d="M0-59 8-7 0 0-8-7Z" fill="#13434a"/>
          <path d="M0-59 8-7 0 0Z" fill="currentColor"/>
        </g>
      ))}
      <circle r="4" fill="currentColor"/>
    </svg>
  );
}
