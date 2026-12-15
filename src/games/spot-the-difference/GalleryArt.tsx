import { gamesShelfHref } from '../../components/GameReturnLink';
import { Icon } from '../../components/Icon';
import mascot from '../../../assets/images/spot-the-difference/cinnamoroll-title-mascot-v2.webp';
import landscape from '../../../assets/images/spot-the-difference/playful-gallery-v3.webp';
import portrait from '../../../assets/images/spot-the-difference/playful-gallery-portrait-v2.webp';
import lettering from '../../../assets/images/spot-the-difference/find-differences-lettering-v1.webp';

export const musicSrc = `${import.meta.env.BASE_URL}assets/audio/spot-the-difference/joyride.mp3`;

export function GalleryBack() {
  return <a className="spot-paper-button spot-home-back" href={gamesShelfHref} aria-label="返回遊戲選單">
    <Icon name="back" /><span>返回</span>
  </a>;
}

export function Mascot({ loading = false }: { loading?: boolean }) {
  return <img className={loading ? 'spot-loading-mascot' : 'spot-home-mascot'} src={mascot}
    alt="" width="1200" height="746" draggable={false} />;
}

export function GalleryTitle() {
  return <h1 id="spot-title" className="spot-home-lockup" aria-label="大耳狗來找碴">
    <Mascot />
    <img className="spot-home-title" src={lettering} alt="" width="984" height="370" draggable={false} />
  </h1>;
}

// 和 CSS、標題共用 Vite 的版本網址，旋轉裝置也不必再下載背景。
export async function prepareGallery(signal: AbortSignal) {
  const images = [mascot, lettering, landscape, portrait].map(src => {
    const image = new Image();
    image.src = src;
    return image;
  });
  const stop = () => images.forEach(image => image.removeAttribute('src'));
  const timeout = window.setTimeout(stop, 60000);
  signal.addEventListener('abort', stop, { once: true });
  try {
    await Promise.all(images.map(image => image.decode()));
    signal.throwIfAborted();
  } catch (error) {
    stop();
    throw error;
  } finally {
    window.clearTimeout(timeout);
    signal.removeEventListener('abort', stop);
  }
}
