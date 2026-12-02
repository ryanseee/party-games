import assert from "node:assert/strict";
import test from "node:test";
import WebSocket from "ws";
import type { ServerMessage } from "../../shared/types";
import { createWhoWhoServer } from "../src";

class TestClient {
  private readonly ws: WebSocket;
  private messages: ServerMessage[] = [];
  private waiters: Array<{
    predicate: (message: ServerMessage) => boolean;
    resolve: (message: ServerMessage) => void;
    timeout: ReturnType<typeof setTimeout>;
  }> = [];

  constructor(url: string) {
    this.ws = new WebSocket(url, {
      headers: { Origin: "http://localhost:5101" },
    });
    this.ws.on("message", (raw) => {
      const message = JSON.parse(raw.toString()) as ServerMessage;
      const waiterIndex = this.waiters.findIndex((waiter) =>
        waiter.predicate(message),
      );
      if (waiterIndex >= 0) {
        const [waiter] = this.waiters.splice(waiterIndex, 1);
        clearTimeout(waiter.timeout);
        waiter.resolve(message);
      } else {
        this.messages.push(message);
      }
    });
  }

  open() {
    if (this.ws.readyState === WebSocket.OPEN) return Promise.resolve();
    return new Promise<void>((resolve, reject) => {
      this.ws.once("open", resolve);
      this.ws.once("error", reject);
    });
  }

  send(message: unknown) {
    this.ws.send(JSON.stringify(message));
  }

  waitFor(predicate: (message: ServerMessage) => boolean) {
    const existingIndex = this.messages.findIndex(predicate);
    if (existingIndex >= 0) {
      return Promise.resolve(this.messages.splice(existingIndex, 1)[0]);
    }

    return new Promise<ServerMessage>((resolve, reject) => {
      const timeout = setTimeout(
        () => reject(new Error("Timed out waiting for WebSocket message")),
        2_000,
      );
      this.waiters.push({
        predicate,
        resolve,
        timeout,
      });
    });
  }

  terminate() {
    this.ws.terminate();
  }
}

test("Who Who creates and joins sessions over WebSocket", async () => {
  const { httpServer, wss } = createWhoWhoServer();
  await new Promise<void>((resolve) =>
    httpServer.listen(0, "127.0.0.1", resolve),
  );
  const address = httpServer.address();
  assert.ok(address && typeof address !== "string");
  const baseUrl = `http://127.0.0.1:${address.port}`;
  const wsUrl = `ws://127.0.0.1:${address.port}/ws`;
  const admin = new TestClient(wsUrl);
  const player = new TestClient(wsUrl);

  try {
    const disallowed = new WebSocket(wsUrl, {
      headers: { Origin: "https://unlisted.example" },
    });
    const rejectedStatus = await new Promise<number>((resolve, reject) => {
      disallowed.once("unexpected-response", (_request, response) => {
        response.resume();
        resolve(response.statusCode ?? 0);
      });
      disallowed.once("open", () =>
        reject(new Error("Disallowed WebSocket origin was accepted")),
      );
      disallowed.once("error", reject);
    });
    assert.equal(rejectedStatus, 403);

    const health = await fetch(`${baseUrl}/health`);
    assert.equal(health.status, 200);
    assert.equal((await health.json()).service, "whowho-api");
    assert.equal(
      (
        await fetch(`${baseUrl}/api/sessions`, {
          method: "POST",
        })
      ).status,
      404,
    );

    await Promise.all([admin.open(), player.open()]);
    admin.send({
      type: "CREATE_SESSION",
      requestId: "create-1",
      name: "Team night",
    });
    const created = await admin.waitFor(
      (message) =>
        message.type === "SESSION_JOINED" && message.requestId === "create-1",
    );
    assert.equal(created.type, "SESSION_JOINED");
    assert.equal(created.isAdmin, true);
    assert.match(created.session.code, /^[A-Z0-9]{6}$/);

    player.send({
      type: "JOIN_SESSION",
      requestId: "join-1",
      code: created.session.code,
      name: "Alex",
      isAdmin: false,
    });
    const joined = await player.waitFor(
      (message) =>
        message.type === "SESSION_JOINED" && message.requestId === "join-1",
    );
    assert.equal(joined.type, "SESSION_JOINED");
    assert.equal(joined.participant?.name, "Alex");
    const updated = await admin.waitFor(
      (message) =>
        message.type === "PARTICIPANTS_UPDATED" &&
        message.participants.some((participant) => participant.name === "Alex"),
    );
    assert.equal(updated.type, "PARTICIPANTS_UPDATED");

    player.send({ type: "PING" });
    assert.equal(
      (await player.waitFor((message) => message.type === "PONG")).type,
      "PONG",
    );
  } finally {
    admin.terminate();
    player.terminate();
    const websocketServerClosed = new Promise<void>((resolve, reject) => {
      wss.close((error) => (error ? reject(error) : resolve()));
    });
    const httpServerClosed = new Promise<void>((resolve, reject) => {
      httpServer.close((error) => (error ? reject(error) : resolve()));
    });
    httpServer.closeAllConnections();
    await Promise.all([websocketServerClosed, httpServerClosed]);
  }
});
