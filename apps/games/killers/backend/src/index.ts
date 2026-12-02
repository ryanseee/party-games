import { createServer } from "http";
import { WebSocketServer, WebSocket } from "ws";
import type { ClientMessage, ClientView } from "../../shared/types";
import { RoomStore, type RoomState, type InternalPlayer } from "./store/roomStore";

const PORT = parseInt(process.env.PORT || "5202", 10);
const HOST = process.env.HOST || "0.0.0.0";
const ALLOWED_ORIGINS = new Set(
  (process.env.ALLOWED_ORIGINS || "http://localhost:5102")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean),
);

interface SocketData {
  token: string | null;
  playerId: string | null;
  roomCode: string | null;
}

const sockets = new WeakMap<WebSocket, SocketData>();
const roomSockets = new Map<string, Set<WebSocket>>();

function addToRoom(code: string, ws: WebSocket) {
  if (!roomSockets.has(code)) roomSockets.set(code, new Set());
  roomSockets.get(code)!.add(ws);
}

function removeFromRoom(code: string | null, ws: WebSocket) {
  if (!code) return;
  const set = roomSockets.get(code);
  if (!set) return;
  set.delete(ws);
  if (set.size === 0) roomSockets.delete(code);
}

function send(ws: WebSocket, data: unknown) {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(data));
  }
}

function buildView(
  store: RoomStore,
  room: RoomState,
  player: InternalPlayer | null,
): ClientView {
  return {
    room: store.buildPublicState(room),
    you: player
      ? {
          playerId: player.id,
          sessionToken: player.sessionToken,
          seat: player.seat,
          isHost: player.isHost,
          private: store.buildPrivate(room, player),
        }
      : null,
  };
}

function broadcastRoom(store: RoomStore, room: RoomState) {
  const set = roomSockets.get(room.code);
  if (!set) return;
  for (const ws of set) {
    const data = sockets.get(ws);
    if (!data?.playerId) continue;
    const player = room.players.find((p) => p.id === data.playerId) ?? null;
    send(ws, { type: "STATE", view: buildView(store, room, player) });
  }
}

const store = new RoomStore((room) => broadcastRoom(store, room));

const httpServer = createServer((req, res) => {
  if (req.method === "GET" && req.url === "/health") {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(
      JSON.stringify({
        status: "healthy",
        service: "killers-api",
        storage: "in-memory",
        timestamp: new Date().toISOString(),
      }),
    );
    return;
  }
  res.writeHead(404);
  res.end();
});

const wss = new WebSocketServer({
  server: httpServer,
  path: "/ws",
  verifyClient: (info, callback) => {
    const allowed = ALLOWED_ORIGINS.has(info.origin);
    callback(
      allowed,
      allowed ? undefined : 403,
      allowed ? undefined : "Origin not allowed",
    );
  },
});

wss.on("connection", (ws) => {
  sockets.set(ws, { token: null, playerId: null, roomCode: null });

  ws.on("message", (raw) => {
    let msg: ClientMessage;
    try {
      msg = JSON.parse(raw.toString());
    } catch {
      send(ws, { type: "ERROR", message: "Invalid JSON" });
      return;
    }

    if (msg.type === "PING") {
      send(ws, { type: "PONG" });
      return;
    }

    const data = sockets.get(ws)!;
    const result = store.handleMessage(data.token, msg);

    if (result.error) {
      send(ws, { type: "ERROR", message: result.error });
      return;
    }

    if (result.purged) {
      roomSockets.clear();
      for (const client of wss.clients) {
        const sock = sockets.get(client);
        if (sock) {
          sock.token = null;
          sock.playerId = null;
          sock.roomCode = null;
        }
        send(client, { type: "PURGED" });
      }
      return;
    }

    if (result.endedByHost && result.room) {
      const code = result.room.code;
      const hostId = result.player?.id ?? result.room.hostId;
      const set = roomSockets.get(code);
      if (set) {
        for (const client of set) {
          const sock = sockets.get(client);
          const wasHost = sock?.playerId === hostId;
          if (sock) {
            sock.token = null;
            sock.playerId = null;
            sock.roomCode = null;
          }
          // Host already leaves from their confirm; only others see the popup
          if (!wasHost) {
            send(client, { type: "GAME_ENDED_BY_HOST" });
          }
        }
        roomSockets.delete(code);
      }
      store.deleteRoom(code);
      return;
    }

    if (result.room && result.player) {
      // Rebind socket membership on create/join/reconnect
      if (
        msg.type === "CREATE_ROOM" ||
        msg.type === "JOIN_ROOM" ||
        msg.type === "RECONNECT"
      ) {
        removeFromRoom(data.roomCode, ws);
        data.token = result.player.sessionToken;
        data.playerId = result.player.id;
        data.roomCode = result.room.code;
        addToRoom(result.room.code, ws);
      }
      broadcastRoom(store, result.room);
    }
  });

  ws.on("close", () => {
    const data = sockets.get(ws);
    if (data?.token) {
      store.setConnected(data.token, false);
    }
    removeFromRoom(data?.roomCode ?? null, ws);
  });
});

httpServer.listen(PORT, HOST, () => {
  console.log(`killers-api listening on ${HOST}:${PORT}`);
});
