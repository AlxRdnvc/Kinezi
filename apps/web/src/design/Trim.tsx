import { useEffect, useRef } from "react";
import sheet from "./materials.webp?inline";
import { bytes } from "./fonts.ts";

// Each band of the local atlas is a seamless 256px grain tile.
const atlas = (async () => {
  const source = await createImageBitmap(new Blob([bytes(sheet)], { type: "image/webp" }));
  const tiles = await Promise.all(
    [0, 1, 2].map((i) => createImageBitmap(source, 0, i * 256, 256, 256)),
  );
  source.close();
  return tiles;
})().catch(() => []);

// Draw a row of recessed studs and folds along the centre of the padded rail.
function tuft(ctx: CanvasRenderingContext2D, w: number, h: number, r: number, pad: number) {
  const mid = pad / 2,
    arc = r - mid;
  const dent = ctx.createRadialGradient(0, 0, 0, 0, 0, pad * 0.72);
  ["#000f", "#0c0200da", "#1b050294", "#16040051", "#ffd6990a", "#ffdfbb16", "#fff0"].forEach(
    (color, i) => {
      dent.addColorStop(i / 6, color);
    },
  );
  const crease = ctx.createLinearGradient(0, 0, pad * 0.74, 0);
  crease.addColorStop(0, "#0c0101");
  crease.addColorStop(0.65, "#07010066");
  crease.addColorStop(1, "#0c010000");
  const stud = (x: number, y: number, a: number) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(a);
    ctx.fillStyle = dent;
    ctx.fillRect(-pad, -mid, pad * 2, pad);
    for (let i = 0; i < 8; i++) {
      ctx.rotate(Math.PI / 4);
      const len = pad * (i % 2 ? 0.43 : 0.74);
      ctx.beginPath();
      ctx.moveTo(0, -1);
      ctx.quadraticCurveTo(len * 0.4, 1, len, 0);
      ctx.lineTo(0, 1.5);
      ctx.fillStyle = crease;
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(len * 0.25, 1);
      ctx.lineTo(len, 0);
      ctx.strokeStyle = "#ffe5ad42";
      ctx.lineWidth = 0.55;
      ctx.stroke();
    }
    ctx.fillStyle = "#140602";
    ctx.beginPath();
    ctx.arc(0, 0, pad * 0.079, 0, 2 * Math.PI);
    ctx.fill();
    ctx.fillStyle = "#ffbf53";
    ctx.beginPath();
    ctx.arc(-0.2, -0.4, pad * 0.04, 0, 2 * Math.PI);
    ctx.fill();
    ctx.restore();
  };
  for (const turn of [0, Math.PI]) {
    ctx.save();
    if (turn) ctx.translate(w, h);
    ctx.rotate(turn);
    const row = (length: number, draw: (v: number) => void) => {
      const count = Math.round(length / (pad * 1.22));
      for (let i = 0; i < count; i++) draw((i + 0.5) / count);
    };
    row(w - 2 * r, (v) => stud(r + v * (w - 2 * r), mid, 0));
    row(h - 2 * r, (v) => stud(mid, r + v * (h - 2 * r), Math.PI / 2));
    row((arc * Math.PI) / 2, (v) => {
      const a = (v * Math.PI) / 2;
      stud(r - arc * Math.sin(a), r - arc * Math.cos(a), -a);
    });
    ctx.restore();
  }
}

function paint(el: HTMLCanvasElement, tiles: ImageBitmap[]) {
  const ctx = el.getContext("2d");
  const w = el.clientWidth,
    h = el.clientHeight;
  if (!ctx || !w || !h || !el.parentElement) return;
  const style = getComputedStyle(el.parentElement);
  const token = (name: string) => style.getPropertyValue(`--${name}`).trim();
  const game = el.parentElement.classList.contains("rail");
  const d = Math.min(2, devicePixelRatio, 1600 / Math.max(w, h));
  el.width = Math.round(w * d);
  el.height = Math.round(h * d);
  ctx.scale(el.width / w, el.height / h);
  const extra = (w - el.parentElement.clientWidth) / 2;
  const edge = game ? parseFloat(style.paddingLeft) + extra : Math.min(58, w * 0.094, h * 0.144);
  const radius = game ? parseFloat(style.borderTopLeftRadius) + extra : Math.min(w * 0.35, h / 2);
  const ring = (inset: number) => {
    const path = new Path2D();
    path.roundRect(inset, inset, w - inset * 2, h - inset * 2, Math.max(1, radius - inset));
    return path;
  };
  const fill = (n: number, color: string | CanvasGradient) => {
    ctx.fillStyle = color;
    ctx.fill(ring(n));
  };
  const trim = (n: number, color: string | CanvasGradient, size: number) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = size;
    ctx.stroke(ring(n));
  };
  function grain(n: number, index: number, alpha: number) {
    const tile = tiles[index];
    if (!tile || !ctx) return;
    const pattern = ctx.createPattern(tile, "repeat");
    if (!pattern) return;
    pattern.setTransform(new DOMMatrix().scale(0.55));
    ctx.save();
    ctx.globalCompositeOperation = "soft-light";
    ctx.globalAlpha = alpha;
    ctx.fillStyle = pattern;
    ctx.fill(ring(n));
    ctx.restore();
  }
  const metal = ctx.createLinearGradient(0, 0, w, h * 0.34);
  ["#9c5728", "#ffdb8b", "#ae6827", "#fff0b6", "#bc7434", "#ffdf89", "#854417"].forEach((c, i) => {
    metal.addColorStop(i / 6, c);
  });
  const pad = edge * 0.71;
  fill(0, token("hide"));
  // The stepped bevel follows the perimeter even when the table changes aspect.
  const stops = [
    "#fff1d075",
    "#1d0a0790",
    "#381f1900",
    "#fff3de30",
    "#fff1ef2b",
    "#e0be9d18",
    "#16050418",
    "#0b010135",
    "#08000065",
    "#0a000088",
    "#080000ac",
    "#000c",
  ];
  stops.forEach((color, i) => {
    trim(((i + 0.5) * pad) / stops.length, color, pad / stops.length + 0.5);
  });
  if (!game) {
    ctx.save();
    ctx.clip(ring(0.6));
    tuft(ctx, w, h, radius, pad);
    ctx.restore();
  }
  grain(0, 0, 0.97);
  ctx.save();
  ctx.clip(ring(0.8));
  for (const side of [0, 1]) {
    ctx.save();
    if (side) {
      ctx.translate(w, h);
      ctx.rotate(Math.PI);
    }
    const seam = (x: number, y: number, a: number) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(a);
      ctx.fillStyle = "#080100e6";
      ctx.fillRect(-1.2, 0, 2.4, pad);
      ctx.fillStyle = "#ffdfb143";
      ctx.fillRect(1.1, 0, 0.8, pad);
      ctx.fillStyle = "#d0955799";
      for (let j = 2; j < pad; j += 3) {
        ctx.fillRect(-2.6, j, 0.65, 1.8);
        ctx.fillRect(2.4, j, 0.65, 1.8);
      }
      ctx.restore();
    };
    for (const x of [0.33, 0.67]) seam(w * x, 0, 0);
    for (const a of [Math.PI / 6, Math.PI / 3])
      seam(radius * (1 - Math.sin(a)), radius * (1 - Math.cos(a)), -a);
    seam(0, h / 2, -Math.PI / 2);
    ctx.restore();
  }
  ctx.restore();
  ctx.setLineDash([3, 1.6]);
  trim(pad * 0.82, "#e9ab65aa", 0.6);
  ctx.setLineDash([]);
  if (!game) {
    trim(0.7, metal, 1.4);
    ctx.setLineDash([3, 1.5]);
    trim(2.5, "#ffbe44", 0.85);
    trim(pad - 2, "#ffb829", 1);
    ctx.setLineDash([]);
  }
  fill(pad, token("wood"));
  if (!game) {
    const varnish = ctx.createLinearGradient(0, 0, w, h * 0.35);
    [
      "#1c070591",
      "#ec7d1666",
      "#ffce64c2",
      "#711d02a0",
      "#ffa728a8",
      "#572008b8",
      "#eba83b77",
    ].forEach((c, i) => {
      varnish.addColorStop(i / 6, c);
    });
    fill(pad, varnish);
    trim((edge + pad) / 2, varnish, 2);
    trim(pad + 2, "#21070680", 2);
    trim(edge - 2.5, "#fdb649", 1);
  }
  grain(pad, 1, 1);
  trim(pad + 0.4, "#120804", 1.4);
  trim(pad + 1.2, metal, 0.65);
  trim(edge - 1, metal, 1.8);
  const felt = ctx.createRadialGradient(
    w * 0.5,
    h * 0.32,
    0,
    w * 0.5,
    h * 0.4,
    Math.max(w * 0.56, h * 0.72),
  );
  felt.addColorStop(0, token("nap-light"));
  felt.addColorStop(0.55, token("nap"));
  felt.addColorStop(1, token("nap-dark"));
  fill(edge, felt);
  if (!game) {
    const spot = ctx.createRadialGradient(w * 0.5, h * 0.32, 0, w * 0.5, h * 0.32, w * 0.29);
    spot.addColorStop(0, "#d6ed5940");
    spot.addColorStop(0.4, "#a3c80014");
    spot.addColorStop(1, "#8cbe0000");
    fill(edge, spot);
  }
  grain(edge, 2, 0.85);
  for (let i = 0; i < 9; i++) trim(edge + i + 1, `rgba(0,0,0,${0.34 * Math.exp(-i * 0.28)})`, 1.25);
  if (!game) {
    trim(edge + 4, metal, 0.75);
    trim(edge + edge * 0.67, metal, 0.8);
    trim(edge + edge * 0.67 + 2.6, "#efbd6399", 0.6);
    for (const angle of [0, Math.PI]) {
      ctx.save();
      ctx.translate(w / 2, h / 2);
      ctx.rotate(angle);
      ctx.translate(0, edge - h / 2 + 5);
      ctx.fillStyle = "#ffce70";
      for (let i = -2; i <= 2; i++) {
        ctx.save();
        ctx.translate(0, edge * 0.44);
        ctx.rotate(i * 0.54);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(-1.65, -edge * 0.4);
        ctx.lineTo(0, -edge * 0.53);
        ctx.lineTo(1.65, -edge * 0.4);
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();
    }
  }
}

export function Trim() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let active = true;
    const draw = () =>
      void atlas.then((tiles) => {
        if (active) paint(el, tiles);
      });
    const size = new ResizeObserver(draw);
    size.observe(el);
    const theme = new MutationObserver(draw);
    theme.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    return () => {
      active = false;
      size.disconnect();
      theme.disconnect();
    };
  }, []);
  return <canvas ref={ref} className="upholstery" inert />;
}

export function Scrollwork() {
  return (
    <div className="scrollwork" aria-hidden="true">
      {[1, 2, 3, 4].map((i) => (
        <svg aria-hidden="true" key={i} viewBox="0 0 180 180" fill="currentColor">
          {[false, true].map((m) => (
            <g key={String(m)} transform={m ? "matrix(0 1 1 0 0 0)" : undefined}>
              <path
                fill="none"
                stroke="currentColor"
                strokeWidth="1.6"
                d="M0 54Q19 31 39 21C83-4 104 46 72 42C55 40 62 19 74 26M37 22Q77 2 134 22Q167 33 174 5"
              />
              <path d="M0 46Q18 21 34 13C54 6 63 16 75 11C57 10 46 0 33 7Q27 8 22 14Q37 1 11 3Q25 8 0 46M23 44C36 24 60 16 54 32Q50 39 44 34Q34 32 23 44M91 15Q108 -1 126 10Q111 5 106 12Q128 11 134 21M104 20Q114 32 130 26Q112 46 104 20M145 22Q156 4 170 11Q160 12 160 18M12 19Q11 10 0 6V31" />
            </g>
          ))}
        </svg>
      ))}
    </div>
  );
}
