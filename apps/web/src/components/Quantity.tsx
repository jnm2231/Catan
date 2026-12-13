import { LineIcon } from "./icons/LineIcon.js";

export function Quantity({ value, label, plusId, minusId, limit, change }: {
  value: number;
  label: string;
  plusId: string;
  minusId: string;
  limit: number;
  change: (delta: number) => void;
}) {
  return (
    <div className="quantity" data-empty={!value} role="group" aria-label={label}>
      <button type="button" onClick={() => change(-1)} disabled={value === 0} aria-label={label + " · Quitar uno"}
        data-testid={minusId}><LineIcon kind="minus" size={16}/></button>
      <output>{value}</output>
      <button type="button" onClick={() => change(1)} disabled={value >= limit} aria-label={label + " · Añadir uno"}
        data-testid={plusId}><LineIcon kind="plus" size={16}/></button>
    </div>
  );
}
