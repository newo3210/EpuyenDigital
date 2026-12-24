import {
  citizenUpsertSchema,
  filterHitsForAudience,
  formatMunicipalId,
  registrationYearBuenosAires,
  type JobPayload,
  type RegistrationStep,
  type SessionPayload,
} from "@epuyen/shared";
import type {
  BotConversationRow,
  CitizenRow,
  CompleteAnimalResult,
  KnowledgeDocumentRow,
  KnowledgeHitRow,
  KnowledgeSearchOptions,
  MessageRow,
  OrgSettingsRow,
  SessionRow,
  WorkerStore,
} from "./store.js";

// MemoryWorkerStore - in-memory fake for handler and flow tests

type JobInternal = {
  id: string;
  orgId: string | null;
  payload: JobPayload;
  status: "pending" | "processing" | "done" | "failed";
  attempts: number;
  maxAttempts: number;
  error?: string;
};

export class MemoryWorkerStore implements WorkerStore {
  jobs: JobInternal[] = [];
  messages = new Map<string, MessageRow>();
  sessions = new Map<string, SessionRow>();
  citizens: CitizenRow[] = [];
  phones = new Map<string, string>(); // phone -> citizenId
  animals: Array<{
    id: string;
    orgId: string;
    citizenId: string;
    name: string;
    municipalId: string;
    status: string;
    traitsStatus: string;
    distinctiveTraits: unknown;
    species: string;
    latitude: number | null;
    longitude: number | null;
  }> = [];
  photos: Array<{
    animalId: string;
    kind: string;
    storagePath: string;
    orgId: string;
  }> = [];
  outbounds: Array<{
    phone: string;
    text: string;
    deliveryStatus: string;
  }> = [];
  storage = new Map<string, { bytes: Uint8Array; mime: string }>();
  counters = new Map<string, number>();
  settings: OrgSettingsRow = {
    sendMode: "dry_run",
    allowlistPhones: ["5492944216586"],
    ttlHours: 24,
    privacyNoticeVersion: "v1",
    botPaused: false,
    mesaBotEnabled: true,
    botConfidenceThreshold: 0.55,
    privacyNoticeText: "Aviso de privacidad municipal.",
    outOfHoursMessage: "Fuera de horario.",
    businessHours: {
      mon: [["00:00", "23:59"]],
      tue: [["00:00", "23:59"]],
      wed: [["00:00", "23:59"]],
      thu: [["00:00", "23:59"]],
      fri: [["00:00", "23:59"]],
      sat: [["00:00", "23:59"]],
      sun: [["00:00", "23:59"]],
    },
    holidays: [],
  };
  line = {
    id: "00000000-0000-4000-8000-000000000002",
    orgId: "00000000-0000-4000-8000-000000000001",
    instance: "inspectoria",
  };
  conversations = new Map<string, BotConversationRow>();
  knowledgeDocs = new Map<string, KnowledgeDocumentRow>();
  knowledgeHits: KnowledgeHitRow[] = [];
  citizenCards: KnowledgeHitRow[] = [];
  operatorCards: KnowledgeHitRow[] = [];
  botRuns: Array<{
    id: string;
    decision: string;
    conversationId: string | null;
    audience?: string;
    sources?: unknown;
    model?: string | null;
  }> = [];
  botNotes: Array<{ conversationId: string; body: string }> = [];

  /** Per-phone async mutex chain for concurrent process_inbound */
  private lockChains = new Map<string, Promise<unknown>>();

  async claimNextJob() {
    const job = this.jobs.find((j) => j.status === "pending");
    if (!job) return null;
    job.status = "processing";
    job.attempts += 1;
    return {
      id: job.id,
      payload: job.payload,
      attempts: job.attempts,
      maxAttempts: job.maxAttempts,
    };
  }

  async markJobDone(id: string) {
    const job = this.jobs.find((j) => j.id === id);
    if (job) job.status = "done";
  }

  async markJobFailed(id: string, error: string, retry: boolean) {
    const job = this.jobs.find((j) => j.id === id);
    if (!job) return;
    job.error = error;
    job.status = retry && job.attempts < job.maxAttempts ? "pending" : "failed";
  }

  async getMessage(id: string) {
    return this.messages.get(id) ?? null;
  }

  async getOrgSettings() {
    return this.settings;
  }

  async findCitizenByPhone(_orgId: string, phone: string) {
    const id = this.phones.get(phone);
    if (!id) return null;
    return this.citizens.find((c) => c.id === id) ?? null;
  }

  async lockSession(lineId: string, phone: string) {
    return this.sessions.get(`${lineId}:${phone}`) ?? null;
  }

  async runWithSessionLock<T>(
    lineId: string,
    phone: string,
    fn: () => Promise<T>,
  ): Promise<T> {
    const key = `${lineId}:${phone}`;
    const prev = this.lockChains.get(key) ?? Promise.resolve();
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    this.lockChains.set(
      key,
      prev.then(() => gate).catch(() => gate),
    );
    await prev.catch(() => undefined);
    try {
      return await fn();
    } finally {
      release();
    }
  }

  async upsertSession(session: SessionRow) {
    this.sessions.set(`${session.lineId}:${session.phoneNormalized}`, session);
    return session;
  }

  async upsertCitizenFromPayload(params: {
    orgId: string;
    phone: string;
    payload: SessionPayload;
  }): Promise<CitizenRow> {
    const existingId = this.phones.get(params.phone);
    const existing = existingId
      ? this.citizens.find((x) => x.id === existingId) ?? null
      : null;
    const parsed = citizenUpsertSchema.parse({
      fullName: params.payload.fullName ?? existing?.fullName,
      documentId: params.payload.documentId ?? existing?.documentId,
      addressLine: params.payload.addressLine ?? existing?.addressLine,
      neighborhood:
        params.payload.neighborhood ?? existing?.neighborhood ?? null,
      latitude: params.payload.latitude ?? existing?.latitude ?? null,
      longitude: params.payload.longitude ?? existing?.longitude ?? null,
      privacyConsentAt:
        params.payload.privacyConsentAt ?? existing?.privacyConsentAt ?? null,
      phoneNormalized: params.phone,
    });

    if (existing) {
      existing.fullName = parsed.fullName;
      existing.documentId = parsed.documentId;
      existing.addressLine = parsed.addressLine;
      existing.neighborhood = parsed.neighborhood ?? null;
      existing.latitude = parsed.latitude ?? null;
      existing.longitude = parsed.longitude ?? null;
      existing.privacyConsentAt = parsed.privacyConsentAt ?? null;
      existing.privacyNoticeVersion =
        params.payload.privacyNoticeVersion ?? existing.privacyNoticeVersion;
      return existing;
    }
    const citizen: CitizenRow = {
      id: crypto.randomUUID(),
      fullName: parsed.fullName,
      documentId: parsed.documentId,
      addressLine: parsed.addressLine,
      neighborhood: parsed.neighborhood ?? null,
      latitude: parsed.latitude ?? null,
      longitude: parsed.longitude ?? null,
      privacyConsentAt: parsed.privacyConsentAt ?? null,
      privacyNoticeVersion: params.payload.privacyNoticeVersion ?? "v1",
    };
    this.citizens.push(citizen);
    this.phones.set(params.phone, citizen.id);
    return citizen;
  }

  async completeAnimalRegistration(params: {
    orgId: string;
    citizenId: string;
    payload: SessionPayload;
  }): Promise<CompleteAnimalResult> {
    if (params.payload.completedAnimalId && params.payload.completedMunicipalId) {
      return {
        animalId: params.payload.completedAnimalId,
        municipalId: params.payload.completedMunicipalId,
      };
    }
    const year = registrationYearBuenosAires();
    const key = `${params.orgId}:${year}`;
    const seq = (this.counters.get(key) ?? 0) + 1;
    this.counters.set(key, seq);
    // UX v2: municipal ID prefix always EPU (neighborhood indexing deferred)
    const municipalId = formatMunicipalId({
      barrioCode: null,
      year,
      sequence: seq,
    });
    const animalId = crypto.randomUUID();
    this.animals.push({
      id: animalId,
      orgId: params.orgId,
      citizenId: params.citizenId,
      name: params.payload.animalName ?? "?",
      municipalId,
      status: "active",
      traitsStatus: "pending",
      distinctiveTraits: null,
      species: params.payload.species ?? "other",
      latitude: params.payload.latitude ?? null,
      longitude: params.payload.longitude ?? null,
    });
    return { animalId, municipalId };
  }

  async markSessionCompleted(params: {
    sessionId: string;
    animalId: string;
    municipalId: string;
    payload: SessionPayload;
  }) {
    const session = [...this.sessions.values()].find((s) => s.id === params.sessionId);
    if (!session) throw new Error("SESSION_NOT_FOUND");
    if (session.payload.completedAnimalId) {
      return {
        animalId: session.payload.completedAnimalId,
        municipalId: session.payload.completedMunicipalId ?? params.municipalId,
        alreadyDone: true,
      };
    }
    session.step = "done";
    session.payload = {
      ...params.payload,
      completedAnimalId: params.animalId,
      completedMunicipalId: params.municipalId,
    };
    this.sessions.set(`${session.lineId}:${session.phoneNormalized}`, session);
    return {
      animalId: params.animalId,
      municipalId: params.municipalId,
      alreadyDone: false,
    };
  }

  async finalizeRegistrationCompletion(params: {
    sessionId: string;
    citizenId: string;
    payload: SessionPayload;
    photos: {
      kind: "animal" | "health_card";
      storagePath: string;
      messageId?: string;
    }[];
  }) {
    const session = [...this.sessions.values()].find((s) => s.id === params.sessionId);
    if (!session) throw new Error("SESSION_NOT_FOUND");
    if (session.payload.completedAnimalId && session.payload.completedMunicipalId) {
      return {
        animalId: session.payload.completedAnimalId,
        municipalId: session.payload.completedMunicipalId,
        alreadyDone: true,
      };
    }
    const completed = await this.completeAnimalRegistration({
      orgId: session.orgId,
      citizenId: params.citizenId,
      payload: params.payload,
    });
    for (const photo of params.photos) {
      await this.linkAnimalPhoto({
        orgId: session.orgId,
        animalId: completed.animalId,
        kind: photo.kind,
        storagePath: photo.storagePath,
        messageId: photo.messageId,
      });
    }
    return this.markSessionCompleted({
      sessionId: params.sessionId,
      animalId: completed.animalId,
      municipalId: completed.municipalId,
      payload: { ...params.payload, citizenId: params.citizenId },
    });
  }

  async enqueueJob(orgId: string | null, payload: JobPayload) {
    this.jobs.push({
      id: crypto.randomUUID(),
      orgId,
      payload,
      status: "pending",
      attempts: 0,
      maxAttempts: 5,
    });
  }

  async persistOutbound(params: {
    orgId: string;
    lineId: string;
    phone: string;
    text: string;
    deliveryStatus: "sent" | "blocked" | "simulated";
    externalId?: string;
  }) {
    this.outbounds.push({
      phone: params.phone,
      text: params.text,
      deliveryStatus: params.deliveryStatus,
    });
  }

  async getLineInstance(lineId: string) {
    if (lineId !== this.line.id) return null;
    return { instance: this.line.instance, orgId: this.line.orgId };
  }

  externalTasks = new Map<
    string,
    { publicRef: string; title: string; externalPhone: string | null; lineId: string | null }
  >();

  async getExternalTaskNotify(taskId: string) {
    return this.externalTasks.get(taskId) ?? null;
  }

  async abandonStaleTasks() {
    return 0;
  }

  async saveMedia(params: {
    orgId: string;
    path: string;
    bytes: Uint8Array;
    mime: string;
  }) {
    this.storage.set(params.path, { bytes: params.bytes, mime: params.mime });
    return params.path;
  }

  async linkAnimalPhoto(params: {
    orgId: string;
    animalId: string;
    kind: "animal" | "health_card";
    storagePath: string;
    messageId?: string;
  }) {
    this.photos.push({
      animalId: params.animalId,
      kind: params.kind,
      storagePath: params.storagePath,
      orgId: params.orgId,
    });
  }

  async updateMessageStorage(messageId: string, storagePath: string) {
    const msg = this.messages.get(messageId);
    if (msg) msg.storagePath = storagePath;
  }

  async listAnimalPhotoPaths(animalId: string) {
    return this.photos
      .filter((p) => p.animalId === animalId && p.kind === "animal")
      .map((p) => {
        const file = this.storage.get(p.storagePath);
        return { path: p.storagePath, mime: file?.mime };
      });
  }

  async readStorage(path: string, options?: { bucket?: string }) {
    const bucket = options?.bucket ?? "animal-media";
    const namespaced = this.storage.get(`${bucket}::${path}`);
    if (namespaced) return namespaced;
    if (bucket === "animal-media") {
      const legacy = this.storage.get(path);
      if (legacy) return legacy;
    }
    throw new Error("STORAGE_NOT_FOUND");
  }

  async updateAnimalTraits(params: {
    animalId: string;
    traits: unknown;
    status: "ready" | "pending_manual";
  }) {
    const animal = this.animals.find((a) => a.id === params.animalId);
    if (!animal) return;
    animal.distinctiveTraits = params.traits;
    animal.traitsStatus = params.status;
  }

  async getPendingAnimalIdForSession(sessionId: string) {
    const session = [...this.sessions.values()].find((s) => s.id === sessionId);
    return session?.payload.completedAnimalId ?? null;
  }

  async getConversationForBot(conversationId: string) {
    return this.conversations.get(conversationId) ?? null;
  }

  async hasOpenPetSession(lineId: string, phone: string) {
    const session = this.sessions.get(`${lineId}:${phone}`);
    return Boolean(session && session.step !== "done");
  }

  async searchKnowledge(_orgId: string, query: string, limit = 5, options?: KnowledgeSearchOptions) {
    const needle = query.toLowerCase();
    const matched = this.knowledgeHits.filter(
      (hit) => hit.content.toLowerCase().includes(needle) || hit.title.toLowerCase().includes(needle),
    );
    const audience = options?.audience ?? "citizen";
    const eligible = filterHitsForAudience(matched, {
      audience,
      actorAreaIds: options?.actorAreaIds ?? [],
      actorIsAdmin: Boolean(options?.actorIsAdmin),
    });
    return eligible.slice(0, limit);
  }

  async searchCitizenCards(_orgId: string, query: string, limit = 5) {
    const needle = query.toLowerCase();
    return this.citizenCards
      .filter((hit) => hit.content.toLowerCase().includes(needle) || hit.title.toLowerCase().includes(needle))
      .slice(0, limit);
  }

  async searchOperatorCards(_orgId: string, query: string, limit = 5, options?: KnowledgeSearchOptions) {
    const needle = query.toLowerCase();
    const matched = this.operatorCards.filter(
      (hit) => hit.content.toLowerCase().includes(needle) || hit.title.toLowerCase().includes(needle),
    );
    return filterHitsForAudience(matched, {
      audience: "operator",
      actorAreaIds: options?.actorAreaIds ?? [],
      actorIsAdmin: Boolean(options?.actorIsAdmin),
    }).slice(0, limit);
  }

  async setKnowledgeExtraction(
    documentId: string,
    extractedText: string | null,
    pages: Array<{ page: number; text: string }>,
    status: string,
    error: string | null,
  ) {
    const doc = this.knowledgeDocs.get(documentId);
    if (!doc) return;
    doc.extractedText = status === "ready" ? extractedText : doc.extractedText ?? null;
    doc.extractedPages = pages;
    doc.extractionStatus = status;
    doc.indexError = error;
  }

  async insertBotRun(params: {
    orgId: string;
    conversationId: string | null;
    triggerMessageId: string | null;
    decision: string;
    answer: string | null;
    sources: unknown;
    confidence: number | null;
    handoffReason: string | null;
    model?: string | null;
    audience?: string;
    actorUserId?: string | null;
  }) {
    const id = crypto.randomUUID();
    this.botRuns.push({
      id,
      decision: params.decision,
      conversationId: params.conversationId,
      audience: params.audience ?? "citizen",
      sources: params.sources,
      model: params.model ?? null,
    });
    return id;
  }

  async markPrivacyNoticeSent(conversationId: string) {
    const conv = this.conversations.get(conversationId);
    if (conv) conv.privacyNoticeSentAt = new Date().toISOString();
  }

  async markHandoff(params: { conversationId: string; sendAck: boolean }) {
    const conv = this.conversations.get(params.conversationId);
    if (!conv) return;
    conv.botState = "handoff";
    if (params.sendAck) conv.handoffAckSentAt = new Date().toISOString();
  }

  async setBotAwaitingClarification(conversationId: string, awaiting: boolean) {
    const conv = this.conversations.get(conversationId);
    if (conv) conv.botAwaitingClarification = awaiting;
  }

  async getKnowledgeDocument(documentId: string) {
    return this.knowledgeDocs.get(documentId) ?? null;
  }

  async replaceKnowledgeChunks(
    documentId: string,
    chunks: Array<{
      chunkIndex: number;
      content: string;
      metadata?: Record<string, unknown>;
      embedding?: number[] | null;
    }>,
  ) {
    const doc = this.knowledgeDocs.get(documentId);
    if (!doc) return 0;
    this.knowledgeHits = this.knowledgeHits.filter((hit) => hit.documentId !== documentId);
    for (const chunk of chunks) {
      this.knowledgeHits.push({
        chunkId: crypto.randomUUID(),
        documentId,
        title: doc.title,
        content: chunk.content,
        score: chunk.embedding?.length ? 0.95 : 0.9,
        visibility: doc.visibility,
        citizenUse: doc.citizenUse,
        internalUse: doc.internalUse,
        areaId: doc.areaId,
        shareWithAreaIds: doc.shareWithAreaIds,
        storagePath: doc.storagePath,
        isActive: doc.isActive,
        validUntil: doc.validUntil,
      });
    }
    doc.indexStatus = "ready";
    return chunks.length;
  }

  async setKnowledgeIndexStatus(documentId: string, status: string, error: string | null) {
    const doc = this.knowledgeDocs.get(documentId);
    if (!doc) return;
    doc.indexStatus = status;
    doc.indexError = error;
  }

  async createBotSummaryNote(params: { orgId: string; conversationId: string; body: string }) {
    this.botNotes.push({ conversationId: params.conversationId, body: params.body });
  }

  async updateMessageBody(messageId: string, body: string) {
    const message = this.messages.get(messageId);
    if (message) message.body = body;
  }

  // helpers for tests
  seedMessage(row: MessageRow) {
    this.messages.set(row.id, row);
  }

  seedConversation(row: BotConversationRow) {
    this.conversations.set(row.id, row);
  }

  seedSession(partial: {
    phone: string;
    step: RegistrationStep;
    payload?: SessionPayload;
    expiresAt?: Date;
  }) {
    const session: SessionRow = {
      id: crypto.randomUUID(),
      orgId: this.line.orgId,
      lineId: this.line.id,
      phoneNormalized: partial.phone,
      step: partial.step,
      payload: partial.payload ?? {},
      expiresAt: partial.expiresAt ?? new Date(Date.now() + 86_400_000),
    };
    this.sessions.set(`${session.lineId}:${session.phoneNormalized}`, session);
    return session;
  }
}
