import type { HandoffCard } from "./KnvbMatchFormHandoff";
import type { MatchEvent } from "./types";

type CardEvent = Pick<
  MatchEvent,
  "_id" | "type" | "isOpponentCard" | "displayMinute" | "displayExtraMinute" | "playerName"
>;

export function getKnvbMatchCards(events: readonly CardEvent[], isHome: boolean): HandoffCard[] {
  return events.flatMap((event) => {
    if (event.type !== "yellow_card" && event.type !== "red_card") return [];

    const isHomeCard = event.isOpponentCard ? !isHome : isHome;
    return [{
      id: event._id,
      color: event.type === "yellow_card" ? "yellow" : "red",
      side: isHomeCard ? "home" : "away",
      minute: event.displayMinute,
      extraMinute: event.displayExtraMinute,
      playerLabel: event.playerName,
    }];
  });
}
