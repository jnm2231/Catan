import type { PlayerViewDto } from "@catan/protocol";

export type AwardKind = "road" | "army";
type AwardView = Pick<
  PlayerViewDto,
  | "viewerPlayerId"
  | "longestRoadHolderId"
  | "longestRoadLength"
  | "largestArmyHolderId"
  | "largestArmySize"
>;

interface BoardAwardCardsProps {
  view: AwardView;
  playerId?: string;
  compact?: boolean;
  pendingAwardKinds?: ReadonlySet<AwardKind> | undefined;
  recentlyLandedKinds?: ReadonlySet<AwardKind> | undefined;
}

export const AWARD_TITLES: Record<AwardKind, string> = {
  road: "Gran Ruta",
  army: "Gran Ejército",
};

export function AwardArtwork({ kind }: { kind: AwardKind }) {
  return (
    <svg viewBox="0 0 96 50" className="board-award-art" aria-hidden="true">
      {kind === "road" ? (
        <>
          <circle cx="69" cy="12" r="8" fill="#efb761" />
          <path d="M0 40 22 17l13 12 13-9 24 22v8H0Z" fill="#587969" />
          <path d="M32 46 58 26l15 9 23-19v34H32Z" fill="#355b52" />
          <path
            d="M33 53c32-12 44-17 23-21-19-3-15-6-4-10"
            fill="none"
            stroke="#283c36"
            strokeWidth="10"
          />
          <path
            d="M33 53c32-12 44-17 23-21-19-3-15-6-4-10"
            fill="none"
            stroke="#f4d099"
            strokeWidth="6"
          />
        </>
      ) : (
        <>
          <path d="m16 17 10 5 10-5v21l-10 6-10-6Z" fill="#a44632" />
          <path d="m60 17 10 5 10-5v21l-10 6-10-6Z" fill="#a44632" />
          <path d="M26 11v30m44-30v30" stroke="#6b3926" strokeWidth="2" />
          <path
            d="m48 9 16 6v14c0 8-7 15-16 20-9-5-16-12-16-20V15Z"
            fill="#71382c"
            stroke="#f1c986"
            strokeWidth="2"
          />
          <path
            d="m48 16 3 8 8 1-6 6 1 8-6-4-6 4 1-8-6-6 8-1Z"
            fill="#f1c986"
          />
        </>
      )}
    </svg>
  );
}

export function BoardAwardCards({
  view,
  playerId,
  compact = false,
  pendingAwardKinds,
  recentlyLandedKinds,
}: BoardAwardCardsProps) {
  const targetPlayerId = playerId ?? view.viewerPlayerId;
  const awards: { kind: AwardKind; count: number; unit: string }[] = [];
  if (view.longestRoadHolderId === targetPlayerId) {
    awards.push({ kind: "road", count: view.longestRoadLength, unit: "tramos" });
  }
  if (view.largestArmyHolderId === targetPlayerId) {
    awards.push({
      kind: "army",
      count: view.largestArmySize,
      unit: "caballeros",
    });
  }

  if (compact) {
    if (awards.length === 0) {
      return null;
    }
    return (
      <div className="player-award-slot">
        {awards.map(({ kind, count, unit }) => {
          const isPending = pendingAwardKinds?.has(kind) ?? false;
          const isLanded = recentlyLandedKinds?.has(kind) ?? false;
          return (
            <div
              key={kind}
              title={`${AWARD_TITLES[kind]} · ${count} ${unit} · +2 PV`}
              data-testid={`player-award-${targetPlayerId}-${kind}`}
              className={`player-award-mini-card player-award-mini-card--${kind} ${
                isPending ? "is-pending-flight" : ""
              } ${isLanded ? "is-award-landed" : ""}`}
            >
              <strong className="player-award-mini-title">
                {AWARD_TITLES[kind]}
              </strong>
              <AwardArtwork kind={kind} />
              <span className="player-award-mini-points">+2 PV</span>
            </div>
          );
        })}
      </div>
    );
  }

  return (
    <div
      className="board-award-rack"
      data-testid="board-award-rack"
      aria-live="polite"
    >
      {awards.map(({ kind, count, unit }) => {
        const isPending = pendingAwardKinds?.has(kind) ?? false;
        const isLanded = recentlyLandedKinds?.has(kind) ?? false;
        return (
          <div
            key={kind}
            className={`board-award-card board-award-card--${kind} ${
              isPending ? "is-pending-flight" : ""
            } ${isLanded ? "is-award-landed" : ""}`}
            data-testid={`board-award-${kind}`}
          >
            <strong>{AWARD_TITLES[kind]}</strong>
            <AwardArtwork kind={kind} />
            <span className="board-award-detail">
              {count} {unit}
            </span>
            <span className="board-award-points">+2 PV</span>
          </div>
        );
      })}
    </div>
  );
}
