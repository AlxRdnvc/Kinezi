import { useState, useCallback } from "react";
import { createRoot } from "react-dom/client";
import { io } from "socket.io-client";
import { auth } from "@kinezi/protocol";
import { en as common, trialText as en } from "../i18n/en.ts";
import { Suit } from "../table/Card.tsx";
import { Network } from "./Network.tsx";
const key = "kinezi:trial";
function stored() {
  try {
    return sessionStorage.getItem(key);
  } catch {
    return null;
  }
}

function Trial() {
  const [token, setToken] = useState(stored);
  const [message, setMessage] = useState("");
  const [joining, setJoining] = useState(false);
  const connect = useCallback(() => {
    const socket = io({ auth: { protocol: 1, token }, transports: ["websocket"] });
    socket.on("connect_error", (error) => {
      if (error.message !== "DENIED") return;
      setMessage(en.expired);
      setToken(null);
      sessionStorage.removeItem(key);
    });
    return socket;
  }, [token]);
  async function join() {
    setJoining(true);
    try {
      sessionStorage.setItem(key, "");
      sessionStorage.removeItem(key);
    } catch {
      setMessage(en.storageNeeded);
      setJoining(false);
      return;
    }
    try {
      const response = await fetch("/dev/join", { method: "POST" });
      if (!response.ok) {
        setMessage(en.noSeat);
        return;
      }
      const data = auth.parse(await response.json());
      sessionStorage.setItem(key, data.token);
      setMessage("");
      setToken(data.token);
    } catch {
      setMessage(en.noSeat);
    } finally {
      setJoining(false);
    }
  }

  if (!token)
    return (
      <main className="welcome">
        <section>
          <div className="brand">
            <Suit index={3} />
            {common.title}
          </div>
          <h1>{en.localTrial}</h1>
          <p>{en.trialHelp}</p>
          <button type="button" className="primary" onClick={join} disabled={!!token || joining}>
            {token || joining ? en.joining : en.join}
          </button>
          <p role="status">{message}</p>
        </section>
      </main>
    );

  return <Network trialSocket={connect} />;
}
const root = document.getElementById("root");
if (root) createRoot(root).render(<Trial />);
