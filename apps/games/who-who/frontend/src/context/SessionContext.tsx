import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useRef,
} from "react";
import { SOCKET_URL } from "../config";
import { Session, Participant, Photo } from "../types";
import type {
  ClientMessage,
  ServerMessage,
  SessionRequest,
} from "../../shared/types";
import {
  useReconnectingWebSocket,
  type WebSocketStatus,
} from "../../../../../../shared/websocket/useReconnectingWebSocket";

interface SessionContextType {
  currentSession: Session | null;
  participant: Participant | null;
  isAdmin: boolean;
  participants: Participant[];
  photos: Photo[];
  isSessionEnded: boolean;
  connectionStatus: WebSocketStatus;
  createSession: (
    name: string,
  ) => Promise<{ success: boolean; error?: string }>;
  joinSession: (
    code: string,
    name: string,
    isAdmin?: boolean,
  ) => Promise<{ success: boolean; error?: string }>;
  uploadPhotos: (photos: { url: string; title?: string }[]) => Promise<void>;
  assignPhotos: () => void;
  assignPhotoManually: (participantId: string, photoId: string | null) => void;
  leaveSession: () => void;
  endSession: () => void;
  clearSession: () => void;
}

interface PendingRequest {
  resolve: (result: { success: boolean; error?: string }) => void;
  timeout: ReturnType<typeof setTimeout>;
}

interface JoinCredentials {
  code: string;
  name: string;
  isAdmin: boolean;
}

const SESSION_STORAGE_KEY = "who_who_session";

function readStoredCredentials(): JoinCredentials | null {
  const stored = sessionStorage.getItem(SESSION_STORAGE_KEY);
  if (!stored) return null;

  try {
    const value: unknown = JSON.parse(stored);
    if (
      typeof value === "object" &&
      value !== null &&
      "code" in value &&
      typeof value.code === "string" &&
      "name" in value &&
      typeof value.name === "string" &&
      "isAdmin" in value &&
      typeof value.isAdmin === "boolean"
    ) {
      return {
        code: value.code,
        name: value.name,
        isAdmin: value.isAdmin,
      };
    }
  } catch (error) {
    console.error("Could not restore the saved Who Who session:", error);
  }

  sessionStorage.removeItem(SESSION_STORAGE_KEY);
  return null;
}

const SessionContext = createContext<SessionContextType | undefined>(undefined);

export const SessionProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [currentSession, setCurrentSession] = useState<Session | null>(null);
  const [participant, setParticipant] = useState<Participant | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [isSessionEnded, setIsSessionEnded] = useState(false);
  const [initialCredentials] = useState(readStoredCredentials);
  const activeSessionRef = useRef<JoinCredentials | null>(initialCredentials);
  const pendingRequestsRef = useRef(new Map<string, PendingRequest>());
  const requestIdRef = useRef(0);

  const onMessage = useCallback((message: ServerMessage) => {
    if (message.type === "SESSION_JOINED") {
      const credentials = {
        code: message.session.code,
        name: message.participant?.name ?? "Admin",
        isAdmin: message.isAdmin,
      };
      activeSessionRef.current = credentials;
      sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(credentials));
      setCurrentSession(message.session);
      setParticipant(message.participant);
      setIsAdmin(message.isAdmin);
      setIsSessionEnded(false);

      if (message.requestId) {
        const pending = pendingRequestsRef.current.get(message.requestId);
        if (pending) {
          clearTimeout(pending.timeout);
          pendingRequestsRef.current.delete(message.requestId);
          pending.resolve({ success: true });
        }
      }
    } else if (message.type === "PARTICIPANTS_UPDATED") {
      setParticipants(message.participants);
    } else if (message.type === "PHOTOS_UPDATED") {
      setPhotos(message.photos);
    } else if (message.type === "SESSION_ENDED") {
      activeSessionRef.current = null;
      sessionStorage.removeItem(SESSION_STORAGE_KEY);
      setIsSessionEnded(true);
    } else if (message.type === "ERROR") {
      if (message.requestId) {
        const pending = pendingRequestsRef.current.get(message.requestId);
        if (pending) {
          clearTimeout(pending.timeout);
          pendingRequestsRef.current.delete(message.requestId);
          pending.resolve({ success: false, error: message.message });
          return;
        }
      }
      if (
        message.requestId?.startsWith("reconnect-") &&
        message.message === "Session not found"
      ) {
        activeSessionRef.current = null;
        sessionStorage.removeItem(SESSION_STORAGE_KEY);
        setCurrentSession(null);
        setParticipant(null);
        setIsAdmin(false);
        setParticipants([]);
        setPhotos([]);
      }
      console.error("Who Who WebSocket error:", message.message);
    }
  }, []);

  const { status, send } = useReconnectingWebSocket<
    ClientMessage,
    ServerMessage
  >({
    url: SOCKET_URL,
    pingMessage: { type: "PING" },
    onMessage,
    onOpen: (sendMessage) => {
      const activeSession = activeSessionRef.current;
      if (!activeSession) return;
      const requestId = `reconnect-${++requestIdRef.current}`;
      sendMessage({
        type: "JOIN_SESSION",
        requestId,
        code: activeSession.code,
        name: activeSession.name,
        isAdmin: activeSession.isAdmin,
      });
    },
  });

  useEffect(
    () => () => {
      for (const pending of pendingRequestsRef.current.values()) {
        clearTimeout(pending.timeout);
        pending.resolve({
          success: false,
          error: "Connection closed before the request completed",
        });
      }
      pendingRequestsRef.current.clear();
    },
    [],
  );

  const clearSession = useCallback(() => {
    activeSessionRef.current = null;
    sessionStorage.removeItem(SESSION_STORAGE_KEY);
    setCurrentSession(null);
    setParticipant(null);
    setIsAdmin(false);
    setParticipants([]);
    setPhotos([]);
    setIsSessionEnded(false);
  }, []);

  const sendSessionRequest = useCallback(
    (createMessage: (requestId: string) => SessionRequest) =>
      new Promise<{ success: boolean; error?: string }>((resolve) => {
        const requestId = `request-${Date.now()}-${++requestIdRef.current}`;
        const timeout = setTimeout(() => {
          pendingRequestsRef.current.delete(requestId);
          resolve({
            success: false,
            error: "The server did not respond. Please try again.",
          });
        }, 10_000);
        pendingRequestsRef.current.set(requestId, { resolve, timeout });

        if (!send(createMessage(requestId))) {
          clearTimeout(timeout);
          pendingRequestsRef.current.delete(requestId);
          resolve({ success: false, error: "Socket connection unavailable" });
        }
      }),
    [send],
  );

  const createSession = (name: string) =>
    sendSessionRequest((requestId) => ({
      type: "CREATE_SESSION",
      requestId,
      name,
    }));

  const joinSession = (
    code: string,
    name: string,
    adminFlag = false,
  ) =>
    sendSessionRequest((requestId) => ({
      type: "JOIN_SESSION",
      requestId,
      code: code.toUpperCase(),
      name,
      isAdmin: adminFlag,
    }));

  const uploadPhotos = async (newPhotos: { url: string; title?: string }[]) => {
    if (!currentSession) return;
    if (
      !send({
        type: "UPLOAD_PHOTOS",
        code: currentSession.code,
        photos: newPhotos,
      })
    ) {
      throw new Error("Socket connection unavailable");
    }
  };

  const assignPhotos = () => {
    if (currentSession) {
      send({ type: "ASSIGN_PHOTOS", code: currentSession.code });
    }
  };

  const assignPhotoManually = (
    participantId: string,
    photoId: string | null,
  ) => {
    if (!currentSession) return;
    if (photoId) {
      send({
        type: "ASSIGN_PHOTO_MANUALLY",
        sessionId: currentSession.id,
        participantId,
        photoId,
      });
    } else {
      send({
        type: "UNASSIGN_PHOTO",
        sessionId: currentSession.id,
        participantId,
      });
    }
  };

  const leaveSession = () => {
    if (currentSession) {
      send({
        type: "LEAVE_ROOM",
        code: currentSession.code,
        participantId: participant?.id,
      });
    }
    clearSession();
  };

  const endSession = () => {
    if (currentSession) {
      send({ type: "END_SESSION", code: currentSession.code });
    }
  };

  return (
    <SessionContext.Provider
      value={{
        currentSession,
        participant,
        isAdmin,
        participants,
        photos,
        isSessionEnded,
        connectionStatus: status,
        createSession,
        joinSession,
        uploadPhotos,
        assignPhotos,
        assignPhotoManually,
        leaveSession,
        endSession,
        clearSession,
      }}
    >
      {children}
    </SessionContext.Provider>
  );
};

export const useSession = () => {
  const context = useContext(SessionContext);
  if (!context) {
    throw new Error("useSession must be used within a SessionProvider");
  }
  return context;
};
