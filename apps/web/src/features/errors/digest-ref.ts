// Reference length - hex characters kept from the SHA-256 digest.
const REF_LENGTH = 16;

// Digest reference - letters-only hash prefix; digits are avoided so DNI/phone redaction never masks it.
export async function digestRef(digest: string | undefined): Promise<string | undefined> {
  if (!digest) return undefined;
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(digest));
  const hex = [...new Uint8Array(hash)]
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('')
    .slice(0, REF_LENGTH);
  return [...hex].map((char) => String.fromCharCode(97 + parseInt(char, 16))).join('');
}
