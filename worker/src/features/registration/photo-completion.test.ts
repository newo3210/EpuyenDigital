import { privacyNoticeText } from "@epuyen/shared";
import { describe, expect, it } from "vitest";
import { MemoryWorkerStore } from "../../test/memory-store.js";
import {
  PET_URL,
  advanceToPhotos,
  drain,
  makeRegistrationCtx,
  receiveOnly,
  say,
  sentTexts,
} from "../../test/registration-driver.js";

// Expected copy - saving, resend and photo-required replies.
const SAVING = /guardando la foto/i;
const RESEND = "No pudimos guardar la foto, ¿podés enviarla de nuevo?";
const BROKEN_URL = "https://cdn.example/broken.jpg";

// Session lookup - the single session of the phone on the test line.
function sessionOf(store: MemoryWorkerStore, phone: string) {
  return store.sessions.get(`${store.line.id}:${phone}`);
}

// D9 - completion only with stored photos; automatic completion after "Listo" while saving.
describe("photo completion (D9)", () => {
  it("Listo with a stored photo completes and links it", async () => {
    const store = new MemoryWorkerStore();
    const ctx = makeRegistrationCtx(store);
    const phone = "5492944000101";
    await advanceToPhotos(ctx, store, phone);

    const photoId = await say(ctx, store, phone, { kind: "image", mediaUrl: PET_URL });
    await say(ctx, store, phone, { kind: "text", body: "Listo" });

    expect(store.animals).toHaveLength(1);
    expect(sessionOf(store, phone)?.step).toBe("done");
    expect(store.photos).toEqual([
      expect.objectContaining({
        animalId: store.animals[0]!.id,
        kind: "animal",
        storagePath: `${store.line.orgId}/${store.line.areaId}/${photoId}.jpg`,
      }),
    ]);
  });

  it("two stored photos then Listo links both", async () => {
    const store = new MemoryWorkerStore();
    const ctx = makeRegistrationCtx(store);
    const phone = "5492944000102";
    await advanceToPhotos(ctx, store, phone);

    await say(ctx, store, phone, { kind: "image", mediaUrl: PET_URL });
    await say(ctx, store, phone, { kind: "image", mediaUrl: PET_URL });
    await say(ctx, store, phone, { kind: "text", body: "ok" });

    expect(store.animals).toHaveLength(1);
    expect(store.photos.filter((p) => p.kind === "animal")).toHaveLength(2);
  });

  it("Listo with a pending photo says it is saving, then completes via complete_registration", async () => {
    const store = new MemoryWorkerStore();
    const ctx = makeRegistrationCtx(store);
    const phone = "5492944000103";
    await advanceToPhotos(ctx, store, phone);

    await receiveOnly(ctx, store, phone, { kind: "image", mediaUrl: PET_URL });
    await receiveOnly(ctx, store, phone, { kind: "text", body: "Listo" });
    await drain(ctx);

    expect(sentTexts(store, phone).some((text) => SAVING.test(text))).toBe(true);
    expect(store.animals).toHaveLength(1);
    expect(sessionOf(store, phone)?.step).toBe("done");
    expect(store.jobs.filter((job) => job.payload.type === "complete_registration")).toEqual([
      expect.objectContaining({ status: "done" }),
    ]);
    const municipalId = store.animals[0]!.municipalId;
    expect(sentTexts(store, phone).filter((text) => text.includes(municipalId))).toHaveLength(1);
  });

  it("the only pending photo failing after Listo asks to resend and does not complete", async () => {
    const store = new MemoryWorkerStore();
    const ctx = makeRegistrationCtx(store);
    const phone = "5492944000104";
    await advanceToPhotos(ctx, store, phone);

    await receiveOnly(ctx, store, phone, { kind: "image", mediaUrl: BROKEN_URL });
    await receiveOnly(ctx, store, phone, { kind: "text", body: "Listo" });
    const download = store.jobs.find((job) => job.payload.type === "download_media");
    download!.attempts = download!.maxAttempts - 1;
    await drain(ctx);

    expect(download!.status).toBe("failed");
    expect(sentTexts(store, phone)).toContain(RESEND);
    expect(store.animals).toHaveLength(0);
    const session = sessionOf(store, phone);
    expect(session?.step).toBe("animal_photos");
    expect(session?.payload.pendingMediaMessageIds ?? []).toEqual([]);
    expect(session?.payload.finishRequested).toBeFalsy();

    await say(ctx, store, phone, { kind: "image", mediaUrl: PET_URL });
    expect(store.animals).toHaveLength(0);
    await say(ctx, store, phone, { kind: "text", body: "Listo" });
    expect(store.animals).toHaveLength(1);
  });

  it("Listo without any photo asks for one", async () => {
    const store = new MemoryWorkerStore();
    const ctx = makeRegistrationCtx(store);
    const phone = "5492944000105";
    await advanceToPhotos(ctx, store, phone);

    await say(ctx, store, phone, { kind: "text", body: "Listo" });

    expect(store.animals).toHaveLength(0);
    expect(sentTexts(store, phone).at(-1)).toMatch(/al menos una foto/i);
  });
});

// D19 - privacy notice only at the end, version recorded on the citizen.
describe("privacy notice at completion (D19)", () => {
  it("welcome has no privacy text", async () => {
    const store = new MemoryWorkerStore();
    const ctx = makeRegistrationCtx(store);
    const phone = "5492944000106";

    await say(ctx, store, phone, { kind: "text", body: "hola" });

    expect(sentTexts(store, phone).join("\n")).not.toMatch(/privacidad|25\.326|datos personales/i);
  });

  it("completion sends the confirmation and the notice (same or next message)", async () => {
    const store = new MemoryWorkerStore();
    const ctx = makeRegistrationCtx(store);
    const phone = "5492944000107";
    await advanceToPhotos(ctx, store, phone);

    await say(ctx, store, phone, { kind: "image", mediaUrl: PET_URL });
    const before = sentTexts(store, phone).length;
    await say(ctx, store, phone, { kind: "text", body: "Listo" });

    const finalTexts = sentTexts(store, phone).slice(before);
    const confirmationIndex = finalTexts.findIndex((text) => text.includes(store.animals[0]!.municipalId));
    expect(confirmationIndex).toBeGreaterThanOrEqual(0);
    expect(finalTexts[confirmationIndex]).toContain("Luna");
    expect(finalTexts[confirmationIndex]).toContain("Ana Pérez");
    const window = finalTexts.slice(confirmationIndex, confirmationIndex + 2).join("\n");
    expect(window).toContain(privacyNoticeText("v1"));
  });

  it("stores the org privacy_notice_version on the citizen at completion", async () => {
    const store = new MemoryWorkerStore();
    const ctx = makeRegistrationCtx(store);
    const phone = "5492944000108";
    const citizen = await store.upsertCitizenFromPayload({
      orgId: store.line.orgId,
      phone,
      payload: { fullName: "Carlos Gómez", documentId: "20111222", addressLine: "Ruta 40" },
    });
    citizen.privacyNoticeVersion = null;

    await say(ctx, store, phone, { kind: "text", body: "hola" });
    for (const body of ["1", "Toby", "1", "1", "mestizo", "2", "adulto", "2", "2", "No"]) {
      await say(ctx, store, phone, { kind: "text", body });
    }
    await say(ctx, store, phone, { kind: "image", mediaUrl: PET_URL });
    await say(ctx, store, phone, { kind: "text", body: "Listo" });

    expect(store.animals).toHaveLength(1);
    expect(citizen.privacyNoticeVersion).toBe(store.settings.privacyNoticeVersion);
    expect(sentTexts(store, phone).join("\n")).toContain(privacyNoticeText("v1"));
  });
});
