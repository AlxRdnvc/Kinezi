import { member, PHOTO_SIZE } from "@kinezi/protocol/identity";
import { UserRound } from "lucide-react";
import { useLayoutEffect, useRef, useState } from "react";
import { sr } from "../i18n/sr.ts";

function draw(canvas: HTMLCanvasElement, id: number) {
  const c = canvas.getContext("2d");
  if (!c) return;
  const style = id % 6;
  const tone = Math.floor(id / 6) % 6;
  const variation = Math.floor(id / 36);
  const skin =
    ["#ffdab7", "#e9ad78", "#c58860", "#995e42", "#703d30", "#482c25"][tone] ?? "#cd8660";
  const hair =
    ["#241e29", "#62382a", "#dea856", "#a84729", "#ded9d3", "#53395d"][
      (variation + tone + style) % 6
    ] ?? "#241e29";
  const hue = (id * 137) % 360;
  c.setTransform(PHOTO_SIZE / 100, 0, 0, PHOTO_SIZE / 100, 0, 0);
  const backdrop = c.createRadialGradient(46, 38, 8, 50, 48, 58);
  backdrop.addColorStop(0, `hsl(${hue} 42% 66%)`);
  backdrop.addColorStop(1, `hsl(${hue} 55% 17%)`);
  c.fillStyle = backdrop;
  c.fillRect(0, 0, 100, 100);
  function oval(x: number, y: number, w: number, h: number, color: string) {
    const ctx = c;
    if (!ctx) return;
    ctx.beginPath();
    ctx.ellipse(x, y, w, h, 0, 0, 2 * Math.PI);
    ctx.fillStyle = color;
    ctx.fill();
  }
  const ink = "#281d27";
  if (style === 2 || style === 5) oval(50, 53, 35, 46, hair);
  if (style === 3)
    for (let i = 0; i < 12; i++)
      oval(50 + 24 * Math.cos(i * 0.53), 32 + 18 * Math.sin(i * 0.53), 13, 14, hair);
  if (style === 4) oval(50, 16, 18, 15, hair);
  oval(50, 107, 44, 28, `hsl(${(hue + 53) % 360} 43% 33%)`);
  oval(50, 76, 10, 12, skin);
  for (const x of [25, 75]) oval(x, 50, 6, 9, skin);
  oval(50, 47, 25, 31, skin);
  if (style === 1 || style === 4 || style === 5) {
    oval(50, 25, 26, 15, hair);
    oval(31, 32, 8, 14, hair);
    oval(70, 33, 7, 13, hair);
  } else if (style === 2) {
    for (const side of [-1, 1]) {
      c.save();
      c.translate(50 + side * 15, 27);
      c.rotate(side * 0.7);
      oval(0, 0, 21, 8, hair);
      c.restore();
    }
  }
  if (variation % 3 === 1) {
    c.fillStyle = hair;
    c.fill(new Path2D("M25 51 Q32 66 41 61 Q50 57 59 61 Q68 66 75 51 Q73 80 50 80 Q27 80 25 51"));
  }
  for (const x of [39, 61]) {
    oval(x, 44, 6, 1.5, hair);
    oval(x, 50, 3, 4, ink);
    oval(x + 1, 49, 1, 1, "white");
  }
  c.lineWidth = 2;
  c.strokeStyle = "#803e3277";
  c.stroke(new Path2D("M50 51 L48 57 L52 57"));
  c.strokeStyle = "#fff6e2";
  c.lineWidth = 2.6;
  c.stroke(new Path2D("M42 64 Q50 71 58 64"));
  if (variation % 2 === 1) {
    c.lineWidth = 2;
    c.strokeStyle = ink;
    for (const x of [39, 61]) {
      c.beginPath();
      c.arc(x, 50, 9, 0, Math.PI * 2);
      c.stroke();
    }
    c.stroke(new Path2D("M48 50 H52 M30 49 L24 46 M70 49 L76 46"));
  }
}
export async function saveAvatar(id: number) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = PHOTO_SIZE;
  draw(canvas, id);
  const pixels = canvas.getContext("2d")?.getImageData(0, 0, PHOTO_SIZE, PHOTO_SIZE);
  if (!pixels) throw Error(sr.photo.failed);
  const response = await fetch("/api/v1/photo", {
    method: "PUT",
    headers: { "content-type": "application/octet-stream" },
    body: new Uint8Array(pixels.data),
  });
  if (!response.ok) throw Error(sr.photo.failed);
  return member.parse((await response.json()).data);
}
function Face({ id }: { id: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    if (ref.current) draw(ref.current, id);
  }, [id]);
  return <canvas ref={ref} width={PHOTO_SIZE} height={PHOTO_SIZE} />;
}
export function Avatars({ choose, disabled }: { choose: (id: number) => void; disabled: boolean }) {
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState<number>();
  return (
    <details className="avatar-list">
      <summary>
        {selected !== undefined ? <Face id={selected} /> : <UserRound />}
        {sr.chooseAvatar}
      </summary>
      <section>
        {Array.from({ length: 36 }, (_, i) => {
          const id = i + 36 * page;
          return (
            <button
              type="button"
              key={id}
              aria-label={`Avatar ${id + 1}`}
              aria-pressed={selected === id}
              disabled={disabled}
              onClick={() => {
                setSelected(id);
                choose(id);
              }}
            >
              <Face id={id} />
            </button>
          );
        })}
      </section>
      <button type="button" onClick={() => setPage((page + 1) % 6)}>
        {sr.moreAvatars} · {page + 1}/6
      </button>
    </details>
  );
}
