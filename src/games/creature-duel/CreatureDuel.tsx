import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { GameReturnLink } from '../../components/GameReturnLink';
import { Icon } from '../../components/Icon';
import {
  actInMatch, assetRoot, availableMoves, creatureArt, creatures, elementNames, equipMove, forestBoss,
  readLoadouts, readStarter, rivalFor, rivalMove, saveLoadouts, saveStarter, startMatch, struggle,
  type Creature, type Element, type Match, type Move, type Side,
} from './rules';
import { mountDuelScene } from './scene';

type View = 'lobby' | 'bag' | 'boss' | 'versus';
const backdrop = { backgroundImage: `url("${assetRoot}creek-arena-v1.webp")` };
const sides = ['player', 'rival'] as const;
const elementIcons: Record<Element, string> = {
  water: 'M12 3c2 4 6 8 6 12a6 6 0 1 1-12 0c0-4 4-8 6-12Z M9 15c0 2 1 3 3 3',
  fire: 'M13 3c1 5-1 6-1 8 2 0 4-2 4-4 2 2 3 5 3 7a7 7 0 1 1-14 0c0-3 2-6 4-8-1 4 0 5 1 5 2-3 3-5 3-8Z',
  grass: 'M20 4c-9 0-14 4-14 10a5 5 0 0 0 5 5c6 0 9-6 9-15Z M4 21l11-11',
  neutral: 'm13 3-8 11h6l-1 7 9-12h-6l1-6Z',
};

function ElementIcon({ element }: { element: Element }) {
  return <span className="duel-element-icon" data-element={element} aria-hidden="true">
    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8"
      strokeLinecap="round" strokeLinejoin="round"><path d={elementIcons[element]} /></svg>
  </span>;
}

function TypeTag({ element }: { element: Element }) {
  return <span className="duel-type" data-element={element}>{elementNames[element]}{element === 'neutral' ? '' : '系'}</span>;
}

function Health({ match, side, label }: { match: Match; side: Side; label: string }) {
  const { creature, hp, guarded } = match[side];
  return <div className="duel-health" data-side={side}>
    <div className="duel-health-row">
      <img src={creatureArt(creature, 'portrait')} alt="" width="40" height="40" />
      <div><small>{label}{guarded && ' · 固守中'}</small><strong>{creature.name}</strong></div>
      <TypeTag element={creature.element} />
    </div>
    <div className="duel-hp">
      <span>HP</span>
      <div className="duel-hp-track" role="progressbar" aria-label={creature.name + '體力'}
        aria-valuenow={hp} aria-valuemin={0} aria-valuemax={creature.hp}>
        <div className="duel-hp-fill" data-low={hp / creature.hp <= .28} style={{ width: hp / creature.hp * 100 + '%' }} />
      </div>
      <span className="duel-hp-value">{hp}<span>/{creature.hp}</span></span>
    </div>
  </div>;
}

function Arena({ match, preview }: { match: Match; preview: boolean }) {
  const host = useRef<HTMLDivElement>(null);
  const current = useRef(match);
  const updateScene = useRef<() => void>(undefined);
  const [ready, setReady] = useState(false);
  useLayoutEffect(() => {
    current.current = match;
    updateScene.current?.();
  }, [match]);
  useEffect(() => {
    const controller = new AbortController();
    void mountDuelScene(host.current!, controller.signal, () => current.current, setReady)
      .then(render => { if (!controller.signal.aborted) updateScene.current = render; })
      .catch(() => { if (!controller.signal.aborted) setReady(false); });
    return () => { updateScene.current = undefined; controller.abort(); };
  }, []);

  return <section className="duel-arena" aria-label="溪畔戰鬥場" data-boss={!preview} style={backdrop}>
    {!ready && <div className="duel-fallback" aria-hidden="true">{sides.map(side => {
      const { creature, hp, guarded } = match[side];
      const motion = match.moment?.move.kind === 'attack' ? (match.moment.side === side ? 'lunge' : 'hit') : 'idle';
      return <div key={side} className="duel-fallback-position" data-side={side} data-down={hp === 0} data-guarded={guarded}>
        <div key={match.moment?.id ?? 0} className="duel-fallback-motion" data-motion={motion}>
          <img src={creatureArt(creature, 'battle')} alt="" width="512" height="512" />
        </div>
      </div>;
    })}</div>}
    <div ref={host} className="duel-pixi" data-ready={ready} aria-hidden="true" />
    <div className="duel-scoreboard">
      <Health match={match} side="player" label={preview ? '玩家一' : '我方'} />
      <span className="duel-round">{preview ? '競技預覽' : `第 ${match.turn} 回合`}</span>
      <Health match={match} side="rival" label={preview ? '玩家二' : 'Boss'} />
    </div>
  </section>;
}

function MoveInfo({ move, remaining }: { move: Move; remaining?: number }) {
  return <>
    <ElementIcon element={move.element} />
    <span className="duel-move-copy">
      <strong>{move.name}</strong>
      <span>{elementNames[move.element]} · {move.kind === 'attack' ? `威力 ${move.power}` : move.kind === 'guard' ? '防守' : '回復'}</span>
    </span>
    {remaining !== undefined && <span className="duel-pp">PP <b>{remaining}/{move.pp}</b></span>}
  </>;
}

function Backpack({ creature, selectedSlot, equipped, changeCreature, equip, done }: {
  creature: Creature; selectedSlot: number; equipped: string[];
  changeCreature: (creature: Creature) => void; equip: (id: string) => void; done: () => void;
}) {
  return <aside className="duel-sidebar duel-backpack" aria-labelledby="duel-bag-title">
    <header className="duel-panel-heading">
      <span className="duel-heading-icon"><Icon name="folder" /></span>
      <h2 id="duel-bag-title">背包</h2>
    </header>
    <div className="duel-bag-content">
      <h3 id="duel-starter-label">出戰精靈</h3>
      <div className="duel-starters" role="group" aria-labelledby="duel-starter-label">
        {creatures.map(option => <button key={option.id} type="button" aria-pressed={option === creature}
          data-element={option.element} onClick={() => changeCreature(option)}>
          <img src={creatureArt(option, 'portrait')} alt="" width="54" height="54" />
          <strong>{option.name}</strong>
          <span>{elementNames[option.element]}系</span>
        </button>)}
      </div>
      <div className="duel-library-heading"><h3 id="duel-library-label">技能庫</h3><span>編輯欄位 {selectedSlot + 1}</span></div>
      <div className="duel-library" role="group" aria-labelledby="duel-library-label">
        {creature.moves.map(move => {
          const position = equipped.indexOf(move.id);
          return <button key={move.id} type="button" aria-pressed={position === selectedSlot} title={move.description} onClick={() => equip(move.id)}>
            <ElementIcon element={move.element} />
            <span className="duel-library-copy"><strong>{move.name}</strong><span>{move.description}</span></span>
            <span className="duel-move-slot">{position === -1 ? <span aria-hidden="true">＋</span> : `欄位 ${position + 1}`}</span>
          </button>;
        })}
      </div>
    </div>
    <footer className="duel-panel-footer">
      <button className="duel-primary" type="button" onClick={done}>完成配招 <Icon name="arrow" /></button>
    </footer>
  </aside>;
}

function BattleLog({ match, close }: { match: Match; close: () => void }) {
  const perPage = 3;
  const newest = match.log[0];
  const [selection, setSelection] = useState({ index: 0, newest });
  const closeButton = useRef<HTMLButtonElement>(null);
  const index = selection.newest === newest ? selection.index : 0;
  const pages = Math.ceil(match.log.length / perPage);
  useLayoutEffect(() => { closeButton.current?.focus({ preventScroll: true }); }, []);

  return <aside className="duel-battle-log" id="duel-battle-log" aria-labelledby="duel-log-title">
    <header>
      <h2 id="duel-log-title">戰鬥紀錄</h2>
      <button ref={closeButton} className="duel-log-close" type="button" onClick={close}>收起</button>
    </header>
    <ol className="duel-log-list" aria-label="回合行動" data-newest={index === 0}>
      {match.log.slice(index * perPage, (index + 1) * perPage).map(entry => <li key={entry.id}>{entry.text}</li>)}
    </ol>
    {pages > 1 && <nav className="duel-log-pages" aria-label="戰鬥紀錄分頁">
      <button type="button" aria-label="較新的戰鬥紀錄" disabled={index === 0}
        onClick={() => setSelection({ index: index - 1, newest })}><Icon name="chevronLeft" /></button>
      <span aria-live="polite">{index + 1} / {pages}</span>
      <button type="button" aria-label="較早的戰鬥紀錄" disabled={index + 1 === pages}
        onClick={() => setSelection({ index: index + 1, newest })}><Icon name="chevronRight" /></button>
    </nav>}
  </aside>;
}

const lobbyEntries = [
  { view: 'bag', label: '背包', description: '選擇出戰精靈與四個技能', icon: 'folder' },
  { view: 'boss', label: 'Boss 戰', description: `挑戰${forestBoss.name}`, icon: 'spark' },
  { view: 'versus', label: '競技', description: '預覽好友對戰場地', icon: 'people' },
] as const;

function DuelLobby({ creature, open }: { creature: Creature; open: (view: View) => void }) {
  return <main className="duel-lobby" aria-labelledby="duel-lobby-title" style={backdrop}>
      <div className="duel-lobby-exit"><GameReturnLink /></div>
      <div className="duel-lobby-intro">
        <h1 id="duel-lobby-title" tabIndex={-1}>對戰大廳</h1>
        <div className="duel-lobby-starter">
          <img src={creatureArt(creature, 'portrait')} alt="" width="36" height="36" />
          <span><small>出戰精靈</small><strong>{creature.name}</strong></span>
          <TypeTag element={creature.element} />
        </div>
      </div>
      <img className="duel-lobby-companion" src={creatureArt(creature, 'battle')} alt="" width="512" height="512" />
      <nav className="duel-lobby-menu" aria-label="對戰大廳選單">
        {lobbyEntries.map(({ view, label, description, icon }) => <button key={view} type="button" data-view={view}
          aria-label={label} aria-describedby={`duel-lobby-${view}`} onClick={() => open(view)}>
          <span className="duel-lobby-icon"><Icon name={icon} /></span>
          <span className="duel-lobby-card-copy"><strong>{label}</strong><small id={`duel-lobby-${view}`}>{description}</small></span>
          <Icon name="chevronRight" className="duel-lobby-arrow" />
        </button>)}
      </nav>
    </main>;
}

function SkillSlots({ moves, pp, selected, locked, choose }: {
  moves: Move[]; pp?: Match['player']['pp']; selected?: number; locked?: boolean;
  choose: (move: Move, index: number) => void;
}) {
  return <div className="duel-slots">
    {moves.map((move, index) => {
      const remaining = move !== struggle ? (pp?.[move.id] ?? move.pp) : undefined;
      const unavailable = locked || remaining === 0;
      return <button type="button" key={index} aria-pressed={selected === undefined ? undefined : selected === index}
        data-element={move.element} aria-disabled={unavailable || undefined}
        aria-label={`${index + 1}，${move.name}${pp && remaining !== undefined ? `，PP ${remaining}/${move.pp}` : ''}`}
        title={move.description} onClick={() => { if (!unavailable) choose(move, index); }}>
        <span className="duel-key">{index + 1}</span>
        <MoveInfo move={move} remaining={remaining} />
      </button>;
    })}
  </div>;
}

function BackpackView({ creature, moves, changeCreature, save, back }: {
  creature: Creature; moves: Move[]; changeCreature: (creature: Creature) => void;
  save: (slot: number, id: string) => void; back: () => void;
}) {
  const [slot, setSlot] = useState(0);
  const [notice, setNotice] = useState('');
  return <main className="duel-layout" aria-labelledby="duel-bag-title">
      <div className="duel-field">
        <section className="duel-arena duel-bag-preview" aria-label="出戰精靈預覽" style={backdrop}>
          <div className="duel-preview-label"><strong>{creature.name}</strong><TypeTag element={creature.element} /></div>
          <img src={creatureArt(creature, 'battle')} alt="" width="512" height="512" />
        </section>
        <section className="duel-commands" aria-labelledby="duel-commands-title">
          <header><h2 id="duel-commands-title" tabIndex={-1}>已裝備技能</h2><span>選欄位，再從技能庫換招</span></header>
          <SkillSlots moves={moves} selected={slot} choose={(_move, index) => { setSlot(index); setNotice(''); }} />
          <p className="duel-battle-status" aria-live="polite">{notice}</p>
        </section>
      </div>
      <Backpack creature={creature} selectedSlot={slot} equipped={moves.map(move => move.id)} done={back}
        changeCreature={option => { changeCreature(option); setSlot(0); setNotice(''); }}
        equip={id => { save(slot, id); setNotice(`欄位 ${slot + 1}已裝備${creature.moves.find(move => move.id === id)!.name}。`); }} />
    </main>;
}

function BattleView({ creature, moves, preview, back }: {
  creature: Creature; moves: Move[]; preview: boolean; back: () => void;
}) {
  const opponent = preview ? rivalFor(creature) : forestBoss;
  const [match, setMatch] = useState(() => startMatch(creature, moves, opponent));
  const [logOpen, setLogOpen] = useState(false);
  const logToggle = useRef<HTMLButtonElement>(null);
  const exitButton = useRef<HTMLButtonElement>(null);
  const skillArea = useRef<HTMLDivElement>(null);
  const focusSkills = useRef(!preview);
  const { phase } = match;

  useEffect(() => {
    if (preview || phase !== 'rival') return;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const timer = window.setTimeout(() => {
      setMatch(current => actInMatch(current, 'rival', rivalMove(current).id));
    }, reducedMotion ? 170 : 600);
    return () => window.clearTimeout(timer);
  }, [phase, preview]);

  useEffect(() => {
    if (preview || logOpen) return;
    function useShortcut(event: KeyboardEvent) {
      if (event.repeat || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || !/^[1-4]$/.test(event.key)) return;
      const slot = Number(event.key) - 1;
      setMatch(current => {
        if (current.phase !== 'player') return current;
        const slots = availableMoves(current.player)[0] === struggle ? [struggle] : current.player.moves;
        const move = slots[slot];
        return move ? actInMatch(current, 'player', move.id) : current;
      });
    }
    window.addEventListener('keydown', useShortcut);
    return () => window.removeEventListener('keydown', useShortcut);
  }, [preview, logOpen]);

  useLayoutEffect(() => {
    if (!focusSkills.current) return;
    focusSkills.current = false;
    skillArea.current?.querySelector('button')?.focus({ preventScroll: true });
  }, [match]);

  function closeLog() {
    setLogOpen(false);
    logToggle.current?.focus({ preventScroll: true });
  }

  function rematch() {
    focusSkills.current = true;
    setMatch(startMatch(creature, moves, opponent));
    setLogOpen(false);
  }

  const result = phase === 'win' ? '挑戰成功！' : phase === 'loss' ? '挑戰失敗。' : undefined;
  useLayoutEffect(() => {
    if (preview) exitButton.current?.focus({ preventScroll: true });
  }, [preview]);
  const exitLabel = preview || result ? '回大廳' : '撤退';
  return <main className="duel-battle" aria-label={preview ? '競技預覽' : 'Boss 戰'} onKeyDown={event => {
    if (event.key === 'Escape' && logOpen) { event.preventDefault(); closeLog(); }
  }}>
    <div className="duel-stage">
      <Arena match={match} preview={preview} />
      {logOpen && <BattleLog match={match} close={closeLog} />}
    </div>
    <section className="duel-dock" aria-label="對戰操作">
      <div className="duel-dock-inner">
        <div className="duel-ticker">
          <p aria-live="polite" aria-atomic="true">
            {result && <strong>{result}</strong>}
            <span>{preview ? '好友對戰尚未開放。' : match.log[0].text}</span>
          </p>
          {!preview && <button ref={logToggle} className="duel-log-toggle" type="button" aria-label="戰鬥紀錄"
            aria-expanded={logOpen} aria-controls={logOpen ? 'duel-battle-log' : undefined}
            onClick={() => { if (logOpen) closeLog(); else setLogOpen(true); }}>
            <Icon name="book" /> 紀錄
          </button>}
        </div>
        <div className="duel-dock-actions">
          <div className="duel-dock-skills" ref={skillArea}>
            {result ? <button className="duel-primary" type="button" onClick={rematch}>
              <Icon name="restart" /> 再挑戰一次
            </button> : <SkillSlots moves={availableMoves(match.player)[0] === struggle ? [struggle] : match.player.moves}
              pp={match.player.pp} locked={preview || phase !== 'player'}
              choose={move => setMatch(current => actInMatch(current, 'player', move.id))} />}
          </div>
          <button ref={exitButton} className="duel-dock-exit" type="button" title={exitLabel} aria-label={exitLabel} onClick={back}>
            <Icon name="back" /><span>{exitLabel}</span>
          </button>
        </div>
      </div>
    </section>
  </main>;
}

export function CreatureDuel() {
  const [view, setView] = useState<View>('lobby');
  const [creature, setCreature] = useState(readStarter);
  const [loadouts, setLoadouts] = useState(readLoadouts);
  const app = useRef<HTMLDivElement>(null);
  const focusView = useRef(false);
  const equipped = loadouts[creature.id];
  const moves = equipped.map(id => creature.moves.find(move => move.id === id)!);

  useLayoutEffect(() => {
    if (!focusView.current) return;
    focusView.current = false;
    if (view === 'lobby' || view === 'bag') {
      app.current?.querySelector<HTMLElement>('main [tabindex="-1"]')?.focus({ preventScroll: true });
    }
  }, [view]);

  function open(next: View) {
    focusView.current = true;
    setView(next);
  }

  const back = () => open('lobby');

  function changeCreature(option: Creature) {
    setCreature(option);
    saveStarter(option);
  }

  function equip(slot: number, id: string) {
    const updated = { ...loadouts, [creature.id]: equipMove(equipped, slot, id) };
    setLoadouts(updated);
    saveLoadouts(updated);
  }

  return <div ref={app} className="duel-app">
    {view === 'lobby' && <DuelLobby creature={creature} open={open} />}
    {view === 'bag' && <BackpackView creature={creature} moves={moves} changeCreature={changeCreature} save={equip} back={back} />}
    {(view === 'boss' || view === 'versus') &&
      <BattleView key={view} creature={creature} moves={moves} preview={view === 'versus'} back={back} />}
  </div>;
}
