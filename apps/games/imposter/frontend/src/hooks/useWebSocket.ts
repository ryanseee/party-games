import { useCallback, useState } from "react";
import type { ClientMessage, ClientView, ServerMessage } from "../../../shared/types";
import { useReconnectingWebSocket } from "../../../../../../shared/websocket/useReconnectingWebSocket";

const WS_URL =
  import.meta.env.VITE_WS_URL ||
  `${location.protocol === "https:" ? "wss" : "ws"}://${location.hostname}:5203/ws`;

const TOKEN_KEY = "imposter_session_token";

export function useWebSocket() {
  const [view, setView] = useState<ClientView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [hostEnded, setHostEnded] = useState(false);

  const { status, send: sendMessage } = useReconnectingWebSocket<
    ClientMessage,
    ServerMessage
  >({
    url: WS_URL,
    pingMessage: { type: "PING" },
    onOpen: (send) => {
      setError(null);
      const token = sessionStorage.getItem(TOKEN_KEY);
      if (token) send({ type: "RECONNECT", sessionToken: token });
    },
    onMessage: (msg) => {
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
    },
  });

  const send = useCallback(
    (msg: ClientMessage) => {
      if (!sendMessage(msg)) {
        setError("Connecting to server — please try again in a moment");
      }
    },
    [sendMessage],
  );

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
