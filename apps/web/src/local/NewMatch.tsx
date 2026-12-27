import { useState } from "react";
import { Bot, Users, Check, ArrowRight } from "lucide-react";
import { type Players, SEATS } from "@kinezi/engine";
import { localText } from "../i18n/sr.ts";
import { type Mode, validNames } from "./game.ts";

export function NewMatch({
  mode,
  players,
  start,
}: {
  mode: Mode;
  players: Players;
  start: (mode: Mode, players: Players) => void;
}) {
  const [choice, setChoice] = useState(mode);
  const [names, setNames] = useState(players);
  const valid = validNames(names);
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        if (valid) start(choice, [names[0].trim(), names[1].trim(), names[2].trim()]);
      }}
    >
      <div className="modes grid grid-cols-2 gap-3">
        {(["practice", "shared"] as const).map((key) => (
          <button
            type="button"
            key={key}
            aria-pressed={key === choice}
            onClick={() => setChoice(key)}
          >
            {key === "shared" ? <Users /> : <Bot />}
            {localText[key]}
            {choice === key && <Check size={16} />}
          </button>
        ))}
      </div>
      <p className="mode-explain">
        {choice === "shared" ? localText.sharedInfo : localText.practiceInfo}
      </p>
      {SEATS.map((i) => (
        <label key={i} className="name-input">
          {localText.player(i)}
          <input
            maxLength={16}
            required
            autoComplete="off"
            value={names[i]}
            onChange={(e) => {
              const copy: [string, string, string] = [...names];
              copy[i] = e.target.value;
              setNames(copy);
            }}
          />
        </label>
      ))}
      <p className="note">{valid ? localText.change : localText.distinct}</p>
      <button className="primary w-full" type="submit" disabled={!valid}>
        {localText.start}
        <ArrowRight />
      </button>
    </form>
  );
}
