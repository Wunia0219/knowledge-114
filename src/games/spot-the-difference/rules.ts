export const DIFFERENCES = 5;
export const COMPETITION_ROUND_MS = 3 * 60 * 1000;
export const ROUND_FEEDBACK_MS = 1350;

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
