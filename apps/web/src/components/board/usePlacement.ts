import { useCallback, useEffect, useMemo, useState } from "react";
import type { GameActionDto, PlayerViewDto } from "@catan/protocol";
import { placementTargets, type BuildMode, type LocationId } from "../../lib/placements.js";

export function usePlacement(
  view: PlayerViewDto | null, mode: BuildMode, enabled: boolean, send: (action: GameActionDto) => void,
  closeMode: (mode: BuildMode) => void,
) {
  const [preview, setPreview] = useState<{ id: LocationId; revision: number; mode: BuildMode } | null>(null);
  const targets = useMemo(() => placementTargets(view, mode), [view, mode]);
  const revision = view?.revision;
  const aimed = enabled && preview && preview.revision === revision && mode === preview.mode &&
    targets.has(preview.id) ? preview.id : null;

  useEffect(() => {
    if (!aimed) setPreview(null);
  }, [aimed, mode, revision, enabled]);

  const choose = useCallback((id: LocationId, needsPreview: boolean) => {
    const action = targets.get(id);
    if (!enabled || revision === undefined || !action) return;
    if (mode === "move" && action.type === "MOVE_SHIP") { closeMode(action.from); return; }
    if (needsPreview) {
      setPreview({ id, revision, mode });
      return;
    }
    setPreview(null);
    send(action);
    if (mode !== "none") closeMode("none");
  }, [enabled, revision, targets, send, closeMode, mode]);

  return {
    targets, aimed, choose,
    action: aimed ? targets.get(aimed) : undefined,
    cancel: useCallback(() => setPreview(null), []),
    confirm: () => { if (aimed) choose(aimed, false); },
  };
}
