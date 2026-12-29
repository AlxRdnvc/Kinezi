import { useState } from "react";
import { sr } from "../i18n/sr.ts";

export function Monogram() {
  return (
    <svg className="monogram" aria-hidden="true" viewBox="0 0 128 128">
      <image href="/club.svg" width="128" height="128" />
    </svg>
  );
}
const themes = ["green", "red", "coal"] as const;
export function ThemeCards() {
  const [theme, setTheme] = useState(document.documentElement.dataset.theme ?? "green");
  return (
    <fieldset className="theme-cards" aria-label={sr.lobby.theme}>
      {themes.map((key) => (
        <button
          key={key}
          type="button"
          aria-label={sr.lobby[key]}
          aria-pressed={key === theme}
          data-tone={key}
          onClick={() => {
            document.documentElement.dataset.theme = key;
            setTheme(key);
            try {
              localStorage.setItem("kinezi:theme", key);
            } catch {}
          }}
        >
          <Rays />
        </button>
      ))}
    </fieldset>
  );
}
export function Wordmark() {
  return (
    <div className="wordmark">
      <Monogram />
      <span>{sr.title}</span>
    </div>
  );
}

export function Rays() {
  return (
    <svg aria-hidden="true" viewBox="0 0 64 92" fill="currentColor">
      <path d="M32 80 30.8 23 32 17l1.2 6Zm0 0L22 29l1-5 1.5 5Zm0 0L39.5 29l1.5-5 1 5Zm0 0L14 39l-.2-5 2.8 4Zm0 0 15.4-42 2.8-4-.2 5ZM30 80 9 51l-.6-4 3 3Zm4 0 18.6-30 3-3-.6 4Zm-5 1L8 64l-1-3 3 1Zm6 0 19-19 3-1-1 3Zm-3 5-2-3 2-3 2 3Z" />
      <path
        d="M5 22V9q0-4 4-4h13M42 5h13q4 0 4 4v13M5 70v13q0 4 4 4h13m20 0h13q4 0 4-4V70M6 6l10 10M6 6l4 11M6 6l11 4m41-4L48 16m10-10-4 11m4-11-11 4"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.1"
      />
    </svg>
  );
}

export function CardFan() {
  return (
    <div className="card-fan" aria-hidden="true">
      <Rays />
      <Rays />
      <Rays />
    </div>
  );
}

export function Corners() {
  return (
    <div className="filigree" aria-hidden="true">
      {["nw", "ne", "sw", "se"].map((corner) => (
        <svg aria-hidden="true" key={corner} viewBox="0 0 64 64" fill="currentColor">
          <path d="M12 13 26 33l1 5-4-4Zm0 0 21 12 4 4-5-1Zm0 0 30 5 6 3-6 .2Zm0 0 4 29-.3 6-2.6-6Zm0 0-3 39-2 6-.6-6Zm0 0 39-6 6 .5-6 2Z" />
          <path
            d="M1 61V38Q1 1 38 1h23M9 18l3-6 6-3"
            stroke="currentColor"
            strokeWidth="1.3"
            fill="none"
          />
        </svg>
      ))}
    </div>
  );
}

export function DealProgress({ deal }: { deal: number }) {
  return (
    <div className="progress">
      <div>
        <strong className="deal-label">{sr.deal} </strong>
        <b>{deal}</b> <span>/ 9</span>
      </div>
      <div className="ticks" aria-hidden="true">
        {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => (
          <i key={n} className={n <= deal ? "on" : ""} />
        ))}
      </div>
    </div>
  );
}
