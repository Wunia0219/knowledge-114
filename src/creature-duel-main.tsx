import { mountPage } from './mountPage';
import { CreatureDuel } from './games/creature-duel/CreatureDuel';
import '../assets/css/theme.css';
import './styles/base.css';
import './styles/forest-game-frame.css';
import './games/creature-duel/duel.css';

mountPage(<CreatureDuel />);
