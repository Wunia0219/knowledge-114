import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { Icon } from '../../components/Icon';
import { ExhibitBoard } from './ExhibitBoard';
import type { Level } from './levels';
import type { SoundCue } from './sound-effects';
import { COMPETITION_ROUND_MS, shuffleDeck, standings, teamResult, validCount,
  type Score, type TeamResult } from './rules';

const DEFAULT_PEOPLE = 4;
const GROUPS_PER_PAGE = 8;
const GROUP_NAME_LIMIT = 5;
const roundMinutes = COMPETITION_ROUND_MS / 60_000;
const nameSegmenter = typeof Intl.Segmenter === 'function' ? new Intl.Segmenter('zh-Hant') : undefined;

function nameTooLong(value: string) {
  const name = value.trim();
  const characters = nameSegmenter ? [...nameSegmenter.segment(name)] : [...name];
  return characters.length > GROUP_NAME_LIMIT;
}

export interface CompetitionPlan {
  groups: number;
  people: Record<number, number>;
  names: Record<number, string>;
}

interface CompetitionControls {
  fullscreenControl: ReactNode;
  musicControl: ReactNode;
  onReturn(): void;
}

function CompetitionScreen({ title, variant, fullscreenControl, musicControl, onReturn, children }: CompetitionControls & {
  title: string; variant: 'setup' | 'handoff' | 'results'; children: ReactNode;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => { heading.current?.focus({ preventScroll: true }); }, [title]);
  return <main className="spot-gallery spot-session-screen" aria-labelledby="spot-session-title">
    <header className="spot-toolbar">
      <button className="spot-paper-button" type="button" aria-label="遊戲首頁" onClick={onReturn}>
        <Icon name="back" /><span className="spot-toolbar-label">遊戲首頁</span>
      </button>
      <div className="spot-toolbar-actions">{musicControl}{fullscreenControl}</div>
    </header>
    <section className="spot-session-card" data-session={variant}>
      <h1 id="spot-session-title" tabIndex={-1} ref={heading}>{title}</h1>
      {children}
    </section>
  </main>;
}

function CountField({ label, name = label, value, onChange }: {
  label: string; name?: string; value: string; onChange(value: string): void;
}) {
  const id = useId();
  const valid = validCount(value);
  const count = valid ? Number(value) : 0;
  return <div className="spot-count-field">
    <label htmlFor={id}>{label}</label>
    <div className="spot-count-controls">
      <button type="button" className="spot-paper-button" aria-label={`減少${name}`}
        disabled={count <= 1} onClick={() => onChange(String(count - 1))}>−</button>
      <input id={id} type="number" min="1" step="1" inputMode="numeric" value={value} aria-label={name}
        aria-invalid={!valid || undefined} onChange={event => onChange(event.target.value)} />
      <button type="button" className="spot-paper-button spot-paper-forward" aria-label={`增加${name}`}
        disabled={count >= Number.MAX_SAFE_INTEGER} onClick={() => onChange(String(count + 1))}>+</button>
    </div>
  </div>;
}

export function CompetitionSetup({ onStart, ...controls }: CompetitionControls & {
  onStart(plan: CompetitionPlan): void;
}) {
  const [groups, setGroups] = useState('2');
  const [page, setPage] = useState(0);
  const [people, setPeople] = useState<Record<number, string>>({});
  const [names, setNames] = useState<Record<number, string>>({});
  const total = validCount(groups) ? Number(groups) : 0;
  const pageCount = Math.ceil(total / GROUPS_PER_PAGE);
  const first = page * GROUPS_PER_PAGE + 1;
  const last = Math.min(total, first + GROUPS_PER_PAGE - 1);
  const groupSizes = Object.entries(people).filter(([key]) => Number(key) <= total);
  const groupNames = Object.entries(names).filter(([key, value]) => Number(key) <= total && value.trim());
  const invalidGroup = groupSizes.find(([, value]) => !validCount(value));
  const invalidName = groupNames.find(([, value]) => nameTooLong(value));

  function updateGroups(value: string) {
    setGroups(value);
    const pages = validCount(value) ? Math.ceil(Number(value) / GROUPS_PER_PAGE) : 0;
    setPage(current => Math.min(current, Math.max(0, pages - 1)));
  }

  return <CompetitionScreen title="競賽設定" variant="setup" {...controls}>
    <p className="spot-session-note">輪流找不同，每人有 {roundMinutes} 分鐘。</p>
    <form className="spot-setup" noValidate onSubmit={event => {
      event.preventDefault();
      if (!total || invalidGroup || invalidName) return;
      onStart({
        groups: total,
        people: Object.fromEntries(groupSizes.map(([key, value]) => [key, Number(value)])),
        names: Object.fromEntries(groupNames.map(([key, value]) => [key, value.trim()])),
      });
    }}>
      <div className="spot-setup-columns">
        <div className="spot-setup-group-count">
          <CountField label="組數" value={groups} onChange={updateGroups} />
        </div>
        <fieldset className="spot-group-fields">
          <legend>各組資料</legend>
          <div className="spot-group-scrollbox">
            <div className="spot-group-grid" key={page}>
              {Array.from({ length: last - first + 1 }, (_, index) => {
                const group = first + index;
                const name = names[group] ?? '';
                return <div className="spot-group-entry" key={group}>
                  <CountField label={`第 ${group} 組`} name={`第 ${group} 組人數`}
                    value={people[group] ?? String(DEFAULT_PEOPLE)}
                    onChange={value => setPeople(current => ({ ...current, [group]: value }))} />
                  <input className="spot-group-name" type="text" placeholder="組名（選填）" value={name}
                    aria-label={`第 ${group} 組組名`} aria-describedby="spot-group-name-guide"
                    aria-invalid={nameTooLong(name) || undefined}
                    onChange={event => {
                      const value = event.target.value;
                      setNames(current => ({ ...current, [group]: value }));
                    }} />
                </div>;
              })}
            </div>
            {pageCount > 1 && <div className="spot-setup-nav">
              <button type="button" className="spot-paper-button" aria-label="上一頁組別" disabled={page === 0}
                onClick={() => setPage(page - 1)}><Icon name="chevronLeft" /></button>
              <span role="status">第 {first}–{last} 組，共 {total} 組</span>
              <button type="button" className="spot-paper-button spot-paper-forward" aria-label="下一頁組別" disabled={page + 1 >= pageCount}
                onClick={() => setPage(page + 1)}><Icon name="chevronRight" /></button>
            </div>}
          </div>
        </fieldset>
      </div>
      <div className="spot-setup-footer">
        <span id="spot-group-name-guide" className="spot-setup-status" role="status">{!total ? '組數至少要有 1 組。' : invalidGroup
          ? `第 ${invalidGroup[0]} 組請填人數，例如 4 人。` : invalidName
            ? `第 ${invalidName[0]} 組的組名最多 ${GROUP_NAME_LIMIT} 個字。`
            : `組名最多 ${GROUP_NAME_LIMIT} 個字`}</span>
        <button type="submit" className="spot-paper-button spot-paper-forward spot-session-primary"
          disabled={!total || !!invalidGroup || !!invalidName}>確認設定 <Icon name="arrow" /></button>
      </div>
    </form>
  </CompetitionScreen>;
}

function TeamScores({ team, name, rank }: { team: TeamResult; name?: string; rank?: number }) {
  const numberLabel = `第 ${team.group} 組`;
  return <details className="spot-team-scores" data-rank={rank}>
    <summary>
      {rank !== undefined && <span className="spot-rank">第 {rank} 名</span>}
      <span className="spot-team-label">
        {name ? <>{name} <small>{numberLabel}</small></> : numberLabel}
        {rank === undefined && !name && '成績'}
      </span>
      <span className="spot-team-average"><span>平均</span> <strong>{team.average.toFixed(1)}</strong> 分</span>
    </summary>
    <table aria-label={`${name ? `${name}（${numberLabel}）` : numberLabel}個人成績`}>
      <thead><tr><th>組員</th><th>答對得分</th><th>時間加分</th><th>總分</th></tr></thead>
      <tbody>{team.scores.map(({ answers, bonus, total }, i) => <tr key={i}>
        <th scope="row">第 {i + 1} 位</th><td>{answers}</td><td>+{bonus}</td><td>{total}</td>
      </tr>)}</tbody>
    </table>
  </details>;
}

interface Session {
  deck: Level[];
  phase: 'handoff' | 'playing' | 'complete';
  scores: Score[];
  teams: TeamResult[];
}

export function Competition({ levels, plan, playSound, ...controls }: CompetitionControls & {
  levels: Level[];
  plan: CompetitionPlan; playSound(cue: SoundCue): void;
}) {
  const [state, setState] = useState<Session>(() => ({
    deck: shuffleDeck(levels), phase: 'handoff', scores: [], teams: [],
  }));
  const group = state.teams.length + 1;
  const name = plan.names[group];
  const groupLabel = name ?? `第 ${group} 組`;
  const rounds = plan.people[group] ?? DEFAULT_PEOPLE;
  const player = state.scores.length + 1;

  const completeRound = useCallback((score: Score) => setState(current => {
    if (current.phase !== 'playing') return current;
    const scores = [...current.scores, score];
    // Deal across team handoffs. Reshuffle only after everybody has used the entire deck.
    const deck = current.deck.length > 1 ? current.deck.slice(1) : shuffleDeck(levels, current.deck[0]);
    if (scores.length < rounds) return { ...current, deck, scores };
    const teams = [...current.teams, teamResult(group, scores)];
    return { deck, teams, scores: [], phase: group < plan.groups ? 'handoff' : 'complete' };
  }), [group, rounds, plan.groups, levels]);

  if (state.phase === 'complete') {
    return <CompetitionScreen title="競賽結束" variant="results" {...controls}>
      <p className="spot-session-note">點開組名，看看每個人的分數。</p>
      <div className="spot-standings">
        {standings(state.teams).map(team => <TeamScores key={team.group} team={team} name={plan.names[team.group]} rank={team.rank} />)}
      </div>
      <footer className="spot-results-footer">
        <button className="spot-paper-button" type="button" onClick={controls.onReturn}>
          <Icon name="back" />回到遊戲首頁
        </button>
      </footer>
    </CompetitionScreen>;
  }
  if (state.phase === 'handoff') {
    const previous = state.teams.at(-1);
    return <CompetitionScreen title={`${groupLabel}${name ? ' ' : ''}準備`} variant="handoff" {...controls}>
      <div className="spot-handoff-start">
        <p>{rounds === 1 ? `你有 ${roundMinutes} 分鐘可以找不同。` : `第 1 位先來，每人 ${roundMinutes} 分鐘。`}</p>
        <button className="spot-paper-button spot-paper-forward spot-session-primary" type="button"
          onClick={() => setState({ ...state, phase: 'playing' })}>
          {groupLabel}{name ? ' ' : ''}開始 <Icon name="arrow" />
        </button>
      </div>
      {previous && <TeamScores team={previous} name={plan.names[previous.group]} />}
    </CompetitionScreen>;
  }
  return <ExhibitBoard key={`${group}-${player}`} level={state.deck[0]}
    competition={{ group, name, player, players: rounds }}
    {...controls} playSound={playSound} onComplete={completeRound} />;
}
