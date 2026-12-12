import { gameEntrances } from './gameEntrances';
import { scienceEntrances } from './scienceEntrances';

export interface Activity {
  path: string;
  title: string;
  description: string;
  cover?: { path: string; layout?: 'full-bleed' | 'corner' };
  textOnly?: boolean;
  keywords?: string;
}
export interface ActivityCategory { id: string; title: string; starName: string; description: string; items: Activity[] }

const [waterAcidBase, magicInk] = scienceEntrances;

// 僅活動頁使用；首頁不載入清單或教材／遊戲模組。
export const categories: ActivityCategory[] = [
  { id: 'science', title: '科學小實驗', starName: '觀察座', description: '從生活中的小問題出發，一起觀察、動手找答案。', items: [
    { ...waterAcidBase, description: '在模擬實驗裡滴入指示劑，觀察杯裡的顏色。' },
    { ...magicInk, description: '仔細看筆尖，找出把墨水帶到紙上的小球。', cover: { path: 'magic-ink/cover.webp', layout: 'full-bleed' } },
  ] },
  { id: 'games', title: '互動學習', starName: '冒險座', description: '從魔法練習到偵探推理，一起解開冒險中的挑戰。', items: gameEntrances },
];
