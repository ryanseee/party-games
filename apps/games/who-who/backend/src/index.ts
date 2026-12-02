import { createServer } from "http";
import { randomUUID } from "crypto";
import dotenv from "dotenv";
import { WebSocket, WebSocketServer, type RawData } from "ws";
import type {
  Participant as PublicParticipant,
  Photo as PublicPhoto,
  ServerMessage,
  Session as PublicSession,
} from "../../shared/types";
import { db, type Participant, type Photo, type Session } from "./lib/database";

dotenv.config();

const PORT = parseInt(process.env.PORT || "5201", 10);
const HOST = process.env.HOST || "0.0.0.0";
const SESSION_EXPIRY_TIME = parseInt(
  process.env.SESSION_EXPIRY_TIME || "86400000",
  10,
);
const MAX_PARTICIPANTS = parseInt(process.env.MAX_PARTICIPANTS || "50", 10);
const SESSION_CODE_LENGTH = parseInt(
  process.env.SESSION_CODE_LENGTH || "6",
  10,
);
const ALLOWED_ORIGINS = new Set(
  (
    process.env.ALLOWED_ORIGINS ||
    "http://localhost:5101,http://localhost:5173"
  )
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean),
);

interface SocketData {
  id: string;
  code: string | null;
  participantId: string | null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isPhotoInput(
  value: unknown,
): value is { url: string; title?: string } {
  return (
    isRecord(value) &&
    typeof value.url === "string" &&
    (value.title === undefined || typeof value.title === "string")
  );
}

function sessionCode(): string {
  const characters = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
  let code = "";
  do {
    code = Array.from({ length: SESSION_CODE_LENGTH }, () =>
      characters.charAt(Math.floor(Math.random() * characters.length)),
    ).join("");
  } while (db.getSession(code));
  return code;
}

function isValidSessionCode(code: string): boolean {
  return /^[A-Z0-9]{6}$/.test(code);
}

function toPublicSession(session: Session): PublicSession {
  return {
    id: session.id,
    code: session.code,
    name: session.name,
    created_at: session.createdAt,
    active: session.active,
  };
}

function toPublicParticipant(participant: Participant): PublicParticipant {
  return {
    id: participant.id,
    name: participant.name,
    session_id: participant.sessionId,
    photo_assigned: participant.photo_assigned,
    created_at: participant.createdAt,
  };
}

function toPublicPhoto(photo: Photo): PublicPhoto {
  return {
    id: photo.id,
    url: photo.url,
    title: photo.title,
    session_id: photo.sessionId,
    uploaded_at: photo.uploadedAt,
  };
}

export function createWhoWhoServer() {
  const sockets = new WeakMap<WebSocket, SocketData>();
  const roomSockets = new Map<string, Set<WebSocket>>();

  function send(ws: WebSocket, message: ServerMessage) {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(message));
    }
  }

  function sendError(ws: WebSocket, message: string, requestId?: string) {
    send(ws, { type: "ERROR", message, requestId });
  }

  function addToRoom(code: string, ws: WebSocket) {
    let members = roomSockets.get(code);
    if (!members) {
      members = new Set();
      roomSockets.set(code, members);
    }
    members.add(ws);
  }

  function removeFromRoom(code: string | null, ws: WebSocket) {
    if (!code) return;
    const members = roomSockets.get(code);
    if (!members) return;
    members.delete(ws);
    if (members.size === 0) roomSockets.delete(code);
  }

  function broadcastParticipants(code: string, session: Session) {
    const participants = db.getParticipants(session.id).map(toPublicParticipant);
    for (const ws of roomSockets.get(code) ?? []) {
      send(ws, { type: "PARTICIPANTS_UPDATED", participants });
    }
  }

  function broadcastPhotos(code: string, session: Session) {
    const photos = db.getPhotos(session.id).map(toPublicPhoto);
    for (const ws of roomSockets.get(code) ?? []) {
      send(ws, { type: "PHOTOS_UPDATED", photos });
    }
  }

  function joinSession(
    ws: WebSocket,
    code: string,
    name: string,
    isAdmin: boolean,
    requestId?: string,
  ) {
    if (!isValidSessionCode(code) || !name.trim() || name.length > 50) {
      sendError(ws, "Invalid join request", requestId);
      return;
    }

    const session = db.getSession(code);
    if (!session) {
      sendError(ws, "Session not found", requestId);
      return;
    }

    const data = sockets.get(ws);
    if (!data) return;
    if (data.code && data.code !== code) {
      removeFromRoom(data.code, ws);
      if (data.participantId) db.removeParticipant(data.participantId);
    }

    let currentParticipant: Participant | null = null;
    if (!isAdmin) {
      const currentParticipants = db.getParticipants(session.id);
      const existingParticipant = currentParticipants.find(
        (participant) => participant.name === name,
      );
      if (!existingParticipant && currentParticipants.length >= MAX_PARTICIPANTS) {
        sendError(ws, "Session is full", requestId);
        return;
      }

      if (existingParticipant) {
        db.updateParticipantSocketId(existingParticipant.id, data.id);
        currentParticipant = existingParticipant;
      } else {
        currentParticipant = db.addParticipant(session.id, name, data.id);
      }
      if (!currentParticipant) {
        sendError(ws, "Failed to join session", requestId);
        return;
      }
    }

    data.code = code;
    data.participantId = currentParticipant?.id ?? null;
    addToRoom(code, ws);
    broadcastParticipants(code, session);
    send(ws, {
      type: "SESSION_JOINED",
      requestId,
      session: toPublicSession(session),
      participant: currentParticipant
        ? toPublicParticipant(currentParticipant)
        : null,
      isAdmin,
    });
    send(ws, {
      type: "PHOTOS_UPDATED",
      photos: db.getPhotos(session.id).map(toPublicPhoto),
    });
  }

  function endSession(code: string) {
    const formattedCode = code.toUpperCase();
    for (const ws of roomSockets.get(formattedCode) ?? []) {
      send(ws, { type: "SESSION_ENDED" });
      const data = sockets.get(ws);
      if (data) {
        data.code = null;
        data.participantId = null;
      }
    }
    roomSockets.delete(formattedCode);
    db.endSession(formattedCode);
  }

  function handleMessage(ws: WebSocket, raw: RawData) {
    let message: unknown;
    try {
      message = JSON.parse(raw.toString());
    } catch {
      sendError(ws, "Invalid JSON");
      return;
    }
    if (!isRecord(message) || typeof message.type !== "string") {
      sendError(ws, "Invalid message");
      return;
    }

    const requestId =
      typeof message.requestId === "string" ? message.requestId : undefined;

    switch (message.type) {
      case "PING":
        send(ws, { type: "PONG" });
        return;
      case "CREATE_SESSION": {
        if (
          typeof message.name !== "string" ||
          !message.name.trim() ||
          message.name.trim().length > 50
        ) {
          sendError(ws, "Invalid session name", requestId);
          return;
        }
        const session = db.createSession(message.name.trim(), sessionCode());
        joinSession(ws, session.code, "Admin", true, requestId);
        return;
      }
      case "JOIN_SESSION":
        if (
          typeof message.code !== "string" ||
          typeof message.name !== "string" ||
          typeof message.isAdmin !== "boolean"
        ) {
          sendError(ws, "Invalid join request", requestId);
          return;
        }
        joinSession(
          ws,
          message.code.toUpperCase(),
          message.name.trim(),
          message.isAdmin,
          requestId,
        );
        return;
      case "UPLOAD_PHOTOS": {
        if (
          typeof message.code !== "string" ||
          !Array.isArray(message.photos) ||
          message.photos.length === 0 ||
          !message.photos.every(isPhotoInput)
        ) {
          sendError(ws, "Invalid photo upload parameters");
          return;
        }
        const code = message.code.toUpperCase();
        const session = isValidSessionCode(code) ? db.getSession(code) : null;
        if (!session) {
          sendError(ws, "Session not found");
          return;
        }
        db.addPhotos(session.id, message.photos.filter(isPhotoInput));
        broadcastPhotos(code, session);
        return;
      }
      case "ASSIGN_PHOTOS": {
        if (typeof message.code !== "string") {
          sendError(ws, "Invalid session code");
          return;
        }
        const code = message.code.toUpperCase();
        const session = isValidSessionCode(code) ? db.getSession(code) : null;
        if (!session) {
          sendError(ws, "Session not found");
          return;
        }
        const participants = db.getParticipants(session.id);
        const photos = db.getPhotos(session.id);
        if (participants.length === 0 || photos.length === 0) return;
        db.clearPhotoAssignments(session.id);
        const shuffledPhotos = [...photos].sort(() => Math.random() - 0.5);
        db.assignPhotos(
          participants.map((participant, index) => ({
            participantId: participant.id,
            photoId: shuffledPhotos[index % shuffledPhotos.length].id,
          })),
        );
        broadcastParticipants(code, session);
        broadcastPhotos(code, session);
        return;
      }
      case "ASSIGN_PHOTO_MANUALLY":
      case "UNASSIGN_PHOTO": {
        const photoId =
          typeof message.photoId === "string" ? message.photoId : null;
        if (
          typeof message.sessionId !== "string" ||
          typeof message.participantId !== "string" ||
          (message.type === "ASSIGN_PHOTO_MANUALLY" &&
            photoId === null)
        ) {
          sendError(ws, "Invalid assignment request");
          return;
        }
        const session = db.getSessionById(message.sessionId);
        if (!session) {
          sendError(ws, "Session not found");
          return;
        }
        db.assignPhoto(
          message.participantId,
          photoId,
        );
        broadcastParticipants(session.code, session);
        broadcastPhotos(session.code, session);
        return;
      }
      case "END_SESSION":
        if (typeof message.code !== "string") {
          sendError(ws, "Invalid session code");
          return;
        }
        endSession(message.code);
        return;
      case "LEAVE_ROOM": {
        if (
          typeof message.code !== "string" ||
          (message.participantId !== undefined &&
            typeof message.participantId !== "string")
        ) {
          sendError(ws, "Invalid leave request");
          return;
        }
        const data = sockets.get(ws);
        const code = message.code.toUpperCase();
        if (data?.code === code) {
          if (data.participantId) db.removeParticipant(data.participantId);
          removeFromRoom(code, ws);
          data.code = null;
          data.participantId = null;
          const session = db.getSession(code);
          if (session) broadcastParticipants(code, session);
        }
        return;
      }
      default:
        sendError(ws, "Unknown message type", requestId);
    }
  }

  const httpServer = createServer((request, response) => {
    if (request.method === "GET" && request.url === "/health") {
      response.writeHead(200, { "Content-Type": "application/json" });
      response.end(
        JSON.stringify({
          status: "healthy",
          service: "whowho-api",
          storage: "in-memory",
          timestamp: new Date().toISOString(),
        }),
      );
      return;
    }
    response.writeHead(404, { "Content-Type": "text/plain" });
    response.end("Not found");
  });

  const wss = new WebSocketServer({
    server: httpServer,
    path: "/ws",
    maxPayload: 50 * 1024 * 1024,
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
    sockets.set(ws, {
      id: randomUUID(),
      code: null,
      participantId: null,
    });
    ws.on("message", (raw) => handleMessage(ws, raw));
    ws.on("close", () => {
      const data = sockets.get(ws);
      if (!data) return;
      removeFromRoom(data.code, ws);
      if (!data.participantId || !data.code) return;
      const match = db.findParticipantBySocketId(data.id);
      if (!match) return;
      db.removeParticipant(match.participant.id);
      const session = db.getSession(data.code);
      if (session) broadcastParticipants(data.code, session);
    });
    ws.on("error", (error) => {
      console.error("Who Who WebSocket error:", error);
    });
  });

  const cleanupTimer = setInterval(
    () => db.cleanupExpiredSessions(SESSION_EXPIRY_TIME),
    60 * 60 * 1000,
  );
  cleanupTimer.unref();

  return { httpServer, wss };
}

if (require.main === module) {
  const { httpServer } = createWhoWhoServer();
  httpServer.listen(PORT, HOST, () => {
    console.log(`Who Who API listening on ${HOST}:${PORT}`);
  });
}
