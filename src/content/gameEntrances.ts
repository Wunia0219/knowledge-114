import type { Activity } from './navigation.ts';

export const gameEntrances: (Activity & { lobbyPreview?: string })[] = [
  { path: 'creature-duel', title: '山溪精靈對戰', description: '從大廳挑選出戰精靈、編輯技能，再到溪畔挑戰森盾甲獸。', cover: { path: 'creature-duel/creek-arena-v1.webp', layout: 'full-bleed' }, keywords: '背包 Boss 競技 滴羽鳥 炭咩咩 芽甲獸 回合制' },
  { path: 'spot-the-difference', title: '大耳狗來找碴', description: '對照兩幅名畫，找出藏在畫裡的五處差異。', cover: { path: 'site/lobby-spot-the-difference-preview-v1.webp' }, lobbyPreview: 'spot-the-difference-preview-v1.webp' },
  { path: 'magic-workshop', title: '魔法工坊', description: '把魔力液倒來倒去，你能量出剛好的份量嗎？', cover: { path: 'site/workshop-activity-v1.webp', layout: 'corner' }, lobbyPreview: 'magic-workshop-preview-v5.webp' },
  { path: 'side-scroller', title: '魔法禁書庫', description: '幫米洛切換紅藍燈，跳過浮空的小路。', lobbyPreview: 'side-scroller-preview-v1.webp' },
  { path: 'detective-golden-owl', title: '黃金貓頭鷹雕像失竊事件', description: '觀察現場、比對證詞，找回失竊的雕像。', cover: { path: 'detective/golden-owl/golden_owl.webp' }, keywords: '偵探事件簿 線索座 推理', lobbyPreview: 'detective-golden-owl-preview-v4.webp' },
];
