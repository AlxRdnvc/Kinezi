import { useCallback, useEffect, useState } from "react";

type Page = "home" | "history" | "players" | "stats" | "profile" | "practice" | "play" | "observe";
type Route = { page: Page; id?: string | undefined };
function readRoute(): Route {
  const play = new URLSearchParams(location.search).get("play");
  if (play) return { page: "play", id: play };
  return history.state?.club ?? { page: "home" };
}
export function useNavigation() {
  const [route, setRoute] = useState(readRoute);
  const go = useCallback((page: Page, id?: string) => {
    const next = { page, id };
    const old = readRoute();
    if (old.page !== page || old.id !== id) {
      history.pushState({ club: next }, "", page === "play" ? `/?play=${id}` : "/");
      setRoute(next);
    }
    window.scrollTo(0, 0);
  }, []);
  useEffect(() => {
    const pop = () => {
      setRoute(readRoute());
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (
        e.key === "Escape" &&
        !document.querySelector("dialog[open]") &&
        readRoute().page !== "home"
      )
        history.back();
    };
    window.addEventListener("popstate", pop);
    window.addEventListener("keydown", handleEscape);
    return () => {
      window.removeEventListener("popstate", pop);
      window.removeEventListener("keydown", handleEscape);
    };
  }, []);
  const back = useCallback(() => go("home"), [go]);
  return { route, go, back };
}
