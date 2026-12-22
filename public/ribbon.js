// The artwork: two bundles of threads, one for you and one for the agent, weaving past each other.
const BUNDLES = [
  { from: [66, 84, 255], to: [150, 110, 255], side: 1 },
  { from: [30, 170, 255], to: [110, 255, 205], side: -1 },
];
const THREADS = 38;

export function ribbon(canvas) {
  const ctx = canvas.getContext('2d');
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let w = 0;
  let height = 0;
  let visible = true;
  let last = 0;

  function draw(ms) {
    const t = ms / 1000;
    ctx.clearRect(0, 0, w, height);
    ctx.globalCompositeOperation = 'lighter';
    for (const { from, to, side } of BUNDLES) {
      const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
      for (let i = 0; i < THREADS; i++) {
        const u = i / (THREADS - 1) - 0.5;
        const paint = ctx.createLinearGradient(0, 0, w, 0);
        const alpha = 0.2 + 0.6 * (1 - Math.abs(u) * 2) ** 1.5;
        paint.addColorStop(0, rgba(from, alpha));
        paint.addColorStop(1, rgba(to, alpha));
        ctx.strokeStyle = paint;
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        for (let x = 0; x <= w + 16; x += 16) {
          const p = x / w;
          const centre = height * (0.5 + side * 0.2 * Math.cos(p * 7 + t * 0.12));
          const spread = height * (0.05 + 0.4 * Math.abs(Math.sin(p * 4.2 + side * 0.7 + t * 0.09)));
          const y = centre + u * spread + Math.sin(p * 9 + u * 5 + t * 0.35) * height * 0.018;
          if (x) ctx.lineTo(x, y);
          else ctx.moveTo(x, y);
        }
        ctx.stroke();
      }
    }
  }
  function frame(ms) {
    if (!visible) return;
    if (ms - last > 32) {
      last = ms;
      draw(ms);
    }
    requestAnimationFrame(frame);
  }
  new ResizeObserver(() => {
    const scale = Math.min(devicePixelRatio || 1, 2);
    w = canvas.clientWidth;
    height = canvas.clientHeight;
    canvas.width = w * scale;
    canvas.height = height * scale;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    draw(last);
  }).observe(canvas);
  if (still) return;
  new IntersectionObserver(([e]) => {
    const was = visible;
    visible = e.isIntersecting;
    if (visible && !was) requestAnimationFrame(frame);
  }).observe(canvas);
  requestAnimationFrame(frame);
}
