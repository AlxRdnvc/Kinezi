import { useState, useCallback } from "react";
import { createRoot } from "react-dom/client";
import { io } from "socket.io-client";
import { auth } from "@kinezi/protocol";
import { sr as common, trialText as sr } from "../i18n/sr.ts";
import { Suit } from "../table/Card.tsx";
import { Network } from "./Network.tsx";
import "../theme.css";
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
      setMessage(sr.expired);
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
      setMessage(sr.storageNeeded);
      setJoining(false);
      return;
    }
    try {
      const response = await fetch("/dev/join", { method: "POST" });
      if (!response.ok) {
        setMessage(sr.noSeat);
        return;
      }
      const data = auth.parse(await response.json());
      sessionStorage.setItem(key, data.token);
      setMessage("");
      setToken(data.token);
    } catch {
      setMessage(sr.noSeat);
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
          <h1>{sr.localTrial}</h1>
          <p>{sr.trialHelp}</p>
          <button type="button" className="primary" onClick={join} disabled={!!token || joining}>
            {token || joining ? sr.joining : sr.join}
          </button>
          <p role="status">{message}</p>
        </section>
      </main>
    );

  return <Network trialSocket={connect} />;
}
const root = document.getElementById("root");
if (root) createRoot(root).render(<Trial />);

import "../design/club.css";
