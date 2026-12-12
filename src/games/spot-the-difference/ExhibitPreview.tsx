import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { Icon } from '../../components/Icon';
import { mountExhibit } from './scene';
import './gallery.css';

const painting = {
  title: '蒙娜麗莎',
  width: 632,
  height: 853,
  sides: [
    { label: '左圖', file: 'mona-lisa-left-v1.webp' },
    { label: '右圖', file: 'mona-lisa-right-v1.webp' },
  ],
};
const artworkUrl = (file: string) => `${import.meta.env.BASE_URL}assets/images/spot-the-difference/${file}`;
const galleryWall = artworkUrl('exhibition-wall-v1.webp');

// The display frame is retained here for the mode screens once their flow is defined.
export function ExhibitPreview({ onReturn }: { onReturn: () => void }) {
  const stage = useRef<HTMLDivElement>(null);
  const detail = useRef<HTMLDialogElement>(null);
  const [canvasReady, setCanvasReady] = useState(false);
  const [side, setSide] = useState(0);
  const [broken, setBroken] = useState(false);

  useEffect(() => {
    const host = stage.current;
    const canvas = host?.querySelector<HTMLDivElement>('.spot-exhibit-canvas');
    if (!host || !canvas) return;
    const controller = new AbortController();
    void mountExhibit(canvas, Array.from(host.querySelectorAll('img')), controller.signal, setCanvasReady)
      .catch(() => { if (!controller.signal.aborted) setCanvasReady(false); });
    return () => controller.abort();
  }, []);

  return <main className="spot-gallery spot-gallery-room"
    style={{ '--spot-wall-image': `url("${galleryWall}")` } as CSSProperties}
    aria-labelledby="spot-title">
    <header className="spot-toolbar">
      <button type="button" className="spot-control" onClick={onReturn}>
        <Icon name="back" />遊戲首頁
      </button>
    </header>
    <div className="spot-heading">
      <div className="spot-heading-line"><Icon name="spark" />名畫展間<Icon name="spark" /></div>
      <h1 id="spot-title">大耳狗來找碴</h1>
    </div>

    <div className="spot-wall" ref={stage} data-renderer={canvasReady ? 'pixi' : 'image'}>
      <div className="spot-pair" role="group" aria-label={`《${painting.title}》左右比對`}>
        {painting.sides.map(({ label, file }) => <figure key={file}>
          <div className="spot-frame">
            <img src={artworkUrl(file)} width={painting.width} height={painting.height}
              alt={`${label}的大耳狗《${painting.title}》`} onError={() => setBroken(true)} draggable={false} />
          </div>
          <figcaption>{label}</figcaption>
        </figure>)}
      </div>
      <div className="spot-exhibit-canvas" aria-hidden="true" />
      {broken && <p className="spot-art-error" role="alert">畫作載入失敗，請重新整理頁面。</p>}
    </div>

    <footer className="spot-footer">
      <div className="spot-plaque">
        <div className="spot-plaque-title">{painting.title}</div>
        <div className="spot-target"><span aria-hidden="true"><i /><i /><i /><i /><i /></span>目標 5 處</div>
      </div>
      <button type="button" className="spot-control spot-zoom" disabled={broken} onClick={() => {
        setSide(0);
        detail.current?.showModal();
      }}>
        <Icon name="search" />放大看
      </button>
    </footer>

    <dialog ref={detail} className="spot-dialog spot-detail" aria-labelledby="spot-detail-title">
      <header>
        <h2 id="spot-detail-title">{painting.title}</h2>
        <form method="dialog"><button type="submit" className="spot-control">關閉</button></form>
      </header>
      <img src={artworkUrl(painting.sides[side].file)} alt={`放大的${painting.sides[side].label}`}
        width={painting.width} height={painting.height} />
      <div className="spot-compare" role="group" aria-label="切換畫作">
        {painting.sides.map(({ label }, index) =>
          <button key={label} type="button" className="spot-control" aria-pressed={side === index}
            onClick={() => setSide(index)}>{label}</button>)}
      </div>
    </dialog>
  </main>;
}
