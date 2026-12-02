import { useCallback, useEffect, useRef, useState } from "react";

export type WebSocketStatus = "connecting" | "open" | "closed";

interface ReconnectingWebSocketOptions<TOutgoing, TIncoming> {
  url: string;
  onMessage: (message: TIncoming) => void;
  onOpen?: (send: (message: TOutgoing) => boolean) => void;
  pingMessage?: TOutgoing;
  pingIntervalMs?: number;
}

export function useReconnectingWebSocket<TOutgoing, TIncoming>({
  url,
  onMessage,
  onOpen,
  pingMessage,
  pingIntervalMs = 25_000,
}: ReconnectingWebSocketOptions<TOutgoing, TIncoming>) {
  const hasPing = pingMessage !== undefined;
  const [status, setStatus] = useState<WebSocketStatus>("connecting");
  const socketRef = useRef<WebSocket | null>(null);
  const optionsRef = useRef({ onMessage, onOpen, pingMessage });
  optionsRef.current = { onMessage, onOpen, pingMessage };

  const send = useCallback((message: TOutgoing) => {
    const socket = socketRef.current;
    if (!socket || socket.readyState !== WebSocket.OPEN) return false;
    socket.send(JSON.stringify(message));
    return true;
  }, []);

  useEffect(() => {
    let disposed = false;
    let retryCount = 0;
    let retryTimer: ReturnType<typeof setTimeout> | undefined;

    const connect = () => {
      if (disposed) return;
      setStatus("connecting");
      const socket = new WebSocket(url);
      socketRef.current = socket;

      socket.onopen = () => {
        if (disposed || socketRef.current !== socket) return;
        retryCount = 0;
        setStatus("open");
        optionsRef.current.onOpen?.(send);
      };

      socket.onmessage = (event) => {
        if (disposed || socketRef.current !== socket) return;
        let message: TIncoming;
        try {
          message = JSON.parse(String(event.data)) as TIncoming;
        } catch (error) {
          console.error("Received invalid WebSocket JSON:", error);
          return;
        }
        optionsRef.current.onMessage(message);
      };

      socket.onclose = () => {
        if (socketRef.current !== socket) return;
        socketRef.current = null;
        setStatus("closed");
        if (!disposed) {
          const delay = Math.min(8_000, 500 * 2 ** retryCount);
          retryCount += 1;
          retryTimer = setTimeout(connect, delay);
        }
      };

      socket.onerror = () => {
        if (socketRef.current === socket) socket.close();
      };
    };

    connect();
    const pingTimer = !hasPing
      ? undefined
      : setInterval(() => {
          const ping = optionsRef.current.pingMessage;
          if (ping !== undefined) send(ping);
        }, pingIntervalMs);

    return () => {
      disposed = true;
      if (retryTimer) clearTimeout(retryTimer);
      if (pingTimer) clearInterval(pingTimer);
      const socket = socketRef.current;
      socketRef.current = null;
      socket?.close();
    };
  }, [hasPing, pingIntervalMs, send, url]);

  return { status, send };
}
