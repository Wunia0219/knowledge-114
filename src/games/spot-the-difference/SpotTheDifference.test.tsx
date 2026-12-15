// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { SpotTheDifference } from './SpotTheDifference';
import { EXHIBIT_HISTORY_KEY } from './exhibit-deck';
import { levels, matchPoint, type DifferenceMask } from './levels';
import { COMPETITION_FEEDBACK_MS, COMPETITION_ROUND_MS, ROUND_FEEDBACK_MS,
  roundScore, standings, teamResult } from './rules';
import hitSound from './audio/case-dialogue-blip.mp3?inline';
import clearSound from './audio/case-confirm.mp3?inline';

const { mask } = vi.hoisted(() => ({
  mask: {
    width: 100, height: 100, areas: Uint32Array.of(9995, 1, 1, 1, 1, 1), labels: Uint8Array.from({ length: 10_000 }, (_, index) =>
      index >= 5010 && index <= 5090 && index % 20 === 10 ? (index - 5010) / 20 + 1 : 0),
  },
}));
vi.mock('./levels', async importOriginal => ({
  ...await importOriginal<typeof import('./levels')>(),
  loadMask: async () => mask,
}));
vi.mock('./scene', () => ({ mountExhibit: async () => undefined }));

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ drawImage: vi.fn() } as unknown as CanvasRenderingContext2D);
  const playing = new WeakSet<HTMLMediaElement>();
  vi.spyOn(HTMLMediaElement.prototype, 'paused', 'get').mockImplementation(function (this: HTMLMediaElement) {
    return !playing.has(this);
  });
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(async function (this: HTMLMediaElement) {
    playing.add(this);
    this.dispatchEvent(new Event('play'));
  });
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(function (this: HTMLMediaElement) {
    if (playing.delete(this)) this.dispatchEvent(new Event('pause'));
  });
  Object.defineProperty(HTMLImageElement.prototype, 'decode', { configurable: true, value: async () => undefined });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.useRealTimers();
  localStorage.clear();
  Reflect.deleteProperty(HTMLImageElement.prototype, 'decode');
  Reflect.deleteProperty(document, 'fullscreenElement');
  Reflect.deleteProperty(document, 'exitFullscreen');
});

async function click(name: string) {
  await act(async () => { fireEvent.click(screen.getByRole('button', { name })); });
}

function pick(panel: '左圖' | '右圖', x: number, y = 50) {
  const area = screen.getByRole('button', { name: `在${panel}找差異` });
  area.getBoundingClientRect = () => ({ x: 0, y: 0, left: 0, top: 0, width: 100, height: 100, right: 100, bottom: 100, toJSON() {} });
  fireEvent.click(area, { detail: 1, clientX: x, clientY: y });
}

it('單人模式忽略重複答案，對照圖同步標記，五處找齊後換一幅畫', async () => {
  const { container } = render(<SpotTheDifference levels={levels} />);
  await click('單人模式');
  const title = screen.getByRole('heading').textContent;
  expect(container.querySelector('.spot-round-timer')).toBeNull();
  expect(screen.getByRole('button', { name: '遊戲首頁' })).toBeTruthy();
  expect(screen.queryByRole('button', { name: '放大看' })).toBeNull();
  expect(screen.queryByText(/^(單人模式|左圖|右圖)$/)).toBeNull();
  const progress = screen.getByText('已找到 0／5 處差異');
  expect(progress.classList.contains('spot-visually-hidden')).toBe(true);
  expect(container.querySelector('.spot-title-row')?.children).toHaveLength(1);
  pick('左圖', 10, 0);
  expect(container.querySelector('.spot-float')).toBeNull();
  pick('左圖', 10);
  expect(progress.textContent).toBe('已找到 1／5 處差異');
  expect(container.querySelectorAll('.spot-match')).toHaveLength(2);
  pick('右圖', 10);
  expect(screen.getByText('這一處已經找到了。')).toBeTruthy();
  expect(progress.textContent).toBe('已找到 1／5 處差異');
  expect(container.querySelectorAll('.spot-match')).toHaveLength(2);
  for (const [index, x] of [30, 50, 70, 90].entries()) {
    pick('右圖', x);
    expect(progress.textContent).toBe(`已找到 ${index + 2}／5 處差異`);
  }
  expect(screen.getByText('五處都找到了！')).toBeTruthy();
  expect(container.querySelectorAll('.spot-match')).toHaveLength(10);
  for (const artwork of screen.getAllByRole('button', { name: /在[左右]圖找差異/ })) {
    expect(Array.from(artwork.querySelectorAll<HTMLElement>('.spot-match'), marker => marker.firstChild?.nodeValue))
      .toEqual(['1', '2', '3', '4', '5']);
  }
  await act(async () => { await vi.advanceTimersByTimeAsync(ROUND_FEEDBACK_MS); });
  expect(screen.getByRole('heading').textContent).not.toBe(title);
  expect(screen.getByText('已找到 0／5 處差異')).toBeTruthy();
  expect(container.querySelectorAll('.spot-match')).toHaveLength(0);
});

it('從單人切到競賽及重新載入後都接續抽題，競賽設定與交接不消耗題目', async () => {
  vi.spyOn(Math, 'random').mockReturnValue(0);
  const saved = () => localStorage.getItem(EXHIBIT_HISTORY_KEY);
  const first = render(<SpotTheDifference levels={levels} />);
  await click('單人模式');
  expect(screen.getByRole('heading', { name: levels[0].title })).toBeTruthy();
  const afterSolo = saved();
  await click('遊戲首頁');
  await click('競賽模式');
  await click('確認設定');
  expect(saved()).toBe(afterSolo);
  await click('第 1 組開始');
  expect(screen.getByRole('heading', { name: levels[1].title })).toBeTruthy();
  first.unmount();

  render(<SpotTheDifference levels={levels} />);
  await click('單人模式');
  expect(screen.getByRole('heading', { name: levels[2].title })).toBeTruthy();
});

it('畫作解碼失敗及離場取消載入都不消耗題目，成功重試才算看過', async () => {
  vi.spyOn(Math, 'random').mockReturnValue(0);
  let finishDecode!: () => void;
  const decode = vi.fn(async () => {})
    .mockImplementationOnce(() => new Promise<void>(resolve => { finishDecode = resolve; }))
    .mockResolvedValueOnce(undefined)
    .mockRejectedValueOnce(new Error('decode failed'));
  Object.defineProperty(HTMLImageElement.prototype, 'decode', { configurable: true, value: decode });
  render(<SpotTheDifference levels={levels} />);

  await click('單人模式');
  expect(screen.getByRole('heading', { name: '準備畫作' })).toBeTruthy();
  expect(screen.queryByRole('button', { name: '在左圖找差異' })).toBeNull();
  await click('遊戲首頁');
  await act(async () => { finishDecode(); });
  expect(localStorage.getItem(EXHIBIT_HISTORY_KEY)).toBeNull();

  await click('單人模式');
  expect(screen.getByRole('alert').textContent).toContain('這幅畫還沒出現');
  expect(localStorage.getItem(EXHIBIT_HISTORY_KEY)).toBeNull();
  await click('再試一次');
  expect(screen.getByRole('heading', { name: levels[0].title })).toBeTruthy();
  expect(JSON.parse(localStorage.getItem(EXHIBIT_HISTORY_KEY)!).recent).toEqual([levels[0].id]);
});

it('大廳嘗試播放音樂，模式切換保留播放進度與暫停狀態', async () => {
  const play = vi.mocked(HTMLMediaElement.prototype.play);
  play.mockRejectedValueOnce(new DOMException('Autoplay blocked', 'NotAllowedError'));
  const { container } = render(<SpotTheDifference levels={levels} />);
  const track = container.querySelector('audio')!;
  const musicCalls = () => play.mock.contexts.filter(player => player === track);
  expect(track.loop).toBe(true);
  expect(track.src).toMatch(/\/joyride\.mp3$/);
  expect(musicCalls()).toHaveLength(1);
  expect(screen.queryByRole('button', { name: '音樂' })).toBeNull();
  fireEvent.click(screen.getByRole('heading'));
  expect(track.paused).toBe(false);
  expect(musicCalls()).toHaveLength(2);
  track.currentTime = 42;

  await click('單人模式');
  expect(container.querySelector('audio')).toBe(track);
  const musicButton = screen.getByRole('button', { name: '音樂' });
  expect(musicButton.getAttribute('aria-pressed')).toBe('true');
  const playingIcon = musicButton.querySelector('path')?.getAttribute('d');
  expect(playingIcon).toBeTruthy();
  expect(track.currentTime).toBe(42);
  expect(musicCalls()).toHaveLength(2);
  await click('音樂');
  expect(musicButton.getAttribute('aria-pressed')).toBe('false');
  expect(musicButton.querySelector('path')?.getAttribute('d')).not.toBe(playingIcon);
  await click('遊戲首頁');
  await click('競賽模式');
  expect(track.paused).toBe(true);
  expect(track.currentTime).toBe(42);
  expect(musicCalls()).toHaveLength(2);

  await click('音樂');
  await click('確認設定');
  await click('第 1 組開始');
  expect(container.querySelector('audio')).toBe(track);
  expect(track.paused).toBe(false);
  expect(track.currentTime).toBe(42);
  expect(musicCalls()).toHaveLength(3);
});

it('音樂鍵控制找到和過關音效，點錯維持安靜，過關才降低背景樂', async () => {
  const { container } = render(<SpotTheDifference levels={levels} />);
  const track = container.querySelector('audio')!;
  const normalVolume = track.volume;
  const playingEffects = () => vi.mocked(HTMLMediaElement.prototype.play).mock.contexts
    .filter((player): player is HTMLAudioElement => player instanceof HTMLAudioElement && player !== track);
  const sourceOf = (player: HTMLAudioElement | undefined) => player?.getAttribute('src');
  const preloaded = [...container.querySelectorAll<HTMLAudioElement>('audio[data-spot-sound]')];
  expect(preloaded).toHaveLength(2);
  expect(preloaded.every(clip => /^data:audio\/mpeg;base64,[A-Za-z0-9+/]{1000}/.test(clip.src))).toBe(true);

  await click('單人模式');
  expect(playingEffects()).toHaveLength(0);
  pick('左圖', 10);
  const found = playingEffects().at(-1);
  expect(sourceOf(found)).toBe(hitSound);
  expect(found?.paused).toBe(false);
  await act(async () => { await vi.advanceTimersByTimeAsync(80); });
  expect(track.volume).toBe(normalVolume);
  const count = playingEffects().length;
  pick('右圖', 10);
  expect(playingEffects()).toHaveLength(count);

  await click('音樂');
  expect(track.paused).toBe(true);
  expect(found?.paused).toBe(true);
  pick('右圖', 30);
  pick('右圖', 30, 0);
  await click('遊戲首頁');
  await click('競賽模式');
  expect(playingEffects()).toHaveLength(count);
  expect(track.paused).toBe(true);

  await click('音樂');
  expect(track.paused).toBe(false);
  expect(playingEffects()).toHaveLength(count);
  await click('增加組數');
  await click('減少組數');
  expect(playingEffects()).toHaveLength(count);
  await click('確認設定');
  await click('第 1 組開始');
  pick('左圖', 10, 0);
  expect(playingEffects()).toHaveLength(count);
  expect(screen.getByText('−3 秒')).toBeTruthy();
  for (const x of [10, 30, 50, 70, 90]) pick('左圖', x);
  const cleared = playingEffects().at(-1)!;
  expect(sourceOf(cleared)).toBe(clearSound);
  await act(async () => { await vi.advanceTimersByTimeAsync(80); });
  expect(track.volume).toBeLessThan(normalVolume);
  fireEvent.ended(cleared);
  await act(async () => { await vi.advanceTimersByTimeAsync(180); });
  expect(track.volume).toBe(normalVolume);
});

it('全螢幕跟隨瀏覽器狀態且換關時維持', async () => {
  const { container } = render(<SpotTheDifference levels={levels} />);
  await click('單人模式');
  const shell = container.querySelector('.spot-game-shell')!;
  let active: Element | null = null;
  const change = (element: Element | null) => {
    active = element;
    document.dispatchEvent(new Event('fullscreenchange'));
  };
  Object.defineProperties(document, {
    fullscreenElement: { configurable: true, get: () => active },
    exitFullscreen: { configurable: true, value: async () => change(null) },
  });
  shell.requestFullscreen = vi.fn(async () => change(shell));

  await click('全螢幕');
  expect(screen.getByRole('button', { name: '退出全螢幕' })).toBeTruthy();
  for (const x of [10, 30, 50, 70, 90]) pick('左圖', x);
  await act(async () => { await vi.advanceTimersByTimeAsync(ROUND_FEEDBACK_MS); });
  await click('退出全螢幕');
  expect(screen.getByRole('button', { name: '全螢幕' })).toBeTruthy();
  expect(active).toBeNull();

  await click('全螢幕');
  await click('遊戲首頁');
  expect(screen.getByRole('button', { name: '退出全螢幕' })).toBeTruthy();
  expect(container.querySelector('.spot-game-shell')).toBe(active);
  await act(async () => { change(null); });
  expect(screen.queryByRole('button', { name: '退出全螢幕' })).toBeNull();
  await click('單人模式');
  shell.requestFullscreen = vi.fn().mockRejectedValue(new Error('fullscreen denied'));
  await click('全螢幕');
  expect(shell.hasAttribute('data-expanded')).toBe(true);
  fireEvent.keyDown(window, { key: 'Escape' });
  expect(shell.hasAttribute('data-expanded')).toBe(false);
  expect(screen.getByRole('button', { name: '全螢幕' })).toBeTruthy();
});

it('競賽按各組人數進行，從設定、組間交接到排名保留全螢幕', async () => {
  const { container } = render(<SpotTheDifference levels={levels} />);
  await click('競賽模式');
  const shell = container.querySelector('.spot-game-shell')!;
  await click('全螢幕');
  function expectExpanded() {
    expect(container.querySelector('.spot-game-shell')).toBe(shell);
    expect(shell.hasAttribute('data-expanded')).toBe(true);
    expect(screen.getByRole('button', { name: '退出全螢幕' })).toBeTruthy();
  }
  expectExpanded();
  fireEvent.change(screen.getByRole('spinbutton', { name: '第 1 組人數' }), { target: { value: '1' } });
  await click('減少第 2 組人數');
  await click('減少第 2 組人數');
  expect((screen.getByRole('spinbutton', { name: '第 2 組人數' }) as HTMLInputElement).value).toBe('2');
  await click('確認設定');
  expect(screen.getByRole('heading', { name: '第 1 組準備' })).toBeTruthy();
  expect(screen.queryByText('計分方式')).toBeNull();
  expect(container.querySelector('.spot-round-timer')).toBeNull();
  expectExpanded();
  await click('第 1 組開始');
  expectExpanded();
  const levelTitle = screen.getByRole('heading').textContent;
  expect(screen.getByRole('group', { name: '第 1 組' })).toBeTruthy();
  expect(screen.getByRole('group', { name: '第 1 位，共 1 位' }).textContent).toBe('第1/1位');
  expect(screen.getByRole('status', { name: '累積分數' }).textContent).toBe('0');
  expect(screen.queryByRole('button', { name: '放大看' })).toBeNull();
  expect(container.querySelector('.spot-round-timer')?.textContent).toBe('3:00');
  expect(screen.queryByText('剩餘時間')).toBeNull();
  await act(async () => { await vi.advanceTimersByTimeAsync(COMPETITION_ROUND_MS); });
  expect(screen.getByText('時間到！')).toBeTruthy();
  await act(async () => { await vi.advanceTimersByTimeAsync(COMPETITION_FEEDBACK_MS); });
  expect(screen.getByRole('heading', { name: '第 2 組準備' })).toBeTruthy();
  expectExpanded();
  const scores = screen.getByText('第 1 組成績').closest('summary')!;
  expect(scores.closest('details')?.open).toBe(false);
  expect(screen.getByRole('button', { name: '第 2 組開始' }).compareDocumentPosition(scores) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  fireEvent.click(scores);
  expect(scores.closest('details')?.open).toBe(true);
  expect(screen.getByText('0.0')).toBeTruthy();
  expect(container.querySelector('.spot-round-timer')).toBeNull();
  await click('第 2 組開始');
  const secondTitle = screen.getByRole('heading').textContent;
  expect(secondTitle).not.toBe(levelTitle);
  expect(screen.getByRole('group', { name: '第 2 組' })).toBeTruthy();
  expect(screen.getByRole('group', { name: '第 1 位，共 2 位' }).textContent).toBe('第1/2位');
  for (const x of [10, 30, 50, 70, 90]) pick('左圖', x);
  await act(async () => { await vi.advanceTimersByTimeAsync(COMPETITION_FEEDBACK_MS); });
  expect(screen.getByRole('group', { name: '第 2 組' })).toBeTruthy();
  expect([levelTitle, secondTitle]).not.toContain(screen.getByRole('heading').textContent);
  expect(screen.getByRole('group', { name: '第 2 位，共 2 位' }).textContent).toBe('第2/2位');
  expectExpanded();
  expect(screen.getByLabelText('累積分數').textContent).toBe('0');
  await act(async () => { await vi.advanceTimersByTimeAsync(15_000); });
  for (const x of [10, 30, 50, 70, 90]) pick('左圖', x);
  await act(async () => { await vi.advanceTimersByTimeAsync(COMPETITION_FEEDBACK_MS); });
  expect(screen.getByRole('heading', { name: '競賽結束' })).toBeTruthy();
  expectExpanded();
  expect(Array.from(container.querySelectorAll('summary strong'), el => el.textContent)).toEqual(['1672.5', '0.0']);
  expect(container.querySelector('summary')?.textContent).toContain('第 1 名第 2 組');
  await click('回到遊戲首頁');
  expect(screen.getByRole('button', { name: '單人模式' })).toBeTruthy();
  expectExpanded();
  await click('退出全螢幕');
  expect(shell.hasAttribute('data-expanded')).toBe(false);
});

it('組別翻頁保留已輸入的人數，超過目前組數的設定不影響確認', async () => {
  render(<SpotTheDifference levels={levels} />);
  await click('競賽模式');
  const groups = screen.getByRole('spinbutton', { name: '組數' });
  fireEvent.change(groups, { target: { value: '9' } });
  fireEvent.change(screen.getByRole('spinbutton', { name: '第 1 組人數' }), { target: { value: '3' } });
  fireEvent.change(screen.getByRole('textbox', { name: '第 1 組組名' }), { target: { value: '畫家隊' } });
  await click('下一頁組別');
  fireEvent.change(screen.getByRole('spinbutton', { name: '第 9 組人數' }), { target: { value: '0' } });
  expect((screen.getByRole('button', { name: '確認設定' }) as HTMLButtonElement).disabled).toBe(true);
  fireEvent.change(groups, { target: { value: '2' } });
  expect((screen.getByRole('spinbutton', { name: '第 1 組人數' }) as HTMLInputElement).value).toBe('3');
  expect((screen.getByRole('textbox', { name: '第 1 組組名' }) as HTMLInputElement).value).toBe('畫家隊');
  await click('確認設定');
  expect(screen.getByText('第 1 位先來，每人 3 分鐘。')).toBeTruthy();
});

it('限制組名五字，並在遊玩、交接和排行榜顯示組名', async () => {
  render(<SpotTheDifference levels={levels} />);
  await click('競賽模式');
  for (const group of [1, 2]) {
    fireEvent.change(screen.getByRole('spinbutton', { name: `第 ${group} 組人數` }), { target: { value: '1' } });
  }
  const name = screen.getByRole('textbox', { name: '第 1 組組名' });
  const submit = screen.getByRole<HTMLButtonElement>('button', { name: '確認設定' });
  fireEvent.change(name, { target: { value: '大耳狗觀察隊' } });
  expect(name.getAttribute('aria-invalid')).toBe('true');
  expect(submit.disabled).toBe(true);
  expect(screen.getByText('第 1 組的組名最多 5 個字。')).toBeTruthy();
  fireEvent.change(name, { target: { value: ' 大耳狗隊🎨 ' } });
  expect(submit.disabled).toBe(false);
  await click('確認設定');
  expect(screen.getByRole('heading', { name: '大耳狗隊🎨 準備' })).toBeTruthy();
  await click('大耳狗隊🎨 開始');
  expect(screen.getByRole('group', { name: '第 1 組，大耳狗隊🎨' }).textContent).toBe('大耳狗隊🎨');
  for (const x of [10, 30, 50, 70, 90]) pick('左圖', x);
  await act(async () => { await vi.advanceTimersByTimeAsync(COMPETITION_FEEDBACK_MS); });
  expect(screen.getByRole('heading', { name: '第 2 組準備' })).toBeTruthy();
  expect(screen.getByText('大耳狗隊🎨').closest('summary')).toBeTruthy();
  await click('第 2 組開始');
  await act(async () => { await vi.advanceTimersByTimeAsync(COMPETITION_ROUND_MS); });
  await act(async () => { await vi.advanceTimersByTimeAsync(COMPETITION_FEEDBACK_MS); });
  expect(screen.getByRole('heading', { name: '競賽結束' })).toBeTruthy();
  expect(screen.getByText('大耳狗隊🎨').closest('summary')?.textContent).toContain('第 1 名');
});

async function startOnePlayer() {
  render(<SpotTheDifference levels={levels} />);
  await click('競賽模式');
  fireEvent.change(screen.getByRole('spinbutton', { name: '組數' }), { target: { value: '1' } });
  fireEvent.change(screen.getByRole('spinbutton', { name: '第 1 組人數' }), { target: { value: '1' } });
  await click('確認設定');
  await click('第 1 組開始');
}

it('同一處跨圖不重複計分或扣秒，連續錯誤各扣三秒，最後一擊鎖定時間獎勵', async () => {
  await startOnePlayer();
  pick('左圖', 10);
  expect(screen.getByLabelText('累積分數').textContent).toBe('300');
  expect(screen.getByText('+300')).toBeTruthy();
  const first = document.querySelector('.spot-match');
  pick('右圖', 10);
  expect(document.querySelector('.spot-match')).not.toBe(first);
  expect(screen.getByLabelText('累積分數').textContent).toBe('300');
  expect(screen.getByText('3:00')).toBeTruthy();
  pick('左圖', 20, 0);
  pick('右圖', 20, 0);
  expect(screen.getByText('−3 秒')).toBeTruthy();
  expect(screen.getByText('2:54')).toBeTruthy();
  expect(screen.getByLabelText('累積分數').textContent).toBe('300');
  for (const x of [30, 50, 70]) pick('右圖', x);
  vi.setSystemTime(Date.now() + 10_010);
  pick('左圖', 90);
  pick('左圖', 20, 0);
  await act(async () => { await vi.advanceTimersByTimeAsync(1200); });
  expect(screen.getByText('2:44')).toBeTruthy();
  expect(screen.getByText('時間加分 +164')).toBeTruthy();
  expect(screen.getByLabelText('累積分數').textContent).toBe('1664');
  await act(async () => { await vi.advanceTimersByTimeAsync(COMPETITION_FEEDBACK_MS); });
  expect(screen.getByText('1664.0')).toBeTruthy();
});

it('點錯扣至零立即結算，保留答對分且不接受逾時點擊', async () => {
  await startOnePlayer();
  pick('左圖', 10);
  vi.setSystemTime(Date.now() + COMPETITION_ROUND_MS - 1500);
  pick('右圖', 20, 0);
  pick('右圖', 30);
  expect(screen.getByText('時間到！')).toBeTruthy();
  expect(screen.getByText('0:00')).toBeTruthy();
  expect(screen.getByText('300 分')).toBeTruthy();
  await act(async () => { await vi.advanceTimersByTimeAsync(COMPETITION_FEEDBACK_MS); });
  expect(screen.getByText('300.0')).toBeTruthy();
});

it('只在全對時加剩餘秒數，按組平均到小數第一位並列排名', () => {
  expect(roundScore(4, 180).total).toBe(1200);
  expect(roundScore(5, 180).total).toBe(1680);
  const results = standings([
    teamResult(1, [roundScore(4, 0)]),
    teamResult(2, [roundScore(5, 10), roundScore(5, 11), roundScore(5, 10)]),
    teamResult(3, [roundScore(5, 10), roundScore(5, 11), roundScore(5, 10)]),
  ]);
  expect(results.map(({ group, average, rank }) => [group, average, rank]))
    .toEqual([[2, 1510.3, 1], [3, 1510.3, 1], [1, 1200, 3]]);
});

it('分離相鄰答案，點在空白時只命中最近的像素', () => {
  const shape: DifferenceMask = { width: 5, height: 1, areas: Uint32Array.of(3, 1, 1), labels: Uint8Array.of(0, 1, 0, 2, 0) };
  expect(matchPoint(shape, { x: .5, y: .5 }, 0)).toBeUndefined();
  expect(matchPoint(shape, { x: .7, y: .5 }, 3)?.id).toBe(2);
  expect(matchPoint(shape, { x: .9, y: .5 }, 1)?.id).toBe(2);
});
