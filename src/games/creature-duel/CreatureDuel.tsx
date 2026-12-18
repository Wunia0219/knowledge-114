import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { GameReturnLink } from '../../components/GameReturnLink';
import { Icon } from '../../components/Icon';
import {
  actInMatch, assetRoot, availableMoves, creatureArt, creatures, elementNames, equipMove,
  readLoadouts, rivalMove, saveLoadouts, startMatch, struggle,
  type Creature, type Element, type Match, type Move, type Side,
} from './rules';
import { mountDuelScene } from './scene';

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

function Health({ match, side }: { match: Match; side: Side }) {
  const { creature, hp, guarded } = match[side];
  return <div className="duel-health" data-side={side}>
    <div className="duel-health-row">
      <img src={creatureArt(creature, 'portrait')} alt="" width="40" height="40" />
      <div><small>{side === 'player' ? '我方' : '對手'}{guarded && ' · 固守中'}</small><strong>{creature.name}</strong></div>
      <TypeTag element={creature.element} />
    </div>
    <div className="duel-hp">
      <span>HP</span>
      <div className="duel-hp-track" role="progressbar" aria-label={creature.name + '體力'}
        aria-valuenow={hp} aria-valuemin={0} aria-valuemax={creature.hp}>
        <div className="duel-hp-fill" data-low={hp / creature.hp <= .28} style={{ width: hp / creature.hp * 100 + '%' }} />
      </div>
    </div>
    <span className="duel-hp-value">{hp} <span>/ {creature.hp}</span></span>
  </div>;
}

function Arena({ match, preparing }: { match: Match; preparing: boolean }) {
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

  return <section className="duel-arena" aria-label="溪畔戰鬥場" style={{ backgroundImage: `url("${assetRoot}creek-arena-v1.webp")` }}>
    {!ready && <div className="duel-fallback" aria-hidden="true">{sides.map(side => {
      const { creature, hp, guarded } = match[side];
      const motion = match.moment?.move.kind === 'attack' ? (match.moment.side === side ? 'lunge' : 'hit') : 'idle';
      return <div key={side} className="duel-fallback-position" data-side={side} data-down={hp === 0} data-guarded={guarded}>
        <div key={match.moment?.id ?? 0} className="duel-fallback-motion" data-motion={motion}>
          <img src={creatureArt(creature, 'battle')} alt="" width="512" height="512" />
        </div>
      </div>;
    })}</div>}
    <div ref={host} className="duel-pixi" aria-hidden="true" />
    <div className="duel-scoreboard">
      <Health match={match} side="player" />
      <span className="duel-round">{preparing ? 'VS' : `第 ${match.turn} 回合`}</span>
      <Health match={match} side="rival" />
    </div>
    <div className="duel-location"><span aria-hidden="true" /> 溪畔空地</div>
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

function Backpack({ creature, selectedSlot, equipped, changeCreature, equip, start }: {
  creature: Creature; selectedSlot: number; equipped: string[];
  changeCreature: (creature: Creature) => void; equip: (id: string) => void; start: () => void;
}) {
  return <aside className="duel-sidebar duel-backpack" id="duel-panel" aria-labelledby="duel-bag-title">
    <header className="duel-panel-heading">
      <span className="duel-heading-icon"><Icon name="folder" /></span>
      <h2 id="duel-bag-title">戰前背包</h2>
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
      <button className="duel-primary" type="button" onClick={start}>開始練習戰 <Icon name="arrow" /></button>
    </footer>
  </aside>;
}

function BattleLog({ match, rematch, back }: { match: Match; rematch: () => void; back: () => void }) {
  const perPage = 3;
  const newest = match.log[0];
  const [selection, setSelection] = useState({ index: 0, newest });
  const index = selection.newest === newest ? selection.index : 0;
  const pages = Math.ceil(match.log.length / perPage);
  const result = match.phase === 'win' ? '練習戰勝利！' : match.phase === 'loss' ? '練習戰落敗' : undefined;
  return <aside className="duel-sidebar" id="duel-panel" aria-labelledby="duel-log-title">
    <header className="duel-panel-heading">
      <span className="duel-heading-icon"><Icon name="book" /></span>
      <div><h2 id="duel-log-title">戰鬥紀錄</h2><p role="status">{result ?? '最新行動在上方'}</p></div>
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
    <footer className="duel-panel-footer duel-result-actions">
      {result && <button type="button" className="duel-primary" onClick={rematch}>再戰一場 <Icon name="restart" /></button>}
      <button type="button" className="duel-secondary" onClick={back}>{result ? '回戰前背包' : '結束練習・回背包'}</button>
    </footer>
  </aside>;
}

export function CreatureDuel() {
  const [creature, setCreature] = useState(creatures[0]);
  const [loadouts, setLoadouts] = useState(readLoadouts);
  const [selectedSlot, setSelectedSlot] = useState(0);
  const [match, setMatch] = useState<Match>();
  const [notice, setNotice] = useState('');
  const [panelOpen, setPanelOpen] = useState(false);
  const field = useRef<HTMLDivElement>(null);
  const commandHeading = useRef<HTMLHeadingElement>(null);
  const focusCommands = useRef(false);
  const equipped = loadouts[creature.id];
  const moves = equipped.map(id => creature.moves.find(move => move.id === id)!);
  const scene = match ?? startMatch(creature, moves);
  const phase = match?.phase;
  const exhausted = Boolean(match && availableMoves(match.player)[0] === struggle);

  useEffect(() => {
    if (phase !== 'rival') return;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const timer = window.setTimeout(() => {
      setMatch(current => current?.phase === 'rival' ? actInMatch(current, 'rival', rivalMove(current).id) : current);
    }, reducedMotion ? 170 : 600);
    return () => window.clearTimeout(timer);
  }, [phase]);

  useEffect(() => {
    if (phase === undefined) return;
    function useShortcut(event: KeyboardEvent) {
      if (event.repeat || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || !/^[1-4]$/.test(event.key)) return;
      if (!field.current || getComputedStyle(field.current).display === 'none') return;
      const slot = Number(event.key) - 1;
      setMatch(current => {
        if (current?.phase !== 'player') return current;
        const fallback = availableMoves(current.player)[0] === struggle;
        const move = fallback && slot === 0 ? struggle : current.player.moves[slot];
        return actInMatch(current, 'player', move.id);
      });
    }
    window.addEventListener('keydown', useShortcut);
    return () => window.removeEventListener('keydown', useShortcut);
  }, [phase]);

  function changeCreature(option: Creature) {
    setCreature(option);
    setSelectedSlot(0);
    setNotice('');
  }

  function equip(id: string) {
    const updated = { ...loadouts, [creature.id]: equipMove(equipped, selectedSlot, id) };
    setLoadouts(updated);
    saveLoadouts(updated);
    setNotice(`欄位 ${selectedSlot + 1}已裝備${creature.moves.find(move => move.id === id)!.name}。`);
  }

  function play() {
    focusCommands.current = true;
    setMatch(startMatch(creature, moves));
    setPanelOpen(false);
  }

  useLayoutEffect(() => {
    if (!focusCommands.current) return;
    focusCommands.current = false;
    commandHeading.current?.focus({ preventScroll: true });
  }, [match]);

  function back() {
    focusCommands.current = true;
    setMatch(undefined);
    setNotice('');
    setPanelOpen(true);
  }

  const status = phase === 'win' ? '練習戰勝利！' : phase === 'loss' ? '練習戰落敗。'
    : phase === 'rival' ? '對手正在準備出招…' : '選擇技能出招';
  const panelLabel = match ? '戰鬥紀錄' : '戰前背包';
  return <div className="duel-app">
    <header className="duel-top">
      <GameReturnLink />
      <h1>山溪精靈對戰</h1>
      <span className="duel-mode"><Icon name="spark" /> 單人練習</span>
      <button className="duel-panel-toggle" type="button" aria-controls="duel-panel" aria-expanded={panelOpen}
        onClick={() => setPanelOpen(open => !open)}>
        <Icon name={panelOpen ? 'back' : match ? 'book' : 'folder'} />
        {panelOpen ? '回戰場' : panelLabel}
      </button>
    </header>
    <main className="duel-layout" data-panel-open={panelOpen} data-preparing={!match}>
      <div className="duel-field" ref={field}>
        <Arena match={scene} preparing={!match} />
        <section className="duel-commands" aria-labelledby="duel-commands-title">
          <header>
            <h2 id="duel-commands-title" tabIndex={-1} ref={commandHeading}>{match ? '出招指令' : '已裝備技能'}</h2>
            <span>{match ? '鍵盤 1–4' : '選一個欄位，再從背包換招'}</span>
          </header>
          <div className="duel-slots">
            {(exhausted ? [struggle] : moves).map((move, index) => {
              const remaining = match && move !== struggle ? match.player.pp[move.id] : undefined;
              const unavailable = Boolean(match && (phase !== 'player' || remaining === 0));
              return <button type="button" key={index} aria-pressed={!match ? selectedSlot === index : undefined}
                data-element={move.element} aria-disabled={unavailable || undefined}
                aria-label={`${index + 1}，${move.name}${remaining === undefined ? '' : `，PP ${remaining}/${move.pp}`}`}
                title={move.description} onClick={() => {
                  if (match) setMatch(current => current ? actInMatch(current, 'player', move.id) : current);
                  else { setSelectedSlot(index); setNotice(''); }
                }}>
                <span className="duel-key">{index + 1}</span>
                <MoveInfo move={move} remaining={remaining ?? (match ? undefined : move.pp)} />
              </button>;
            })}
          </div>
          <p className="duel-battle-status" aria-live="polite" aria-atomic="true">
            {match ? `${match.log[0].text} ${status}` : notice}
          </p>
        </section>
      </div>
      {match ? <BattleLog match={match} rematch={play} back={back} /> :
        <Backpack creature={creature} selectedSlot={selectedSlot} equipped={equipped} changeCreature={changeCreature} equip={equip} start={play} />}
    </main>
  </div>;
}
