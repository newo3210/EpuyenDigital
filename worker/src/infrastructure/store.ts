import type { JobPayload, RegistrationStep, SessionPayload } from "@epuyen/shared";
import type { WorkerErrorLogEntry } from "./error-log.js";
import type { EvolutionMediaRef, LineConnectionState } from "./evolution/schemas.js";

// Worker store - persistence ports for registration jobs

export type MessageRow = {
  id: string;
  orgId: string;
  areaId: string;
  lineId: string;
  phoneNormalized: string;
  kind: string;
  body: string | null;
  mediaUrl: string | null;
  mediaMime: string | null;
  /** Key + message content from `messages.raw`, used to download media through Evolution. */
  mediaRef: EvolutionMediaRef | null;
  latitude: number | null;
  longitude: number | null;
  storagePath: string | null;
};

export type SessionRow = {
  id: string;
  orgId: string;
  lineId: string;
  phoneNormalized: string;
  step: RegistrationStep;
  payload: SessionPayload;
  expiresAt: Date;
};

export type CitizenRow = {
  id: string;
  fullName: string | null;
  documentId: string | null;
  addressLine: string | null;
  neighborhood: string | null;
  latitude: number | null;
  longitude: number | null;
  privacyConsentAt: string | null;
  privacyNoticeVersion: string | null;
};

export type OrgSettingsRow = {
  sendMode: "dry_run" | "allowlist" | "production";
  allowlistPhones: string[];
  ttlHours: number;
  privacyNoticeVersion: string;
};

// Outbound row - bot message audit; `sent` keeps the Evolution id, other statuses use `job:<jobId>`.
export type OutboundRow = {
  orgId: string;
  lineId: string;
  phone: string;
  text: string;
  deliveryStatus: "sent" | "blocked" | "simulated" | "failed";
  externalId: string;
  errorCode?: string | null;
};

// Health line - what the connection poll needs per WhatsApp line.
export type HealthLine = {
  id: string;
  orgId: string;
  instance: string;
};

// Health store - heartbeat and connection-state writes (SQL service-role functions).
export type HealthStore = {
  listLines(): Promise<HealthLine[]>;
  recordHeartbeat(params: { orgId: string; workerId: string; version: string }): Promise<void>;
  recordLineConnectionState(lineId: string, state: LineConnectionState): Promise<void>;
};

export type CompleteAnimalResult = {
  animalId: string;
  municipalId: string;
};

export type WorkerStore = {
  claimNextJob(): Promise<{ id: string; payload: JobPayload; attempts: number; maxAttempts: number } | null>;
  markJobDone(id: string): Promise<void>;
  /** Back to `pending` with `available_at = now() + delayMs`. */
  retryJob(id: string, error: string, delayMs: number): Promise<void>;
  /** Terminal failure through SQL `fail_job_final` (status `failed`, error truncated). */
  failJobFinal(id: string, error: string): Promise<void>;
  /** Redacted `error_logs` row (`source = 'worker'`, trace id = job id). */
  logWorkerError(entry: WorkerErrorLogEntry): Promise<void>;
  getMessage(id: string): Promise<MessageRow | null>;
  getOrgSettings(orgId: string): Promise<OrgSettingsRow>;
  findCitizenByPhone(orgId: string, phone: string): Promise<CitizenRow | null>;
  /** Load session under row lock (SQL FOR UPDATE / memory mutex scope). */
  lockSession(lineId: string, phone: string): Promise<SessionRow | null>;
  /**
   * Serialize process_inbound for one phone. Memory: async mutex.
   * Supabase: claim_session_processing lease for the critical section duration.
   */
  runWithSessionLock<T>(
    lineId: string,
    phone: string,
    fn: () => Promise<T>,
  ): Promise<T>;
  upsertSession(session: SessionRow): Promise<SessionRow>;
  upsertCitizenFromPayload(params: {
    orgId: string;
    phone: string;
    payload: SessionPayload;
  }): Promise<CitizenRow>;
  /** Atomic completion (SQL `finalize_registration_completion`): animal once, photos linked, session done. */
  finalizeRegistrationCompletion(params: {
    sessionId: string;
    citizenId: string;
    payload: SessionPayload;
    photos: {
      kind: "animal" | "health_card";
      storagePath: string;
      messageId?: string;
    }[];
  }): Promise<CompleteAnimalResult & { alreadyDone: boolean }>;
  enqueueJob(orgId: string | null, payload: JobPayload): Promise<void>;
  /** Insert one outbound row; a repeated `(line, externalId)` is ignored (idempotent retries). */
  persistOutbound(params: OutboundRow): Promise<void>;
  getLineInstance(lineId: string): Promise<{ instance: string; orgId: string } | null>;
  saveMedia(params: {
    orgId: string;
    path: string;
    bytes: Uint8Array;
    mime: string;
  }): Promise<string>;
  linkAnimalPhoto(params: {
    orgId: string;
    animalId: string;
    kind: "animal" | "health_card";
    storagePath: string;
    messageId?: string;
  }): Promise<void>;
  updateMessageStorage(messageId: string, storagePath: string): Promise<void>;
  /** Unlocked read used to find the line/phone before taking the session lock. */
  getSessionById(sessionId: string): Promise<SessionRow | null>;
};
