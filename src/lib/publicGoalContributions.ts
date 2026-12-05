import { firstNameOf } from "@/lib/cards/formatCardName";

export interface PublicGoalEvent {
  playerId: string | null;
  playerName: string | null;
  relatedPlayerId: string | null;
  relatedPlayerName: string | null;
  isOpponentGoal: boolean;
  isOwnGoal: boolean;
}

export interface GoalContribution {
  playerId: string;
  firstName: string;
  count: number;
}

function addContribution(
  players: Map<string, GoalContribution>,
  playerId: string | null,
  playerName: string | null
) {
  if (!playerId || !playerName) return;

  const firstName = firstNameOf(playerName);
  if (!firstName) return;

  const existing = players.get(playerId);
  if (existing) existing.count++;
  else players.set(playerId, { playerId, firstName, count: 1 });
}

export function publicGoalContributions(goals: readonly PublicGoalEvent[]) {
  const scorers = new Map<string, GoalContribution>();
  const assistants = new Map<string, GoalContribution>();

  for (const goal of goals) {
    if (goal.isOpponentGoal || goal.isOwnGoal) continue;

    addContribution(scorers, goal.playerId, goal.playerName);
    addContribution(assistants, goal.relatedPlayerId, goal.relatedPlayerName);
  }

  return { scorers: Array.from(scorers.values()), assists: Array.from(assistants.values()) };
}
