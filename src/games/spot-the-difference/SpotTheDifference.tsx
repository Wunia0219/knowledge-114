import { useCallback, useState, type CSSProperties } from 'react';
import { gamesShelfHref } from '../../components/GameReturnLink';
import { Icon } from '../../components/Icon';
import { Competition, CompetitionSetup, type CompetitionPlan } from './Competition';
import { ExhibitBoard } from './ExhibitBoard';
import { art, levels } from './levels';
import { shuffleDeck } from './rules';
import './home.css';

const backgrounds = {
  '--spot-home-landscape': `url("${art}playful-gallery-v3.webp")`,
  '--spot-home-portrait': `url("${art}playful-gallery-portrait-v2.webp")`,
} as CSSProperties;

function Solo({ onReturn }: { onReturn(): void }) {
  const [state, setState] = useState(() => ({ deck: shuffleDeck(levels), index: 0 }));
  const next = useCallback(() => setState(current => {
    if (current.index + 1 < current.deck.length) return { ...current, index: current.index + 1 };
    return { deck: shuffleDeck(levels, current.deck[current.index]), index: 0 };
  }), []);
  const level = state.deck[state.index];
  return <ExhibitBoard key={level.id} level={level} onReturn={onReturn} onComplete={next} />;
}

type Screen = { kind: 'home' | 'solo' | 'setup' } | { kind: 'competition'; plan: CompetitionPlan };

export function SpotTheDifference() {
  const [screen, setScreen] = useState<Screen>({ kind: 'home' });
  const home = () => setScreen({ kind: 'home' });
  if (screen.kind === 'solo') return <Solo onReturn={home} />;
  if (screen.kind === 'setup') return <CompetitionSetup onReturn={home} onStart={plan => setScreen({ kind: 'competition', plan })} />;
  if (screen.kind === 'competition') return <Competition plan={screen.plan} onReturn={home} />;
  return <main className="spot-home" aria-labelledby="spot-title" style={backgrounds}>
    <a className="spot-home-back" href={gamesShelfHref} aria-label="返回遊戲選單">
      <Icon name="back" />
      <span>返回</span>
    </a>
    <div className="spot-home-menu">
      <h1 id="spot-title" className="spot-home-lockup" aria-label="大耳狗來找碴">
        <img className="spot-home-mascot" src={art + 'cinnamoroll-title-mascot-v2.webp'} alt=""
          width="1200" height="746" draggable={false} />
        <img className="spot-home-title" src={art + 'find-differences-lettering-v1.webp'} alt=""
          width="984" height="370" draggable={false} />
      </h1>
      <div className="spot-home-modes">
        <button type="button" className="spot-mode" onClick={() => setScreen({ kind: 'solo' })}>單人模式</button>
        <button type="button" className="spot-mode spot-mode-competition" onClick={() => setScreen({ kind: 'setup' })}>競賽模式</button>
      </div>
    </div>
  </main>;
}
