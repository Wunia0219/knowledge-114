import type { Pixi, Texture } from '../magic-workshop/scene-types';
import { creatureArt, type Match } from './rules';

const sides = ['player', 'rival'] as const;
const colors = { water: 0x45dafa, fire: 0xff9c4b, grass: 0xc2f277, neutral: 0xffeba4 };

export async function mountDuelScene(
  host: HTMLElement,
  signal: AbortSignal,
  readMatch: () => Match,
  onReady: (ready: boolean) => void,
) {
  const { player, rival } = readMatch();
  const lineup = player.creature.id === rival.creature.id ? [player.creature] : [player.creature, rival.creature];
  const images = lineup.map(creature => {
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
    lineup.forEach((creature, index) => textures.set(creature.id, pixi.Texture.from(images[index])));
    const shadow = app.stage.addChild(new pixi.Graphics());
    const sprites = sides.map(() => {
      const sprite = app.stage.addChild(new pixi.Sprite(textures.values().next().value!));
      sprite.anchor.set(.5, 416 / 512);
      return sprite;
    });
    const effects = app.stage.addChild(new pixi.Graphics());
    let width = 1;
    let size = 1;
    let ground = 1;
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
      shadow.clear();
      effects.clear();
      sides.forEach((side, index) => {
        const isPlayer = side === 'player';
        const direction = isPlayer ? 1 : -1;
        const fighter = match[side];
        const sprite = sprites[index];
        const x = width * (isPlayer ? .28 : .72);
        const attacker = moment?.side === side;
        const hit = moment?.move.kind === 'attack' && !attacker;
        const lunge = moment?.move.kind === 'attack' && attacker;
        const recoil = hit ? pulse * Math.cos(progress * 25) * 10 : 0;
        const active = fighter.hp > 0;
        const idle = motion.matches || !active ? 0 : Math.sin(now / 440) * size * .009;
        sprite.texture = textures.get(fighter.creature.id)!;
        sprite.scale.set(direction * size / 512, (size + idle) / 512);
        sprite.position.set(x + direction * ((lunge ? pulse * size * .09 : 0) + recoil), ground);
        sprite.alpha = active ? 1 : .25;
        sprite.tint = hit && progress < .22 ? 0xffdab8 : 0xffffff;
        shadow.ellipse(x, ground, size * .19, size * .032).fill({ color: 0x102d29, alpha: active ? .32 : .12 });
        shadow.ellipse(x, ground, size * .13, size * .022).fill({ color: 0x102d29, alpha: .16 });
        if (fighter.guarded) effects.ellipse(x, ground - size * .045, size * .23, size * .075)
          .stroke({ color: 0xffeeae, alpha: .9, width: 2 });
        if (moment && progress < 1 && (hit || (attacker && moment.move.kind !== 'attack'))) {
          const center = ground - size * .23;
          const color = colors[moment.move.element];
          effects.circle(x, center, size * (.11 + .22 * progress)).stroke({ color, alpha: (1 - progress) * .9, width: 3 });
          for (let point = 0; point < 7; point++) {
            const angle = point * Math.PI * 2 / 7;
            const radius = size * (.08 + .24 * progress);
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
      const height = Math.max(1, host.clientHeight);
      const layout = getComputedStyle(host);
      size = Math.min(width * Number(layout.getPropertyValue('--duel-width-ratio')),
        height * Number(layout.getPropertyValue('--duel-height-ratio')));
      ground = height * Number(layout.getPropertyValue('--duel-ground'));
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
