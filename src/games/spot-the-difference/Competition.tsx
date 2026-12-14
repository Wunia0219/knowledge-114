import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Icon } from '../../components/Icon';
import { ExhibitBoard, type ExhibitFullscreen } from './ExhibitBoard';
import { levels } from './levels';
import { COMPETITION_ROUND_MS, shuffleDeck, validCount } from './rules';

const DEFAULT_PEOPLE = 4;
const roundMinutes = COMPETITION_ROUND_MS / 60_000;

export interface CompetitionPlan {
  groups: number;
  people: Record<number, number>;
}

function CompetitionScreen({ title, musicControl, onReturn, children }: {
  title: string; musicControl: ReactNode; onReturn(): void; children: ReactNode;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => { heading.current?.focus({ preventScroll: true }); }, [title]);
  return <main className="spot-gallery spot-session-screen" aria-labelledby="spot-session-title">
    <header className="spot-toolbar">
      <button className="spot-paper-button" type="button" onClick={onReturn}><Icon name="back" />遊戲首頁</button>
      {musicControl}
    </header>
    <section className="spot-session-card">
      <h1 id="spot-session-title" tabIndex={-1} ref={heading}>{title}</h1>
      {children}
    </section>
  </main>;
}

export function CompetitionSetup({ musicControl, onReturn, onStart }: {
  musicControl: ReactNode; onReturn(): void; onStart(plan: CompetitionPlan): void;
}) {
  const [groups, setGroups] = useState('2');
  const [selected, setSelected] = useState(1);
  const [people, setPeople] = useState<Record<number, string>>({});
  const total = validCount(groups) ? Number(groups) : 0;
  const group = Math.min(selected, total || 1);
  const groupSizes = Object.entries(people).filter(([key]) => Number(key) <= total);
  const invalidGroup = groupSizes.find(([, value]) => !validCount(value));
  const count = people[group] ?? String(DEFAULT_PEOPLE);

  return <CompetitionScreen title="競賽設定" musicControl={musicControl} onReturn={onReturn}>
    <form className="spot-setup" onSubmit={event => {
      event.preventDefault();
      if (!total || invalidGroup) return;
      onStart({ groups: total, people: Object.fromEntries(groupSizes.map(([key, value]) => [key, Number(value)])) });
    }}>
      <p>設定組數與各組人數。同一台裝置輪流玩。</p>
      <label className="spot-setup-row">組數
        <input type="number" min="1" step="1" inputMode="numeric" value={groups} onChange={event => {
          setGroups(event.target.value);
          setSelected(1);
        }} />
      </label>
      <div className="spot-setup-row">
        <label htmlFor="spot-group-size">第 {group} 組人數</label>
        <input id="spot-group-size" type="number" min="1" step="1" inputMode="numeric" value={count}
          onChange={event => setPeople({ ...people, [group]: event.target.value })} />
      </div>
      <div className="spot-setup-nav">
        <button type="button" className="spot-paper-button" aria-label="設定上一組" disabled={group <= 1}
          onClick={() => setSelected(group - 1)}><Icon name="chevronLeft" /></button>
        <span>第 {group}／{total || '–'} 組</span>
        <button type="button" className="spot-paper-button spot-paper-forward" aria-label="設定下一組" disabled={group >= total}
          onClick={() => setSelected(group + 1)}><Icon name="chevronRight" /></button>
      </div>
      <p role="status">{invalidGroup ? `請填寫第 ${invalidGroup[0]} 組的正整數人數。`
        : `每組預設 ${DEFAULT_PEOPLE} 人。幾人就玩幾關，每關 ${roundMinutes} 分鐘。`}</p>
      <button type="submit" className="spot-paper-button spot-paper-accent" disabled={!total || !!invalidGroup}>確認設定</button>
    </form>
  </CompetitionScreen>;
}

export function Competition({ plan, fullscreen, musicControl, onReturn }: {
  plan: CompetitionPlan; fullscreen: ExhibitFullscreen; musicControl: ReactNode; onReturn(): void;
}) {
  const [deck] = useState(() => shuffleDeck(levels));
  const [state, setState] = useState({ group: 1, round: 1, phase: 'handoff' as 'handoff' | 'playing' | 'complete' });
  const rounds = plan.people[state.group] ?? DEFAULT_PEOPLE;

  const completeRound = useCallback(() => setState(current => {
    if (current.phase !== 'playing') return current;
    const total = plan.people[current.group] ?? DEFAULT_PEOPLE;
    if (current.round < total) return { ...current, round: current.round + 1 };
    if (current.group < plan.groups) return { group: current.group + 1, round: 1, phase: 'handoff' };
    return { ...current, phase: 'complete' };
  }), [plan]);

  if (state.phase === 'complete') {
    return <CompetitionScreen title="競賽結束" musicControl={musicControl} onReturn={onReturn}>
      <p>所有組別都完成本次競賽。</p>
      <button className="spot-paper-button spot-paper-accent" type="button" onClick={onReturn}>回到遊戲首頁</button>
    </CompetitionScreen>;
  }
  if (state.phase === 'handoff') {
    return <CompetitionScreen title={`第 ${state.group} 組準備`} musicControl={musicControl} onReturn={onReturn}>
      {state.group > 1 && <p>第 {state.group - 1} 組已結束，請把裝置交給第 {state.group} 組。</p>}
      <p>{rounds} 人・{rounds} 關・每關 {roundMinutes} 分鐘</p>
      <button className="spot-paper-button spot-paper-accent" type="button" onClick={() => setState({ ...state, phase: 'playing' })}>
        第 {state.group} 組開始
      </button>
    </CompetitionScreen>;
  }
  return <ExhibitBoard key={`${state.group}-${state.round}`} level={deck[(state.round - 1) % deck.length]}
    competition={{ group: state.group, player: state.round, players: rounds }}
    fullscreen={fullscreen} musicControl={musicControl} onReturn={onReturn} onComplete={completeRound} />;
}
