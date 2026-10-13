// Evolution error codes - redacted codes only; response bodies can carry phone numbers.
export type EvolutionErrorCode =
  | `EVOLUTION_HTTP_${number}`
  | "EVOLUTION_NETWORK"
  | "EVOLUTION_BAD_RESPONSE";

// EvolutionError - typed failure with HTTP status (null for network/parse) and no payload echo.
export class EvolutionError extends Error {
  readonly code: EvolutionErrorCode;
  readonly status: number | null;

  constructor(code: EvolutionErrorCode, status: number | null = null) {
    super(code);
    this.name = "EvolutionError";
    this.code = code;
    this.status = status;
  }
}
