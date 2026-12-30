import { type Member, member, PHOTO_SIZE } from "@kinezi/protocol/identity";
import { Camera, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Grain } from "../design/Grain.tsx";
import { sr } from "../i18n/sr.ts";
import { Portrait } from "../table/Portrait.tsx";

import { Avatars, saveAvatar } from "./Avatars.tsx";

const t = sr.photo;
export function Photo({ player, changed }: { player: Member; changed: (p: Member) => void }) {
  const picker = useRef<HTMLInputElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [image, setImage] = useState<ImageBitmap>();
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const drag = useRef<{ x: number; y: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => () => image?.close(), [image]);
  useEffect(() => {
    const ctx = canvas.current?.getContext("2d");
    if (!image || !ctx) return;
    const scale = (PHOTO_SIZE / Math.min(image.width, image.height)) * zoom;
    const w = image.width * scale,
      h = image.height * scale;
    const bound = (n: number, size: number) =>
      Math.max(PHOTO_SIZE - size, Math.min(0, (PHOTO_SIZE - size) / 2 + n));
    ctx.fillStyle = "#16463e";
    ctx.fillRect(0, 0, PHOTO_SIZE, PHOTO_SIZE);
    ctx.drawImage(image, bound(offset.x, w), bound(offset.y, h), w, h);
  }, [image, zoom, offset]);
  async function choose(file: File) {
    setError("");
    setBusy(true);
    try {
      if (
        !file.type.startsWith("image/") ||
        file.type === "image/svg+xml" ||
        file.size > 16 * 1024 * 1024
      )
        throw Error();
      const bitmap = await createImageBitmap(file);
      setImage(bitmap);
      setOffset({ x: 0, y: 0 });
      setZoom(1);
    } catch {
      setError(t.invalid);
    } finally {
      setBusy(false);
    }
  }
  async function save() {
    setBusy(true);
    setError("");
    try {
      const data = canvas.current?.getContext("2d")?.getImageData(0, 0, PHOTO_SIZE, PHOTO_SIZE);
      if (image && !data) throw Error();
      const result = await fetch(
        "/api/v1/photo",
        data
          ? {
              method: "PUT",
              headers: { "content-type": "application/octet-stream" },
              body: new Uint8Array(data.data),
            }
          : { method: "DELETE" },
      );
      if (!result.ok) throw Error();
      changed(member.parse((await result.json()).data));
      setImage(undefined);
    } catch {
      setError(t.failed);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="profile-photo leather">
      <Grain />
      <input
        ref={picker}
        hidden
        type="file"
        accept="image/*"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) void choose(file);
        }}
      />
      {image ? (
        <>
          <canvas
            ref={canvas}
            width={PHOTO_SIZE}
            height={PHOTO_SIZE}
            aria-label={t.move}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              drag.current = { x: e.clientX - offset.x, y: e.clientY - offset.y };
            }}
            onPointerMove={(e) => {
              if (drag.current)
                setOffset({ x: e.clientX - drag.current.x, y: e.clientY - drag.current.y });
            }}
            onLostPointerCapture={() => {
              drag.current = null;
            }}
          />
          <p>{t.move}</p>
          <input
            type="range"
            aria-label={t.zoom}
            min="1"
            max="3"
            step=".05"
            value={zoom}
            onChange={(e) => setZoom(Number(e.target.value))}
          />
          <div>
            <button disabled={busy} type="button" onClick={() => setImage(undefined)}>
              {t.cancel}
            </button>
            <button disabled={busy} className="primary" type="button" onClick={() => void save()}>
              {t.save}
            </button>
          </div>
        </>
      ) : (
        <>
          <button
            type="button"
            className="photo-picker"
            disabled={busy}
            onClick={() => picker.current?.click()}
          >
            <span className="portrait-frame">
              {player.photo ? (
                <img alt="" src={`/api/v1/photo/${player.photo}`} />
              ) : (
                <Portrait seat={0} />
              )}
              <Camera />
            </span>
            <span className="photo-info">
              <strong className="club-name">{player.name}</strong>
              <span className="photo-label">
                <Camera />
                {player.photo ? t.change : t.add}
              </span>
            </span>
          </button>
          <Avatars
            disabled={busy}
            choose={(id) => {
              setBusy(true);
              setError("");
              void saveAvatar(id)
                .then(changed)
                .catch(() => setError(t.failed))
                .finally(() => setBusy(false));
            }}
          />
          {player.photo && (
            <button type="button" className="plain" disabled={busy} onClick={() => void save()}>
              <Trash2 />
              {t.remove}
            </button>
          )}
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
