import { useEffect, useRef } from "react";
import { atlas } from "./Trim.tsx";

// Avoid large offscreen backing stores for long rankings and expanded panels.
export function Grain({ fabric = false }: { fabric?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let live = true;
    const observer = new ResizeObserver(() => {
      void atlas.then((tiles) => {
        const tile = tiles[fabric ? 2 : 0];
        if (!live || !tile || !el.clientWidth || !el.clientHeight) return;
        const ratio = Math.min(
          devicePixelRatio,
          2,
          1440 / Math.max(el.clientWidth, el.clientHeight),
        );
        el.width = Math.round(el.clientWidth * ratio);
        el.height = Math.round(el.clientHeight * ratio);
        const ctx = el.getContext("2d");
        const texture = ctx?.createPattern(tile, "repeat");
        if (!ctx || !texture) return;
        texture.setTransform(new DOMMatrix().scale(ratio * 0.52));
        ctx.fillStyle = texture;
        ctx.fillRect(0, 0, el.width, el.height);
      });
    });
    observer.observe(el);
    return () => {
      live = false;
      observer.disconnect();
    };
  }, [fabric]);
  return <canvas inert className="grain" ref={ref} />;
}
