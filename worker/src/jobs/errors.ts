// PermanentJobError - failure that retrying cannot fix; the consumer fails the job at once.
export class PermanentJobError extends Error {
  constructor(readonly code: string) {
    super(code);
    this.name = "PermanentJobError";
  }
}
