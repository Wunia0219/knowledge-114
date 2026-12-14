export const DIFFERENCES = 5;
export const COMPETITION_ROUND_MS = 3 * 60 * 1000;
export const ROUND_FEEDBACK_MS = 1350;
export const COMPETITION_FEEDBACK_MS = 2300;
export const HIT_POINTS = 300;
export const MISS_SECONDS = 3;

export function roundScore(hits: number, remaining: number) {
  const answers = hits * HIT_POINTS;
  const bonus = hits === DIFFERENCES ? remaining : 0;
  return { answers, bonus, total: answers + bonus };
}

export type Score = ReturnType<typeof roundScore>;

export function teamResult(group: number, scores: Score[]) {
  const sum = scores.reduce((total, score) => total + score.total, 0);
  return { group, scores, average: Math.round(sum * 10 / scores.length) / 10 };
}

export type TeamResult = ReturnType<typeof teamResult>;

export function standings(teams: TeamResult[]) {
  const ordered = [...teams].sort((a, b) => b.average - a.average);
  let rank = 0;
  return ordered.map((team, index) => {
    if (team.average !== ordered[index - 1]?.average) rank = index + 1;
    return { ...team, rank };
  });
}

export function shuffleDeck<T>(items: readonly T[], previous?: T, random = Math.random): T[] {
  const order = [...items];
  for (let i = order.length - 1; i > 0; i--) {
    const next = Math.floor(random() * (i + 1));
    [order[next], order[i]] = [order[i], order[next]];
  }
  if (order.length > 1 && order[0] === previous) [order[0], order[1]] = [order[1], order[0]];
  return order;
}

export function secondsLeft(deadline: number, now: number) {
  return Math.max(0, Math.ceil((deadline - now) / 1000));
}

export function validCount(value: string) {
  return /^\d+$/.test(value) && Number.isSafeInteger(Number(value)) && Number(value) > 0;
}
