import type { Page } from "@playwright/test";
import type { PlayerViewDto } from "../../packages/protocol/src/game.js";
import { ServerWsMessageSchema, type ClientWsMessage } from "../../packages/protocol/src/lobby.js";
import type { RoomInfo } from "../../packages/protocol/src/rooms.js";

// Observe only the player's real socket. Keep a bounded history for long sessions.
export async function watchRoom(page: Page) {
  let room: RoomInfo | undefined;
  let latest: PlayerViewDto | null = null;
  let reverse: PlayerViewDto | undefined;
  let bytes = 0;
  let compactSnapshots = 0;
  let boardBytesSaved = 0;
  let legacyBoardSize = 0;
  let snapshots = 0;
  let welcomes = 0;
  let rejection: string | null = null;
  page.on("websocket", (socket) => {
    if (!socket.url().includes("/ws/rooms/")) return;
    socket.on("framereceived", ({ payload }) => {
      if (typeof payload !== "string" || payload === "pong") return;
      const packet = ServerWsMessageSchema.parse(JSON.parse(payload));
      if (packet.type === "ACTION_REJECTED") rejection = packet.code + " " + packet.message;
      if (packet.type !== "WELCOME" && packet.type !== "ROOM_SNAPSHOT") return;
      if (packet.type === "WELCOME") welcomes++;
      room = packet.room;
      latest = packet.gameView;
      if (!latest) return;
      if (!reverse && latest.phase === "SETUP_REVERSE") reverse = latest;
      // The old room.board was the static board at setup, even after the robber moved.
      legacyBoardSize ||= Buffer.byteLength(JSON.stringify(latest.board));
      if (!room.board) {
        compactSnapshots++;
        boardBytesSaved += legacyBoardSize - 4; // JSON null replaces the duplicate
      }
      snapshots++;
      bytes += Buffer.byteLength(payload);
    });
  });
  await page.addInitScript(() => {
    const send = WebSocket.prototype.send;
    WebSocket.prototype.send = function (data: Parameters<WebSocket["send"]>[0]) {
      if (this.url.includes("/ws/rooms/")) {
        (window as unknown as { hexiaTestSocket: WebSocket }).hexiaTestSocket = this;
      }
      return send.call(this, data);
    };
  });

  return {
    get traffic() { return { snapshots, bytes, compactSnapshots, boardBytesSaved }; },
    get rejection() { return rejection; },
    get welcomes() { return welcomes; },
    async disconnect() {
      await page.evaluate(() => {
        (window as unknown as { hexiaTestSocket: WebSocket }).hexiaTestSocket.close(4101, "Connection test");
      });
    },
    get room() {
      if (!room) throw new Error("Room snapshot missing");
      return room;
    },
    get view() {
      if (!latest) throw new Error("Game snapshot missing");
      return latest;
    },
    get initialReverse() {
      if (!reverse) throw new Error("Missing second placement round");
      return reverse;
    },
    async send(message: ClientWsMessage) {
      await page.evaluate((data) => {
        (window as unknown as { hexiaTestSocket: WebSocket }).hexiaTestSocket.send(JSON.stringify(data));
      }, message);
    },
  };
}

export type ObservedRoom = Awaited<ReturnType<typeof watchRoom>>;
