import { expect, test } from "@playwright/test";
import {
  CreateRoomResponseSchema, JoinRoomResponseSchema, PROTOCOL_VERSION,
  ServerWsMessageSchema, type ClientWsMessage, type ServerWsMessage,
} from "../../packages/protocol/src/index.js";

/** A real second client, without the UI guards. No access to Worker storage. */
function connect(base: string, code: string, sessionToken: string, singleBoard = false) {
  const ws = new WebSocket(base.replace(/^http/, "ws") + "/ws/rooms/" + code);
  const send = (intent: ClientWsMessage) => ws.send(JSON.stringify(intent));
  const queue: ServerWsMessage[] = [];
  ws.addEventListener("open", () => send({
    type: "HELLO", sessionToken, protocolVersion: PROTOCOL_VERSION, ...(singleBoard ? { singleBoard } : {}),
  }));
  ws.addEventListener("message", (e) => {
    if (e.data !== "pong") queue.push(ServerWsMessageSchema.parse(JSON.parse(e.data)));
  });
  async function next<T extends ServerWsMessage["type"]>(type: T) {
    await expect.poll(() => queue.length, { intervals: [10, 25, 50] }).toBeGreaterThan(0);
    const message = queue.shift()!;
    expect(message.type).toBe(type);
    return message as Extract<ServerWsMessage, { type: T }>;
  }
  return { send, next, close: () => ws.close() };
}

test("protects the roster, rejects stale moves and recovers the active seat without replaying it", async ({
  baseURL, request,
}) => {
  const host = CreateRoomResponseSchema.parse(await (await request.post("/api/rooms", {
    data: { playerName: "Ariadna" },
  })).json());
  const code = host.room.roomCode;
  const guest = JoinRoomResponseSchema.parse(await (await request.post(`/api/rooms/${code}/join`, {
    data: { playerName: "Belén" },
  })).json());
  const open = () => connect(baseURL!, code, host.session.sessionToken, true);
  let client = open();
  try {
    await client.next("WELCOME");
    client.send({ type: "LOBBY_UPDATE_CONFIG", config: { randomTurnOrder: false } });
    await client.next("ROOM_SNAPSHOT");
    client.send({ type: "LOBBY_START_GAME" });
    const first = await client.next("ROOM_SNAPSHOT");
    const revision = first.revision;
    expect(first.room.board).toBeNull();
    expect(first.gameView?.revision).toBe(revision);
    expect(first.gameView?.events[0]?.revision).toBe(revision);
    const targetPlayerId = guest.session.playerId;
    for (const type of ["LOBBY_KICK_PLAYER", "LOBBY_TRANSFER_HOST"] as const) {
      client.send({ type, targetPlayerId });
      expect((await client.next("ERROR")).code).toBe("UNAUTHORIZED");
    }
    client.send({ type: "LOBBY_LEAVE" });
    expect((await client.next("ERROR")).code).toBe("UNAUTHORIZED");

    const action = {
      type: "GAME_ACTION", actionId: "test-setup-once", expectedRevision: revision,
      action: { type: "PLACE_INITIAL_SETTLEMENT", vertexId: first.gameView!.legalVertices[0]! },
    } as const;
    client.send({ ...action, expectedRevision: revision - 1 });
    expect((await client.next("ACTION_REJECTED")).code).toBe("STALE_REVISION");
    const refreshed = await client.next("ROOM_SNAPSHOT");
    expect(refreshed.revision).toBe(revision);
    expect(refreshed.room.board).toBeNull();
    expect(refreshed.gameView?.board).toEqual(first.gameView?.board);
    client.send(action);
    const accepted = await client.next("ROOM_SNAPSHOT");
    expect(accepted.acceptedActionId).toBe(action.actionId);
    expect(accepted.revision).toBe(revision + 1);
    client.close();

    client = open();
    const resumed = await client.next("WELCOME");
    expect(resumed.room.players).toHaveLength(2);
    expect(resumed.room.board).toBeNull();
    expect(resumed.gameView).toEqual(accepted.gameView);
    expect(resumed.gameView?.activePlayerId).toBe(host.session.playerId);
    expect(resumed.gameView?.legalEdges.length).toBeGreaterThan(0);
    client.send(action);
    const replay = await client.next("ROOM_SNAPSHOT");
    expect(replay.revision).toBe(revision + 1);
    expect(replay.room.board).toBeNull();
    expect(replay.acceptedActionId).toBe(action.actionId);

    const road = { type: "PLACE_INITIAL_ROAD", edgeId: resumed.gameView!.legalEdges[0]! } as const;
    client.send({ ...action, action: road, expectedRevision: replay.revision });
    expect((await client.next("ACTION_REJECTED")).code).toBe("INVALID_MESSAGE");
    client.send({ ...action, action: road, expectedRevision: replay.revision, actionId: "test-next-road" });
    const next = await client.next("ROOM_SNAPSHOT");
    expect(next.revision).toBe(revision + 2);
    expect(next.gameView?.activePlayerId).toBe(targetPlayerId);
    expect(next.gameView?.revision).toBe(next.room.revision);
  } finally {
    client.close();
  }
});

test("supports a legacy and a single-board connection in the same game", async ({ baseURL, request }) => {
  const host = CreateRoomResponseSchema.parse(await (await request.post("/api/rooms", {
    data: { playerName: "Ada" },
  })).json());
  const code = host.room.roomCode;
  const guest = JoinRoomResponseSchema.parse(await (await request.post(`/api/rooms/${code}/join`, {
    data: { playerName: "Leo" },
  })).json());

  const legacy = connect(baseURL!, code, host.session.sessionToken);
  let modern: ReturnType<typeof connect> | undefined;
  try {
    await legacy.next("WELCOME");
    modern = connect(baseURL!, code, guest.session.sessionToken, true);
    await modern.next("WELCOME");
    await legacy.next("ROOM_SNAPSHOT");
    legacy.send({ type: "LOBBY_START_GAME" });
    const first = await legacy.next("ROOM_SNAPSHOT");
    const second = await modern.next("ROOM_SNAPSHOT");
    expect(first.room.board?.hexes.length).toBeGreaterThan(0);
    expect(first.room.board).toEqual(first.gameView?.board);
    expect(second.room.board).toBeNull();
    expect(second.gameView?.board).toEqual(first.room.board);
    expect(second.gameView?.viewerPlayerId).toBe(guest.session.playerId);
    expect(second.revision).toBe(first.revision);
    expect(second.gameView?.players).toEqual(first.gameView?.players);
    expect(second.gameView?.legalVertices.length === 0)
      .not.toBe(first.gameView?.legalVertices.length === 0);
  } finally {
    modern?.close();
    legacy.close();
  }
});
