import { useCallback, useEffect, useRef, useState } from "react";
import type { ClientMessage, ClientView, ServerMessage } from "../../../shared/types";

const WS_URL =
  import.meta.env.VITE_WS_URL ||
  `${location.protocol === "https:" ? "wss" : "ws"}://${location.hostname}:5202`;

const TOKEN_KEY = "killers_session_token";

export function useWebSocket() {
  const wsRef = useRef<WebSocket | null>(null);
  const [view, setView] = useState<ClientView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [hostEnded, setHostEnded] = useState(false);
  const [connected, setConnected] = useState(false);
  const [status, setStatus] = useState<"connecting" | "open" | "closed">(
    "connecting",
  );
  const retryRef = useRef(0);
  const intentionalClose = useRef(false);

  const send = useCallback((msg: ClientMessage) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(msg));
    }
  }, []);

  const connect = useCallback(() => {
    intentionalClose.current = false;
    setStatus("connecting");
    const ws = new WebSocket(WS_URL);
    wsRef.current = ws;

    ws.onopen = () => {
      setConnected(true);
      setStatus("open");
      retryRef.current = 0;
      const token = localStorage.getItem(TOKEN_KEY);
      if (token) {
        ws.send(JSON.stringify({ type: "RECONNECT", sessionToken: token }));
      }
    };

    ws.onmessage = (ev) => {
      let msg: ServerMessage;
      try {
        msg = JSON.parse(ev.data);
      } catch {
        return;
      }
      if (msg.type === "STATE") {
        setView(msg.view);
        setError(msg.view.error ?? null);
        if (msg.view.you?.sessionToken) {
          localStorage.setItem(TOKEN_KEY, msg.view.you.sessionToken);
        }
      } else if (msg.type === "PURGED") {
        localStorage.removeItem(TOKEN_KEY);
        setView(null);
        setError(null);
        setHostEnded(false);
      } else if (msg.type === "GAME_ENDED_BY_HOST") {
        localStorage.removeItem(TOKEN_KEY);
        setView(null);
        setError(null);
        setHostEnded(true);
      } else if (msg.type === "ERROR") {
        setError(msg.message);
        if (
          msg.message.includes("session") ||
          msg.message.includes("expired") ||
          msg.message.includes("not found")
        ) {
          localStorage.removeItem(TOKEN_KEY);
        }
      }
    };

    ws.onclose = () => {
      setConnected(false);
      setStatus("closed");
      wsRef.current = null;
      if (!intentionalClose.current) {
        const delay = Math.min(8000, 500 * 2 ** retryRef.current);
        retryRef.current += 1;
        setTimeout(connect, delay);
      }
    };

    ws.onerror = () => {
      ws.close();
    };
  }, []);

  useEffect(() => {
    connect();
    const ping = setInterval(() => {
      if (wsRef.current?.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ type: "PING" }));
      }
    }, 25000);
    return () => {
      intentionalClose.current = true;
      clearInterval(ping);
      wsRef.current?.close();
    };
  }, [connect]);

  const clearSession = useCallback(() => {
    localStorage.removeItem(TOKEN_KEY);
    setView(null);
    setHostEnded(false);
  }, []);

  const dismissHostEnded = useCallback(() => {
    setHostEnded(false);
  }, []);

  return {
    view,
    error,
    setError,
    connected,
    status,
    send,
    clearSession,
    hostEnded,
    dismissHostEnded,
  };
}
