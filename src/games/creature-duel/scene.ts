import type { Pixi, Texture } from '../magic-workshop/scene-types';
import { creatureArt, creatures, type Match, type Side } from './rules';

const sides = ['player', 'rival'] as const;
const colors = { water: 0x45dafa, fire: 0xff9c4b, grass: 0xc2f277, neutral: 0xffeba4 };

export async function mountDuelScene(
  host: HTMLElement,
  signal: AbortSignal,
  readMatch: () => Match,
  onReady: (ready: boolean) => void,
) {
  const images = creatures.map(creature => {
    const image = new Image();
    image.src = creatureArt(creature, 'battle');
    return image;
  });
  const [pixi] = await Promise.all([
    import(/* @vite-ignore */ `${import.meta.env.BASE_URL}assets/vendor/pixi.esm.min.js`) as Promise<Pixi>,
    Promise.all(images.map(image => image.decode())),
  ]);
  signal.throwIfAborted();
  const app = new pixi.Application();
  await app.init({
    width: 1, height: 1, preference: 'webgl', backgroundAlpha: 0,
    autoStart: false, autoDensity: true, resolution: Math.min(window.devicePixelRatio || 1, 2),
  });
  const textures = new Map<string, Texture>();
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let observer: ResizeObserver | undefined;
  let contextLost = false;
  let render = () => {};
  const loseContext = () => { contextLost = true; app.stop(); onReady(false); };
  const restoreContext = () => { contextLost = false; syncMotion(); onReady(true); };
  const syncMotion = () => {
    if (contextLost) return;
    if (motion.matches) { app.stop(); render(); } else app.start();
  };
  const dispose = () => {
    observer?.disconnect();
    motion.removeEventListener('change', syncMotion);
    app.canvas.removeEventListener('webglcontextlost', loseContext);
    app.canvas.removeEventListener('webglcontextrestored', restoreContext);
    app.destroy({ removeView: true }, { children: true });
    for (const texture of textures.values()) texture.destroy(true);
  };

  try {
    signal.throwIfAborted();
    creatures.forEach((creature, index) => textures.set(creature.id, pixi.Texture.from(images[index])));
    const shadow = app.stage.addChild(new pixi.Graphics());
    const sprites = sides.map(() => {
      const sprite = app.stage.addChild(new pixi.Sprite(textures.values().next().value!));
      sprite.anchor.set(.5, 416 / 512);
      return sprite;
    });
    const effects = app.stage.addChild(new pixi.Graphics());
    let width = 1;
    let height = 1;
    let reactionStart = 0;
    let lastMoment = readMatch().moment;
    const draw = () => {
      const now = performance.now();
      const match = readMatch();
      if (match.moment !== lastMoment) {
        lastMoment = match.moment;
        reactionStart = now;
      }
      const moment = match.moment;
      const progress = !motion.matches && moment ? Math.min(1, (now - reactionStart) / 460) : 1;
      const pulse = Math.sin(Math.PI * progress);
      const portrait = width / height <= .8;
      const short = height <= 280;
      const widthRatio = portrait ? .89 : !short && width <= 540 ? .72 : .65;
      const size = Math.min(width * widthRatio, height * (short && !portrait ? 1.04 : 1.17));
      const groundRatios = portrait ? [.74, .65] : short ? [.89, .78] : [.86, .73];
      shadow.clear();
      effects.clear();
      sides.forEach((side: Side, index) => {
        const isPlayer = side === 'player';
        const direction = isPlayer ? 1 : -1;
        const fighter = match[side];
        const sprite = sprites[index];
        const scaleFactor = isPlayer ? 1 : .9;
        const sizeHere = size * scaleFactor;
        const x = width * (isPlayer ? .28 : .72);
        const ground = height * groundRatios[index];
        const attacker = moment?.side === side;
        const hit = moment?.move.kind === 'attack' && !attacker;
        const lunge = moment?.move.kind === 'attack' && attacker;
        const recoil = hit ? pulse * Math.cos(progress * 25) * 10 : 0;
        const active = fighter.hp > 0;
        const idle = motion.matches || !active ? 0 : Math.sin(now / 440 + index * 2) * sizeHere * .009;
        sprite.texture = textures.get(fighter.creature.id)!;
        sprite.scale.set(direction * sizeHere / 512, (sizeHere + idle) / 512);
        sprite.position.set(x + direction * ((lunge ? pulse * sizeHere * .09 : 0) + recoil), ground + (active ? 0 : sizeHere * .045));
        sprite.alpha = active ? 1 : .25;
        sprite.tint = hit && progress < .22 ? 0xffdab8 : 0xffffff;
        shadow.ellipse(x, ground, sizeHere * .19, sizeHere * .032).fill({ color: 0x102d29, alpha: active ? .32 : .12 });
        shadow.ellipse(x, ground, sizeHere * .13, sizeHere * .022).fill({ color: 0x102d29, alpha: .16 });
        if (fighter.guarded) effects.ellipse(x, ground - sizeHere * .045, sizeHere * .23, sizeHere * .075)
          .stroke({ color: 0xffeeae, alpha: .9, width: 2 });
        if (moment && progress < 1 && (hit || (attacker && moment.move.kind !== 'attack'))) {
          const center = ground - sizeHere * .23;
          const color = colors[moment.move.element];
          effects.circle(x, center, sizeHere * (.11 + .22 * progress)).stroke({ color, alpha: (1 - progress) * .9, width: 3 });
          for (let point = 0; point < 7; point++) {
            const angle = point * Math.PI * 2 / 7;
            const radius = sizeHere * (.08 + .24 * progress);
            effects.circle(x + Math.cos(angle) * radius, center + Math.sin(angle) * radius, 2 + (1 - progress) * 4)
              .fill({ color, alpha: 1 - progress });
          }
        }
      });
    };
    render = () => {
      if (contextLost || signal.aborted) return;
      draw();
      app.render();
    };
    function resize() {
      width = Math.max(1, host.clientWidth);
      height = Math.max(1, host.clientHeight);
      app.renderer.resize(width, height);
      render();
    }
    app.canvas.setAttribute('aria-hidden', 'true');
    app.canvas.addEventListener('webglcontextlost', loseContext);
    app.canvas.addEventListener('webglcontextrestored', restoreContext);
    host.append(app.canvas);
    observer = new ResizeObserver(resize);
    observer.observe(host);
    motion.addEventListener('change', syncMotion);
    app.ticker.maxFPS = 45;
    app.ticker.add(draw);
    resize();
    syncMotion();
    signal.addEventListener('abort', dispose, { once: true });
    onReady(true);
    return render;
  } catch (error) {
    dispose();
    throw error;
  }
}
