import test from "node:test";
import assert from "node:assert/strict";
import WebSocket from "ws";
import { createImposterServer } from "../src/index";
import { WordService } from "../src/services/wordService";
import type { ClientView, ServerMessage } from "../../shared/types";

class TestClient {
  ws: WebSocket;
  messages: ServerMessage[] = [];
  latestState: ClientView | null = null;
  private waiters: Array<(msg: ServerMessage) => void> = [];

  constructor(url: string) {
    this.ws = new WebSocket(url, {
      headers: { Origin: "http://localhost:5103" },
    });
    this.ws.on("message", (raw) => {
      const msg = JSON.parse(raw.toString()) as ServerMessage;
      this.messages.push(msg);
      if (msg.type === "STATE") {
        this.latestState = msg.view;
      }
      const next = this.waiters.shift();
      if (next) next(msg);
    });
  }

  async open(): Promise<void> {
    if (this.ws.readyState === WebSocket.OPEN) return;
    await new Promise<void>((resolve, reject) => {
      this.ws.once("open", () => resolve());
      this.ws.once("error", reject);
    });
  }

  send(data: unknown) {
    this.ws.send(JSON.stringify(data));
  }

  async waitFor(
    predicate: (msg: ServerMessage) => boolean,
    timeoutMs = 2000,
  ): Promise<ServerMessage> {
    const existing = this.messages.find(predicate);
    if (existing) {
      this.messages = this.messages.slice(this.messages.indexOf(existing) + 1);
      return existing;
    }

    return await new Promise<ServerMessage>((resolve, reject) => {
      const timer = setTimeout(
        () => reject(new Error("Timed out waiting for WS message")),
        timeoutMs,
      );
      const check = (msg: ServerMessage) => {
        if (predicate(msg)) {
          clearTimeout(timer);
          this.messages = this.messages.filter((m) => m !== msg);
          resolve(msg);
        } else {
          this.waiters.push(check);
        }
      };
      this.waiters.push(check);
    });
  }

  close() {
    this.ws.close();
  }
}

test("Full multiplayer WebSocket loop: create, join, clamp, hints toggle, reveal privacy, refresh, end game", async () => {
  const { httpServer, wss, store } = createImposterServer({
    wordService: new WordService({ apiEnabled: false }),
  });

  await new Promise<void>((resolve) => httpServer.listen(0, "127.0.0.1", resolve));
  const addr = httpServer.address() as { port: number };
  const wsUrl = `ws://127.0.0.1:${addr.port}/ws`;

  const host = new TestClient(wsUrl);
  const p2 = new TestClient(wsUrl);
  const p3 = new TestClient(wsUrl);
  const p4 = new TestClient(wsUrl);

  try {
    await Promise.all([host.open(), p2.open(), p3.open(), p4.open()]);

    // 1. Host creates room
    host.send({
      type: "CREATE_ROOM",
      name: "Alice",
      config: {
        maxPlayers: 6,
        imposterCount: 2,
        hintsEnabled: true,
        selectedCategories: ["animals", "food"],
      },
    });
    const hostStateMsg = await host.waitFor((m) => m.type === "STATE");
    assert.equal(hostStateMsg.type, "STATE");
    const roomCode = hostStateMsg.view.room.code;
    assert.equal(roomCode.length, 4);

    // 2. Three players join
    p2.send({ type: "JOIN_ROOM", code: roomCode, name: "Bob" });
    await p2.waitFor((m) => m.type === "STATE");

    p3.send({ type: "JOIN_ROOM", code: roomCode, name: "Cara" });
    await p3.waitFor((m) => m.type === "STATE");

    p4.send({ type: "JOIN_ROOM", code: roomCode, name: "Dan" });
    const p4Lobby = await p4.waitFor((m) => m.type === "STATE");
    assert.equal(p4Lobby.type, "STATE");
    assert.equal(p4Lobby.view.room.players.length, 4);
    assert.equal(p4Lobby.view.room.imposterCount, 2);

    // 3. Host toggles hints OFF and updates imposter count to 1
    host.send({
      type: "UPDATE_CONFIG",
      config: { hintsEnabled: false, imposterCount: 1, selectedCategories: ["animals"] },
    });
    await p4.waitFor(
      (m) =>
        m.type === "STATE" &&
        m.view.room.hintsEnabled === false &&
        m.view.room.imposterCount === 1,
    );

    // 4. Host starts game (Round 1)
    host.send({ type: "START_GAME" });
    const round1Views = await Promise.all([
      host.waitFor((m) => m.type === "STATE" && m.view.room.roundNumber === 1),
      p2.waitFor((m) => m.type === "STATE" && m.view.room.roundNumber === 1),
      p3.waitFor((m) => m.type === "STATE" && m.view.room.roundNumber === 1),
      p4.waitFor((m) => m.type === "STATE" && m.view.room.roundNumber === 1),
    ]);

    const privs = round1Views.map((m) => {
      assert.equal(m.type, "STATE");
      return m.view.you!.private!;
    });
    const imposterPrivs = privs.filter((pr) => pr.isImposter);
    const wordPrivs = privs.filter((pr) => !pr.isImposter);
    assert.equal(imposterPrivs.length, 1);
    assert.equal(wordPrivs.length, 3);
    assert.equal(imposterPrivs[0].hint, null); // hints OFF
    assert.equal(imposterPrivs[0].word, undefined);

    const round1Word = wordPrivs[0].word!;
    assert.ok(round1Word);
    assert.equal(wordPrivs[0].category, "Animals");
    assert.ok(wordPrivs.every((w) => w.word === round1Word));

    // 5. Turn hints ON? Can't update config in ACTIVE, verify error
    host.send({ type: "UPDATE_CONFIG", config: { hintsEnabled: true } });
    const errMsg = await host.waitFor((m) => m.type === "ERROR");
    assert.equal(errMsg.type, "ERROR");

    // 6. Simulate accidental page refresh for player 2
    const p2Token = p2.latestState!.you!.sessionToken;
    const p2Refreshed = new TestClient(wsUrl);
    await p2Refreshed.open();
    p2Refreshed.send({ type: "RECONNECT", sessionToken: p2Token });
    const reconnected = await p2Refreshed.waitFor(
      (m) => m.type === "STATE" && m.view.room.roundNumber === 1,
    );
    assert.equal(reconnected.type, "STATE");
    assert.equal(reconnected.view.you!.name, "Bob");
    p2.close();
    await new Promise((resolve) => setTimeout(resolve, 20));
    assert.equal(
      store
        .getRoom(roomCode)!
        .players.find((player) => player.name === "Bob")!.connected,
      true,
    );

    // 7. Host starts Next Round -> word is different from Round 1
    host.send({ type: "NEXT_ROUND" });
    const round2Host = await host.waitFor(
      (m) => m.type === "STATE" && m.view.room.roundNumber === 2,
    );
    assert.equal(round2Host.type, "STATE");
    const round2P2 = await p2Refreshed.waitFor(
      (m) => m.type === "STATE" && m.view.room.roundNumber === 2,
    );
    assert.equal(round2P2.type, "STATE");
    if (!round2P2.view.you!.private!.isImposter) {
      assert.notEqual(round2P2.view.you!.private!.word, round1Word);
    }

    // 8. Host ends game -> players receive GAME_ENDED_BY_HOST
    host.send({ type: "END_GAME" });
    const endedP3 = await p3.waitFor((m) => m.type === "GAME_ENDED_BY_HOST");
    const endedP4 = await p4.waitFor((m) => m.type === "GAME_ENDED_BY_HOST");
    const endedP2 = await p2Refreshed.waitFor((m) => m.type === "GAME_ENDED_BY_HOST");
    assert.equal(endedP3.type, "GAME_ENDED_BY_HOST");
    assert.equal(endedP4.type, "GAME_ENDED_BY_HOST");
    assert.equal(endedP2.type, "GAME_ENDED_BY_HOST");

    assert.equal(store.getRoom(roomCode), undefined);
    p2Refreshed.close();
  } finally {
    host.close();
    p2.close();
    p3.close();
    p4.close();
    store.destroy();
    wss.close();
    httpServer.close();
  }
});

test("PURGE_SERVER clears rooms and returns every connected client to home", async () => {
  const { httpServer, wss, store } = createImposterServer({
    wordService: new WordService({ apiEnabled: false }),
  });

  await new Promise<void>((resolve) => httpServer.listen(0, "127.0.0.1", resolve));
  const addr = httpServer.address() as { port: number };
  const wsUrl = `ws://127.0.0.1:${addr.port}/ws`;
  const host = new TestClient(wsUrl);
  const player = new TestClient(wsUrl);

  try {
    await Promise.all([host.open(), player.open()]);
    host.send({
      type: "CREATE_ROOM",
      name: "Alice",
      config: {
        maxPlayers: 4,
        imposterCount: 1,
        hintsEnabled: false,
        selectedCategories: ["animals"],
      },
    });
    const created = await host.waitFor((msg) => msg.type === "STATE");
    assert.equal(created.type, "STATE");

    player.send({
      type: "JOIN_ROOM",
      code: created.view.room.code,
      name: "Bob",
    });
    await player.waitFor((msg) => msg.type === "STATE");

    host.send({ type: "PURGE_SERVER" });
    const [hostPurged, playerPurged] = await Promise.all([
      host.waitFor((msg) => msg.type === "PURGED"),
      player.waitFor((msg) => msg.type === "PURGED"),
    ]);
    assert.equal(hostPurged.type, "PURGED");
    assert.equal(playerPurged.type, "PURGED");
    assert.equal(store.getRoom(created.view.room.code), undefined);
  } finally {
    host.close();
    player.close();
    store.destroy();
    wss.close();
    httpServer.close();
  }
});
