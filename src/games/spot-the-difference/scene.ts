import type { App, Pixi, Texture } from '../magic-workshop/scene-types';

export async function mountExhibit(
  host: HTMLElement,
  paintings: readonly HTMLImageElement[],
  signal: AbortSignal,
  onReady: (ready: boolean) => void,
) {
  // The same decoded images remain available if the renderer cannot start.
  const [pixi] = await Promise.all([
    import(/* @vite-ignore */ `${import.meta.env.BASE_URL}assets/vendor/pixi.esm.min.js`) as Promise<Pixi>,
    ...paintings.map(painting => painting.decode()),
  ]);
  signal.throwIfAborted();

  const app: App = new pixi.Application();
  await app.init({
    width: 1, height: 1, preference: 'webgl', backgroundAlpha: 0,
    autoStart: false, autoDensity: true, resolution: Math.min(window.devicePixelRatio || 1, 2),
  });
  const textures: Texture[] = [];
  let observer: ResizeObserver | undefined;
  let contextLost = false;
  const dispose = () => {
    observer?.disconnect();
    app.canvas.removeEventListener('webglcontextlost', showFallback);
    app.canvas.removeEventListener('webglcontextrestored', restoreContext);
    app.destroy({ removeView: true }, { children: true });
    for (const texture of textures) texture.destroy(true);
  };
  function showFallback() {
    contextLost = true;
    onReady(false);
  }
  function restoreContext() {
    contextLost = false;
    render();
  }
  const sprites: ReturnType<typeof app.stage.addChild>[] = [];
  function render() {
    const viewport = host.getBoundingClientRect();
    if (contextLost || !viewport.width || !viewport.height) return;
    app.renderer.resize(viewport.width, viewport.height);
    paintings.forEach((painting, index) => {
      const box = painting.getBoundingClientRect();
      const sprite = sprites[index];
      sprite.position.set(box.left - viewport.left, box.top - viewport.top);
      sprite.width = box.width;
      sprite.height = box.height;
    });
    app.render();
    onReady(true);
  }

  try {
    signal.throwIfAborted();
    for (const painting of paintings) {
      const texture = pixi.Texture.from(painting);
      textures.push(texture);
      sprites.push(app.stage.addChild(new pixi.Sprite(texture)));
    }
    app.canvas.setAttribute('aria-hidden', 'true');
    app.canvas.addEventListener('webglcontextlost', showFallback);
    app.canvas.addEventListener('webglcontextrestored', restoreContext);
    host.append(app.canvas);
    render();
    observer = new ResizeObserver(render);
    observer.observe(host);
    signal.addEventListener('abort', dispose, { once: true });
  } catch (error) {
    dispose();
    throw error;
  }
}
