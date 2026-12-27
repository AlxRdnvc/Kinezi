import { Volume2, VolumeX } from "lucide-react";
import { useState } from "react";
import { sr } from "../i18n/sr.ts";
import { effectsEnabled, setEffects } from "./effects.ts";

export function SoundButton() {
  const [on, update] = useState(effectsEnabled);
  const label = on ? sr.muteGame : sr.unmuteGame;
  return (
    <button
      className="sound-toggle"
      type="button"
      aria-label={label}
      title={label}
      onClick={() => {
        setEffects(!on);
        update(!on);
      }}
    >
      {on ? <Volume2 /> : <VolumeX />}
    </button>
  );
}
