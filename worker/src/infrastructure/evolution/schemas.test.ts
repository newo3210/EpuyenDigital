import { describe, expect, it } from "vitest";
import { mediaRefFromRaw } from "./schemas.js";

// Stored envelope - sanitized webhook body as persisted in messages.raw by the ingest route.
const storedRaw = {
  event: "messages.upsert",
  instance: "inspectoria",
  data: {
    key: { remoteJid: "5492944000001@s.whatsapp.net", fromMe: false, id: "3EB0A1B2C3D4E5F60002" },
    pushName: "Vecina",
    message: {
      imageMessage: {
        url: "https://mmg.whatsapp.net/o1/v/t62.7118-24/f1/m231/inbound.enc",
        mimetype: "image/jpeg",
        mediaKey: { "0": 1, "1": 2, "2": 3, "3": 4 },
      },
    },
    messageType: "imageMessage",
  },
};

// mediaRefFromRaw - key + content extraction for getBase64FromMediaMessage.
describe("mediaRefFromRaw", () => {
  it("returns the key and the message content unchanged", () => {
    expect(mediaRefFromRaw(storedRaw)).toEqual({
      key: { remoteJid: "5492944000001@s.whatsapp.net", fromMe: false, id: "3EB0A1B2C3D4E5F60002" },
      message: storedRaw.data.message,
    });
  });

  it.each([
    ["null raw", null],
    ["no data", { event: "messages.upsert" }],
    ["no key id", { data: { key: { remoteJid: "x", fromMe: false }, message: {} } }],
    ["no message content", { data: { key: storedRaw.data.key } }],
  ])("returns null for %s", (_label, raw) => {
    expect(mediaRefFromRaw(raw)).toBeNull();
  });
});
