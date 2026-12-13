import { memo, useId } from "react";

const FRAME = "M240 4 476 140V412L240 549 4 412V140Z";

/** Six sides, three planes of depth and one small sail. All paths are local. */
export const Harbour = memo(function Harbour() {
  const clip = useId();
  const pine = useId();
  return (
    <svg className="harbour" viewBox="0 0 480 554" aria-hidden="true" focusable="false">
      <defs>
        <path id={pine} d="M-2 2v-8l-17 2 9-15h-5l9-15h-5L0-54l11 20H6l9 15h-5l9 15L2-6v8Z"/>
        <clipPath id={clip}><path d={FRAME}/></clipPath>
      </defs>
      <g clipPath={`url(#${clip})`}>
        <path fill="#f3e4bf" d="M0 0h480v287H0Z"/>
        <circle fill="#df8960" cx="282" cy="158" r="44"/>
        <path d="M192 116q8-1 13 6 3-9 12-10m-49 17q5-1 9 4 2-6 7-6" fill="none" stroke="#766e55"
          strokeLinecap="round" strokeWidth="1.8"/>
        <path fill="#92aa9c" d="m-4 222 29-34 7 3 55-89 44 59 12 1 77 103H-4Z"/>
        <path fill="#78928b" d="M87 102 73 202l-18 17 2 22H0v-22l13-27 21 1Z"/>
        <path fill="#fff6df" d="m45 167 42-65 44 59 12 1 14 25-43-14-10 15-23-27-19 25-5-13-15 9Z"/>
        <path fill="#587778" d="m286 264 71-98 17-1 41-65 69 44v120Z"/>
        <path fill="#77918c" d="m430 131 50 9v119l-43 4 7-83-29 17Z"/>
        <path fill="#fff6df" d="m374 165 41-65 67 36-2 17-15-5-11 17-23-28-24 29-5-17Z"/>
        <path fill="#70a6a2" d="M0 256h480v300H0Z"/>
        <path fill="#386a60" d="m277 291 104-50 30-7 11 2 60-20v80Z"/>
        <g fill="#2b6059">
          <path d="M-2 216 85 229 138 245 195 267 106 281 24 310-2 358Z"/>
          {[[15,233,.55], [39,221,1], [59,228,.76], [82,238,1], [99,235,.73], [127,248,.96], [143,252,.72]].map(([x,y,s]) =>
            <use key={x} href={`#${pine}`} transform={`translate(${x} ${y}) scale(${s})`}/>
          )}
        </g>
        <path fill="#477a6b" d="m98 260 40-5 37 10-69 7-96 35 45-27Z"/>
        <path d="M164 343h92m-81 23h89m-62 12h64m-44 21h67m-51 22h28m39-109h89m-60 26h19m-55 40h29m31 31h57m-99 21h34m-25 6h13m61-85h57m-33-46h10m-303-14h41"
          stroke="#c4d2b0" strokeWidth="2" fill="none" strokeLinecap="round" opacity=".8"/>
        <g className="harbour-boat">
          <path fill="#143a40" d="M260 357h87l-16 12h-58Z"/>
          <path d="M303 268v92" fill="none" stroke="#173c40" strokeWidth="2.6"/>
          <path fill="#fff6df" d="M298 272v79h-34Z"/>
          <path fill="#d86d44" d="M309 302v49h30Z"/>
          <path fill="#174c51" opacity=".6" d="M273 374h59l-14 3h-33Zm8 7h30l-4 2h-19Z"/>
        </g>
        <g fill="#17494a">
          <path d="M-2 343 64 349 123 362 182 391 222 419 286 431 386 506 324 558H0Z"/>
          {[[21,366,.83],[51,365,1.42],[76,362,1.06],[98,371,1.42],[123,380,1.33],[149,397,1.24],[167,399,.77],[196,419,1.45]].map(([x,y,s]) =>
            <use key={x} href={`#${pine}`} transform={`translate(${x} ${y}) scale(${s})`}/>
          )}
        </g>
        <path fill="#103e42" d="M0 389 46 401 73 397 105 424 159 439 194 466 224 477 274 535 236 560H0Z"/>
      </g>
      <path d={FRAME} fill="none" stroke="#f3d9a6" strokeWidth="2.2"/>
    </svg>
  );
});
