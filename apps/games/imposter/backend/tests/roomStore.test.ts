import test from "node:test";
import assert from "node:assert/strict";
import { RoomStore } from "../src/store/roomStore";
import { WordService } from "../src/services/wordService";

function makeStore(hostGraceMs = 5000) {
  const broadcasts: string[] = [];
  const store = new RoomStore(
    (room) => {
      broadcasts.push(room.code);
    },
    {
      wordService: new WordService({ apiEnabled: false }),
      hostGraceMs,
    },
  );
  return { store, broadcasts };
}

test("Room creation validates inputs, enforces 3-20 player limits, and clamps imposters", async () => {
  const { store } = makeStore();

  const emptyName = await store.handleMessage(null, {
    type: "CREATE_ROOM",
    name: "   ",
    config: {
      maxPlayers: 8,
      imposterCount: 1,
      hintsEnabled: true,
      selectedCategories: ["animals"],
    },
  });
  assert.equal(emptyName.error, "Please enter your name");

  const noCat = await store.handleMessage(null, {
    type: "CREATE_ROOM",
    name: "Alice",
    config: {
      maxPlayers: 8,
      imposterCount: 1,
      hintsEnabled: true,
      selectedCategories: [],
    },
  });
  assert.equal(noCat.error, "Select at least one category");

  // Clamps maxPlayers up to 20 and imposterCount below maxPlayers
  const created = await store.handleMessage(null, {
    type: "CREATE_ROOM",
    name: "Alice",
    config: {
      maxPlayers: 50,
      imposterCount: 25,
      hintsEnabled: false,
      selectedCategories: ["animals", "food"],
    },
  });
  assert.ok(created.room && created.player);
  assert.equal(created.room.maxPlayers, 20);
  assert.equal(created.room.requestedImposters, 19);
  assert.equal(store.getEffectiveImposterCount(created.room), 0); // 1 player in room

  store.destroy();
});

test("PURGE_SERVER clears every room and invalidates its session tokens", async () => {
  const { store } = makeStore();
  const created = await store.handleMessage(null, {
    type: "CREATE_ROOM",
    name: "Alice",
    config: {
      maxPlayers: 8,
      imposterCount: 1,
      hintsEnabled: false,
      selectedCategories: ["animals"],
    },
  });
  assert.ok(created.room && created.player);

  const purged = await store.handleMessage(null, { type: "PURGE_SERVER" });
  assert.equal(purged.purged, true);
  assert.equal(store.getRoom(created.room.code), undefined);

  const reconnect = await store.handleMessage(created.player.sessionToken, {
    type: "UPDATE_CONFIG",
    config: { hintsEnabled: true },
  });
  assert.equal(reconnect.error, "Invalid session");
  store.destroy();
});

test("Joining validates code, duplicate names, full rooms, and clamps imposters on join/leave", async () => {
  const { store } = makeStore();
  const created = await store.handleMessage(null, {
    type: "CREATE_ROOM",
    name: "Host",
    config: {
      maxPlayers: 4,
      imposterCount: 3,
      hintsEnabled: true,
      selectedCategories: ["places"],
    },
  });
  const room = created.room!;
  const host = created.player!;

  // Invalid code
  const badCode = await store.handleMessage(null, {
    type: "JOIN_ROOM",
    code: "ZZZZ",
    name: "Bob",
  });
  assert.equal(badCode.error, "Room not found");

  // Duplicate name (case-insensitive)
  const dup = await store.handleMessage(null, {
    type: "JOIN_ROOM",
    code: room.code,
    name: "host",
  });
  assert.equal(dup.error, "Name already taken in this room");

  // Join 3 players (total 4)
  const p2 = await store.handleMessage(null, {
    type: "JOIN_ROOM",
    code: room.code,
    name: "Bob",
  });
  assert.equal(store.getEffectiveImposterCount(room), 1); // 2 players -> max 1

  const p3 = await store.handleMessage(null, {
    type: "JOIN_ROOM",
    code: room.code,
    name: "Cara",
  });
  assert.equal(store.getEffectiveImposterCount(room), 2); // 3 players -> max 2

  const p4 = await store.handleMessage(null, {
    type: "JOIN_ROOM",
    code: room.code,
    name: "Dan",
  });
  assert.equal(store.getEffectiveImposterCount(room), 3); // 4 players -> 3

  // 5th player rejected because maxPlayers = 4
  const full = await store.handleMessage(null, {
    type: "JOIN_ROOM",
    code: room.code,
    name: "Eve",
  });
  assert.equal(full.error, "Room is full");

  // Player leaves -> imposter count automatically clamps down to 2 (3 players - 1)
  await store.handleMessage(p4.player!.sessionToken, { type: "LEAVE_ROOM" });
  assert.equal(room.players.length, 3);
  assert.equal(store.getEffectiveImposterCount(room), 2);
  assert.equal(room.requestedImposters, 2);

  // Start game works with 3 players and assigns private roles without leaking words to imposters
  const started = await store.handleMessage(host.sessionToken, {
    type: "START_GAME",
  });
  assert.ok(started.room);
  assert.equal(room.phase, "ACTIVE");

  // Joining an already started game is rejected
  const late = await store.handleMessage(null, {
    type: "JOIN_ROOM",
    code: room.code,
    name: "Frank",
  });
  assert.equal(late.error, "Game already in progress");

  // Check privacy per player
  const privates = [host, p2.player!, p3.player!].map((pl) =>
    store.buildPrivate(room, pl)!,
  );
  const imposters = privates.filter((pr) => pr.isImposter);
  const civilians = privates.filter((pr) => !pr.isImposter);
  assert.equal(imposters.length, 2);
  assert.equal(civilians.length, 1);

  for (const imp of imposters) {
    assert.equal(imp.word, undefined);
    assert.equal(imp.category, undefined);
    assert.ok(imp.hint && imp.hint.length > 0);
  }
  for (const civ of civilians) {
    assert.ok(civ.word && civ.word.length > 0);
    assert.equal(civ.category, "Places");
    assert.equal(civ.hint, undefined);
  }

  store.destroy();
});

test("Host disconnect grace timer promotes next connected player when host does not return", async () => {
  const { store } = makeStore(40);
  const created = await store.handleMessage(null, {
    type: "CREATE_ROOM",
    name: "Alice",
    config: {
      maxPlayers: 6,
      imposterCount: 1,
      hintsEnabled: false,
      selectedCategories: ["sports"],
    },
  });
  const room = created.room!;
  const host = created.player!;

  const p2 = await store.handleMessage(null, {
    type: "JOIN_ROOM",
    code: room.code,
    name: "Bob",
  });

  store.setConnected(host.sessionToken, false);
  assert.equal(host.connected, false);
  assert.equal(room.hostId, host.id);

  await new Promise((r) => setTimeout(r, 70));
  assert.equal(room.hostId, p2.player!.id);
  assert.equal(p2.player!.isHost, true);
  assert.equal(host.isHost, false);

  store.destroy();
});
