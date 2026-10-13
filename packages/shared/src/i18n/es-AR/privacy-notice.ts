import { formatRegistrationMessage } from "./registration";

// Privacy notices - informative Ley 25.326 text per org_settings.privacy_notice_version.
const PRIVACY_NOTICES: Record<string, string> = {
  v1:
    "Aviso de privacidad (Ley 25.326): la Municipalidad de Epuyén, a través de Inspectoría, es responsable de estos datos y los usa solo para el registro municipal de mascotas y la tenencia responsable. Podés pedir el acceso, la rectificación o la supresión de tus datos en Inspectoría o escribiendo a esta misma línea.",
};

const LATEST_PRIVACY_NOTICE_VERSION = "v1";

// Single-message budget - above this the notice goes in its own message right after.
export const COMPLETION_SINGLE_MESSAGE_MAX_CHARS = 1000;

// privacyNoticeText - notice for a version; unknown versions use the latest known text.
export function privacyNoticeText(version: string): string {
  return PRIVACY_NOTICES[version] ?? PRIVACY_NOTICES[LATEST_PRIVACY_NOTICE_VERSION]!;
}

// Completion message params - confirmation fields plus the notice version to send.
export type CompletionMessageParams = {
  animalName: string;
  citizenFullName: string;
  municipalId: string;
  privacyNoticeVersion: string;
};

// completionMessages - confirmation with the notice appended, or confirmation then notice.
export function completionMessages(params: CompletionMessageParams): string[] {
  const confirmation = formatRegistrationMessage("registration.confirmation", {
    animalName: params.animalName,
    citizenFullName: params.citizenFullName,
    municipalId: params.municipalId,
  });
  const notice = privacyNoticeText(params.privacyNoticeVersion);
  const combined = `${confirmation}\n\n${notice}`;
  return combined.length <= COMPLETION_SINGLE_MESSAGE_MAX_CHARS ? [combined] : [confirmation, notice];
}
