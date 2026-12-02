import { KNOWLEDGE_DOCS_BUCKET } from "@epuyen/shared";
import { describe, expect, it } from "vitest";
import { MemoryEvolutionClient } from "../infrastructure/evolution/client.js";
import { MemoryWorkerStore } from "../infrastructure/memory-store.js";
import { MemoryVisionClient } from "../infrastructure/llm/vision-client.js";
import { handleSendOutbound } from "./send-outbound.js";
import type { JobContext } from "./types.js";

const DOC = "44444444-4444-4444-8444-444444444444";

function ctx(store: MemoryWorkerStore, evolution: MemoryEvolutionClient): JobContext {
  return {
    store,
    evolution,
    vision: new MemoryVisionClient(() => ({ summary: "ok", colors: [], markings: [], notableFeatures: [] })),
    petRegistryEnabled: false,
    defaultSendMode: "production",
    defaultAllowlist: [],
  };
}

describe("citizen knowledge attach on send_outbound", () => {
  it("blocks an internal file before Evolution is called", async () => {
    const store = new MemoryWorkerStore();
    store.settings.sendMode = "production";
    const evolution = new MemoryEvolutionClient();
    store.knowledgeDocs.set(DOC, {
      id: DOC,
      orgId: store.line.orgId,
      title: "Interno",
      bodyText: null,
      storagePath: `${store.line.orgId}/interno.pdf`,
      isActive: true,
      visibility: "internal",
      citizenUse: "none",
      internalUse: "summarize",
    });
    await handleSendOutbound(
      {
        type: "send_outbound",
        lineId: store.line.id,
        phone: "5492944000003",
        text: "adjunto",
        knowledgeDocumentId: DOC,
        mediaPath: "otro-archivo.pdf",
      },
      ctx(store, evolution),
    );
    expect(evolution.sent).toHaveLength(0);
    expect(store.outbounds[0]?.deliveryStatus).toBe("blocked");
  });

  it("sends a public attachable document when send mode allows it", async () => {
    const store = new MemoryWorkerStore();
    store.settings.sendMode = "production";
    const evolution = new MemoryEvolutionClient();
    store.knowledgeDocs.set(DOC, {
      id: DOC,
      orgId: store.line.orgId,
      title: "Formulario",
      bodyText: null,
      storagePath: `${store.line.orgId}/form.pdf`,
      isActive: true,
      visibility: "public_guidance",
      citizenUse: "attach",
      internalUse: "attach",
    });
    const storagePath = `${store.line.orgId}/form.pdf`;
    const bytes = new TextEncoder().encode("formulario-publico");
    store.storage.set(`${KNOWLEDGE_DOCS_BUCKET}::${storagePath}`, {
      bytes,
      mime: "application/pdf",
    });
    await handleSendOutbound(
      {
        type: "send_outbound",
        lineId: store.line.id,
        phone: "5492944000003",
        text: "formulario",
        knowledgeDocumentId: DOC,
        mediaPath: "otro-archivo.pdf",
      },
      ctx(store, evolution),
    );
    expect(evolution.sent).toHaveLength(1);
    expect(evolution.sent[0]?.byteLength).toBe(bytes.byteLength);
    expect(evolution.sent[0]?.fileName).toBe("form.pdf");
    expect(evolution.sent[0]?.mediaPath).toBeUndefined();
  });

  it("blocks a storage key that has no knowledge document id", async () => {
    const store = new MemoryWorkerStore();
    store.settings.sendMode = "production";
    const evolution = new MemoryEvolutionClient();
    await handleSendOutbound(
      {
        type: "send_outbound",
        lineId: store.line.id,
        phone: "5492944000003",
        text: "adjunto",
        mediaPath: `${store.line.orgId}/huerfano.pdf`,
      },
      ctx(store, evolution),
    );
    expect(evolution.sent).toHaveLength(0);
    expect(store.outbounds[0]?.deliveryStatus).toBe("blocked");
  });
});
