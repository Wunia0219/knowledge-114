import type { Activity } from './navigation';

export const scienceEntrances: (Activity & { lobbyPreview: string })[] = [
  { path: 'water-acid-base', title: '水與酸鹼的微觀奧秘', lobbyPreview: 'water-acid-base-preview-v1.webp',
    description: '在模擬實驗裡滴入指示劑，觀察杯裡的顏色。' },
  { path: 'magic-ink', title: '神奇的墨水！原子筆的科學', lobbyPreview: 'magic-ink-preview-v1.webp',
    description: '仔細看筆尖，找出把墨水帶到紙上的小球。', cover: { path: 'magic-ink/cover.webp', layout: 'full-bleed' } },
];
