// Resume an installed app from memory only after comparing its bundle with the live shell.
// A live table must keep its socket, hand selection and microphone until the player leaves.
const bundle = import.meta.url;
let checking = false;
let stale = false;
export function refreshIfChanged() {
  if (document.hidden || !navigator.onLine || checking) return;
  if (stale) {
    if (!document.querySelector(".game")) location.reload();
    return;
  }
  checking = true;
  void fetch("/", { cache: "no-store", credentials: "omit" })
    .then(async (response) => {
      if (!response.ok) return;
      const html = await response.text();
      const path = html.match(/<script[^>]*src="(\/assets\/index-[\w-]+\.js)"/)?.[1];
      if (path && new URL(path, location.origin).href !== bundle) {
        stale = true;
        if (!document.querySelector(".game")) location.reload();
      }
    })
    .catch(() => {})
    .finally(() => {
      checking = false;
    });
}
document.addEventListener("visibilitychange", refreshIfChanged);
window.addEventListener("pageshow", (event) => {
  if (event.persisted) refreshIfChanged();
});
window.addEventListener("online", refreshIfChanged);
