// Worker log - one JSON line, reason codes only, no document bodies or secrets.

export function logWorkerEvent(
  event: string,
  fields: Record<string, string | number | boolean | null> = {},
): void {
  console.error(JSON.stringify({ msg: event, ...fields }));
}
