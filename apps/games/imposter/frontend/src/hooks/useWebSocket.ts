import { useCallback, useEffect, useRef, useState } from "react";
import type { ClientMessage, ClientView, ServerMessage } from "../../../shared/types";

const WS_URL =
  import.meta.env.VITE_WS_URL ||
  `${location.protocol === "https:" ? "wss" : "ws"}://${location.hostname}:5203`;

const TOKEN_KEY = "imposter_session_token";

export function useWebSocket() {
  const wsRef = useRef<WebSocket | null>(null);
  const retryRef = useRef(0);
  const retryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const intentionalClose = useRef(false);

  const [view, setView] = useState<ClientView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [hostEnded, setHostEnded] = useState(false);
  const [status, setStatus] = useState<"connecting" | "open" | "closed">("connecting");

  const send = useCallback((msg: ClientMessage) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(msg));
    } else {
      setError("Connecting to server — please try again in a moment");
    }
  }, []);

  const connect = useCallback(() => {
    intentionalClose.current = false;
    setStatus("connecting");
    const ws = new WebSocket(WS_URL);
    wsRef.current = ws;

    ws.onopen = () => {
      setStatus("open");
      setError(null);
      retryRef.current = 0;
      const token = sessionStorage.getItem(TOKEN_KEY);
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
        setError(null);
        if (msg.view.you?.sessionToken) {
          sessionStorage.setItem(TOKEN_KEY, msg.view.you.sessionToken);
        }
      } else if (msg.type === "GAME_ENDED_BY_HOST") {
        sessionStorage.removeItem(TOKEN_KEY);
        setView(null);
        setError(null);
        setHostEnded(true);
      } else if (msg.type === "PURGED") {
        sessionStorage.removeItem(TOKEN_KEY);
        setView(null);
        setError(null);
        setHostEnded(false);
      } else if (msg.type === "LEFT_ROOM") {
        sessionStorage.removeItem(TOKEN_KEY);
        setView(null);
        setError(null);
      } else if (msg.type === "ERROR") {
        setError(msg.message);
        if (
          msg.message.includes("session") ||
          msg.message.includes("expired") ||
          msg.message.includes("Player not found")
        ) {
          sessionStorage.removeItem(TOKEN_KEY);
        }
      }
    };

    ws.onclose = () => {
      if (wsRef.current !== ws) return;
      setStatus("closed");
      wsRef.current = null;
      if (!intentionalClose.current) {
        const delay = Math.min(8000, 500 * 2 ** retryRef.current);
        retryRef.current += 1;
        retryTimerRef.current = setTimeout(connect, delay);
      }
    };

    ws.onerror = () => {
      if (wsRef.current === ws) ws.close();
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
      if (retryTimerRef.current) clearTimeout(retryTimerRef.current);
      wsRef.current?.close();
    };
  }, [connect]);

  const clearSession = useCallback(() => {
    sessionStorage.removeItem(TOKEN_KEY);
    setView(null);
    setError(null);
    setHostEnded(false);
  }, []);

  const dismissHostEnded = useCallback(() => {
    setHostEnded(false);
  }, []);

  return {
    view,
    error,
    setError,
    status,
    send,
    clearSession,
    hostEnded,
    dismissHostEnded,
  };
}
