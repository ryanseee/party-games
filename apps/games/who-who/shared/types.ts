export interface Session {
  id: string;
  code: string;
  name: string;
  created_at: string;
  active: boolean;
}

export interface Participant {
  id: string;
  name: string;
  session_id: string;
  photo_assigned: string | null;
  created_at: string;
}

export interface Photo {
  id: string;
  url: string;
  title?: string;
  session_id: string;
  uploaded_at: string;
}

export type SessionRequest =
  | {
      type: "CREATE_SESSION";
      requestId: string;
      name: string;
    }
  | {
      type: "JOIN_SESSION";
      requestId: string;
      code: string;
      name: string;
      isAdmin: boolean;
    };

export type ClientMessage =
  | SessionRequest
  | {
      type: "UPLOAD_PHOTOS";
      code: string;
      photos: { url: string; title?: string }[];
    }
  | { type: "ASSIGN_PHOTOS"; code: string }
  | {
      type: "ASSIGN_PHOTO_MANUALLY";
      sessionId: string;
      participantId: string;
      photoId: string;
    }
  | { type: "UNASSIGN_PHOTO"; sessionId: string; participantId: string }
  | { type: "LEAVE_ROOM"; code: string; participantId?: string }
  | { type: "END_SESSION"; code: string }
  | { type: "PING" };

export type ServerMessage =
  | {
      type: "SESSION_JOINED";
      requestId?: string;
      session: Session;
      participant: Participant | null;
      isAdmin: boolean;
    }
  | { type: "PARTICIPANTS_UPDATED"; participants: Participant[] }
  | { type: "PHOTOS_UPDATED"; photos: Photo[] }
  | { type: "SESSION_ENDED" }
  | { type: "ERROR"; requestId?: string; message: string }
  | { type: "PONG" };
