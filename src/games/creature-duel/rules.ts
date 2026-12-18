export type Element = 'water' | 'fire' | 'grass' | 'neutral';
type Affinity = Exclude<Element, 'neutral'>;
export type Side = 'player' | 'rival';
export type Move = {
  id: string;
  name: string;
  element: Element;
  pp: number;
  description: string;
} & ({ kind: 'attack'; power: number } | { kind: 'guard' } | { kind: 'heal'; amount: number });

export type Creature = {
  id: string;
  name: string;
  element: Affinity;
  hp: number;
  moves: Move[];
};

export const elementNames: Record<Element, string> = { water: '水', fire: '火', grass: '草', neutral: '一般' };
const strengths: Record<Affinity, Affinity> = { water: 'fire', fire: 'grass', grass: 'water' };
export const assetRoot = import.meta.env.BASE_URL + 'assets/images/creature-duel/';
export const creatureArt = (creature: Creature, kind: 'battle' | 'portrait') => assetRoot + creature.id + '-' + kind + '-v1.webp';

const attack = (id: string, name: string, element: Element, power: number, pp: number, description: string): Move =>
  ({ id, name, element, power, pp, description, kind: 'attack' });

const jab = attack('jab', '衝撞', 'neutral', 16, 12, '穩定的無屬性攻擊。');
const guard: Move = { id: 'guard', name: '固守', element: 'neutral', pp: 3, description: '下次所受傷害減半。', kind: 'guard' };
const heal: Move = { id: 'heal', name: '喘息', element: 'neutral', pp: 2, description: '恢復最多 22 點體力。', kind: 'heal', amount: 22 };
export const struggle = attack('struggle', '奮力一擊', 'neutral', 12, Infinity, '技能用盡時仍可出招。');

export const creatures: Creature[] = [
  { id: 'dripwing', name: '滴羽鳥', element: 'water', hp: 96, moves: [
    attack('ripple', '波紋拍擊', 'water', 19, 8, '拍出一圈水波。'),
    jab,
    attack('torrent', '溪流飛羽', 'water', 29, 3, '挾著水流甩出重擊。'),
    guard,
    attack('water-jet', '水珠彈', 'water', 14, 12, '用水滴連續施壓。'),
    heal,
  ] },
  { id: 'emberlamb', name: '炭咩咩', element: 'fire', hp: 101, moves: [
    attack('ember', '暖角火星', 'fire', 20, 8, '從小羊角迸出火星。'),
    jab,
    attack('cinder', '炭輪猛撞', 'fire', 30, 3, '裹著炭火向前猛撞。'),
    guard,
    attack('ash', '飛燼', 'fire', 15, 12, '吹出一陣細碎火燼。'),
    heal,
  ] },
  { id: 'sproutshell', name: '芽甲獸', element: 'grass', hp: 108, moves: [
    attack('sprout', '嫩芽抽擊', 'grass', 18, 8, '揮動尾巴上的嫩芽。'),
    jab,
    attack('fern', '捲蕨突襲', 'grass', 28, 3, '彈開捲尾，打出重擊。'),
    guard,
    attack('seed', '種籽飛彈', 'grass', 14, 12, '甩出攢在殼上的種籽。'),
    heal,
  ] },
];

export const forestBoss: Creature = {
  id: 'forestshield', name: '森盾甲獸', element: 'grass', hp: 136, moves: [
    attack('root-sweep', '根鬚橫掃', 'grass', 8, 12, '掃出纏地的根鬚。'),
    attack('bark-bash', '森甲撞擊', 'neutral', 8, 12, '用厚重的甲殼撞擊。'),
    attack('forest-quake', '森盾震地', 'grass', 12, 2, '將力道灌入腳下，引發震動。'),
    guard,
  ],
};

export type Loadouts = Record<string, string[]>;
const loadoutKey = 'knowledge-114:creature-duel:loadouts';
const starterKey = 'knowledge-114:creature-duel:starter';
export const defaultMoves = (creature: Creature) => creature.moves.slice(0, 4);

export function readStarter(): Creature {
  try {
    const id = window.localStorage.getItem(starterKey);
    return creatures.find(creature => creature.id === id) ?? creatures[0];
  } catch {
    return creatures[0];
  }
}

export function saveStarter(creature: Creature) {
  try { window.localStorage.setItem(starterKey, creature.id); } catch { /* 可在本頁選擇出戰精靈 */ }
}

export function readLoadouts(): Loadouts {
  let saved: unknown;
  try { saved = JSON.parse(window.localStorage.getItem(loadoutKey) ?? 'null'); } catch { /* 使用預設配招 */ }
  const loadouts: Loadouts = {};
  for (const creature of creatures) {
    const ids: unknown = saved && typeof saved === 'object' ? (saved as Record<string, unknown>)[creature.id] : undefined;
    loadouts[creature.id] = Array.isArray(ids) && ids.length === 4 && new Set(ids).size === 4 &&
      ids.every(id => creature.moves.some(move => move.id === id)) ? ids : defaultMoves(creature).map(move => move.id);
  }
  return loadouts;
}

export function saveLoadouts(loadouts: Loadouts) {
  try { window.localStorage.setItem(loadoutKey, JSON.stringify(loadouts)); } catch { /* 裝置仍可在本頁配招 */ }
}

export function equipMove(ids: string[], slot: number, id: string) {
  const equipped = [...ids];
  const previousSlot = equipped.indexOf(id);
  if (previousSlot !== -1) equipped[previousSlot] = equipped[slot];
  equipped[slot] = id;
  return equipped;
}

export function rivalFor(creature: Creature) {
  return creatures.find(rival => rival.element === strengths[creature.element])!;
}

export function effectiveness(attackElement: Element, target: Affinity) {
  if (attackElement === 'neutral') return 1;
  if (strengths[attackElement] === target) return 1.5;
  return strengths[target] === attackElement ? .75 : 1;
}

type Fighter = { creature: Creature; hp: number; guarded: boolean; moves: Move[]; pp: Record<string, number> };
export type Moment = { id: number; side: Side; move: Move; amount: number };
export type Match = {
  player: Fighter;
  rival: Fighter;
  turn: number;
  phase: Side | 'win' | 'loss';
  log: { id: number; text: string }[];
  moment?: Moment;
};

function fighter(creature: Creature, moves: Move[]): Fighter {
  return { creature, hp: creature.hp, guarded: false, moves, pp: Object.fromEntries(moves.map(move => [move.id, move.pp])) };
}

export function startMatch(creature: Creature, moves: Move[], rival: Creature): Match {
  return {
    player: fighter(creature, moves), rival: fighter(rival, defaultMoves(rival)),
    turn: 1, phase: 'player', log: [{ id: 0, text: `${creature.name}和${rival.name}登場了！` }],
  };
}

export function availableMoves(combatant: Fighter) {
  const available = combatant.moves.filter(move => combatant.pp[move.id] > 0);
  return available.length ? available : [struggle];
}

export function actInMatch(match: Match, side: Side, requested: string): Match {
  if (match.phase !== side) return match;
  const source = match[side];
  const opponent = side === 'player' ? 'rival' : 'player';
  const target = match[opponent];
  const move = availableMoves(source).find(candidate => candidate.id === requested);
  if (!move) return match;

  const nextSource = { ...source, pp: { ...source.pp } };
  const nextTarget = { ...target };
  if (move !== struggle) nextSource.pp[move.id]--;
  const used = `${source.creature.name}使出${move.name}`;
  let text: string;
  let amount = 0;
  if (move.kind === 'guard') {
    nextSource.guarded = true;
    text = used + '，準備擋下下一擊。';
  } else if (move.kind === 'heal') {
    amount = Math.min(move.amount, source.creature.hp - source.hp);
    nextSource.hp += amount;
    text = used + (amount ? `，恢復 ${amount} 點體力。` : '，體力已滿。');
  } else {
    const multiplier = effectiveness(move.element, target.creature.element);
    const damage = Math.round(move.power * multiplier * (target.guarded ? .5 : 1));
    amount = Math.min(damage, target.hp);
    nextTarget.hp -= amount;
    nextTarget.guarded = false;
    const note = target.guarded ? '，防守讓傷害減半' : multiplier > 1 ? '，屬性克制' : multiplier < 1 ? '，屬性遭抵抗' : '';
    text = `${used}，造成 ${amount} 點傷害${note}。`;
  }

  const phase = nextTarget.hp === 0 ? (side === 'player' ? 'win' : 'loss') : opponent;
  const id = match.log[0].id + 1;
  return {
    ...match, [side]: nextSource, [opponent]: nextTarget, phase,
    turn: side === 'rival' && phase === 'player' ? match.turn + 1 : match.turn,
    log: [{ id, text }, ...match.log].slice(0, 14), moment: { id, side, move, amount },
  };
}

export function rivalMove(match: Match) {
  const options = availableMoves(match.rival);
  const defensive = options.find(move => move.kind === 'guard');
  if (defensive && match.turn % 3 === 0 && !match.rival.guarded && match.rival.hp >= 36) return defensive;
  const score = (move: Move) => move.kind === 'attack' ? move.power * effectiveness(move.element, match.player.creature.element) : 0;
  return options.reduce((best, move) => score(move) > score(best) ? move : best);
}
