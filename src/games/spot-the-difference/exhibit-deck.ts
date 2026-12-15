import type { Level } from './levels';

export const EXHIBIT_HISTORY_KEY = 'spot-the-difference-exhibit-history-v1';
const COOLDOWN = 30;

interface History {
  used: string[];
  recent: string[];
}

const emptyHistory: History = { used: [], recent: [] };

export function createExhibitDeck(levels: readonly Level[]) {
  const catalog = new Map(levels.map(level => [level.id, level]));
  const ids = [...catalog.keys()];
  let memory = emptyHistory;
  let persistent = true;

  function validIds(value: unknown) {
    if (!Array.isArray(value)) return [];
    return [...new Set(value.filter((id): id is string => typeof id === 'string' && catalog.has(id)))];
  }

  function read(): History {
    if (!persistent) return memory;
    let saved: string | null;
    try {
      saved = localStorage.getItem(EXHIBIT_HISTORY_KEY);
    } catch {
      persistent = false;
      return memory;
    }
    try {
      const data: Partial<History> | null = saved && JSON.parse(saved);
      memory = data ? { used: validIds(data.used), recent: validIds(data.recent) } : emptyHistory;
    } catch {
      memory = emptyHistory;
    }
    return memory;
  }

  function write(history: History) {
    memory = history;
    if (!persistent) return;
    try {
      localStorage.setItem(EXHIBIT_HISTORY_KEY, JSON.stringify(history));
    } catch {
      persistent = false;
    }
  }

  function oldest(eligible: string[], recent: string[]) {
    return eligible.find(id => !recent.includes(id)) ?? recent.find(id => eligible.includes(id))!;
  }

  function candidates({ used, recent }: History, seenInMatch?: ReadonlySet<string>) {
    const newToMatch = seenInMatch ? ids.filter(id => !seenInMatch.has(id)) : ids;
    if (!newToMatch.length) return [oldest(ids, recent)];

    const windowSize = Math.min(COOLDOWN, ids.length - 1);
    const cooling = new Set(recent.slice(Math.max(0, recent.length - windowSize)));
    const ready = newToMatch.filter(id => !cooling.has(id));
    if (!ready.length) return [oldest(newToMatch, recent)];

    // A long match can borrow from the next cycle while saving unused paintings for later.
    const unused = ready.filter(id => !used.includes(id));
    return unused.length ? unused : ready;
  }

  function pick(pool: string[]) {
    return catalog.get(pool[Math.floor(Math.random() * pool.length)])!;
  }

  return {
    preview(seenInMatch?: ReadonlySet<string>) {
      return pick(candidates(read(), seenInMatch));
    },

    // Record a decoded painting. If another tab changed the eligible set, prepare its replacement first.
    async reveal(id: string, seenInMatch: ReadonlySet<string> | undefined, signal: AbortSignal) {
      function record() {
        signal.throwIfAborted();
        const history = read();
        const pool = candidates(history, seenInMatch);
        if (!pool.includes(id)) return pick(pool);
        const used = history.used.length === ids.length ? [] : history.used;
        write({
          used: used.includes(id) ? used : [...used, id],
          recent: [...history.recent.filter(previous => previous !== id), id],
        });
      }

      return navigator.locks
        ? navigator.locks.request(EXHIBIT_HISTORY_KEY, { signal }, record)
        : record();
    },
  };
}

export type ExhibitDeck = ReturnType<typeof createExhibitDeck>;
