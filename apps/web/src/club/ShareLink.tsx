import { Share2 } from "lucide-react";
import { useState } from "react";
import { en } from "../i18n/en.ts";

export function ShareLink({ url, kind }: { url: string; kind: "invite" | "table" }) {
  const [failed, setFailed] = useState(false);
  const t = en.club;
  const label = kind === "invite" ? t.shareInvitation : t.shareTable;
  if (typeof navigator.share !== "function" || !url.startsWith(`${location.origin}/#${kind}=`))
    return null;
  return (
    <>
      <button
        type="button"
        aria-label={label}
        title={label}
        onClick={async () => {
          setFailed(false);
          try {
            await navigator.share({ url });
          } catch (error) {
            if (!(error instanceof DOMException && error.name === "AbortError")) setFailed(true);
          }
        }}
      >
        <Share2 />
      </button>
      {failed && <span role="status">{t.shareFailed}</span>}
    </>
  );
}
