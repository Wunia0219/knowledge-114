import type { CSSProperties } from 'react';
import { gamesShelfHref } from '../../components/GameReturnLink';
import { Icon } from '../../components/Icon';
import './home.css';

const art = `${import.meta.env.BASE_URL}assets/images/spot-the-difference/`;
const backgrounds = {
  '--spot-home-landscape': `url("${art}playful-gallery-v3.webp")`,
  '--spot-home-portrait': `url("${art}playful-gallery-portrait-v2.webp")`,
} as CSSProperties;

export function SpotTheDifference() {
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
        <button type="button" className="spot-mode" aria-disabled="true">單人模式</button>
        <button type="button" className="spot-mode spot-mode-competition" aria-disabled="true">競賽模式</button>
      </div>
    </div>
  </main>;
}
