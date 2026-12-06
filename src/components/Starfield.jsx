import { useEffect, useRef } from 'react';
import styles from './Starfield.module.css';

// Same look as the 2023 site: 500 one-pixel white stars with a soft glow, scattered
// over the viewport, each fading 100% -> 50% -> 100% once a second at its own offset.
// Drawn in one <canvas> instead of 500 animated <div>s. Static when the visitor
// prefers reduced motion.
const STAR_COUNT = 500;
const TWINKLE_SECONDS = 1;
const MIN_OPACITY = 0.5;

/** A 1px star with a 2px glow, pre-rendered once (like `box-shadow: 0 0 2px white`). */
function makeStarSprite(dpr) {
  const size = Math.ceil(5 * dpr);
  const sprite = document.createElement('canvas');
  sprite.width = size;
  sprite.height = size;
  const ctx = sprite.getContext('2d');
  const center = size / 2;
  const glow = ctx.createRadialGradient(center, center, 0, center, center, center);
  glow.addColorStop(0, 'rgba(255,255,255,0.45)');
  glow.addColorStop(0.5, 'rgba(255,255,255,0.12)');
  glow.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = '#fff';
  ctx.fillRect(center - dpr / 2, center - dpr / 2, dpr, dpr);
  return sprite;
}

export default function Starfield() {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const stars = Array.from({ length: STAR_COUNT }, () => ({
      x: Math.random(),
      y: Math.random(),
      offset: Math.random() * TWINKLE_SECONDS,
    }));

    let width = 0;
    let height = 0;
    let dpr = 1;
    let sprite = null;
    let frame = 0;

    function draw(timeMs) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const half = sprite.width / 2;
      const animate = !reducedMotion.matches;
      for (const star of stars) {
        let alpha = 1;
        if (animate) {
          const phase = ((timeMs / 1000 + star.offset) / TWINKLE_SECONDS) * 2 * Math.PI;
          alpha = MIN_OPACITY + (1 - MIN_OPACITY) * (0.5 + 0.5 * Math.cos(phase));
        }
        ctx.globalAlpha = alpha;
        ctx.drawImage(sprite, Math.round(star.x * width * dpr - half), Math.round(star.y * height * dpr - half));
      }
      ctx.globalAlpha = 1;
    }

    function loop(timeMs) {
      draw(timeMs);
      frame = requestAnimationFrame(loop);
    }

    function start() {
      cancelAnimationFrame(frame);
      if (reducedMotion.matches) draw(0);
      else frame = requestAnimationFrame(loop);
    }

    function resize() {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      sprite = makeStarSprite(dpr);
      draw(performance.now());
    }

    resize();
    start();
    window.addEventListener('resize', resize);
    reducedMotion.addEventListener('change', start);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('resize', resize);
      reducedMotion.removeEventListener('change', start);
    };
  }, []);

  return <canvas ref={canvasRef} className={styles.starfield} aria-hidden="true" />;
}
