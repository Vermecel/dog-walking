// Phone numbers. Shared by the browser forms and the server actions, so it
// must not import server-only code.

// Longest input accepted in the form (allows for spaces, dashes and brackets)
export const PHONE_INPUT_MAX_LENGTH = 25;

// Turns what someone typed into the stored form, or null if it isn't a phone
// number: spaces, dashes, dots and brackets are dropped and a leading 00
// becomes +, leaving an optional + and 8 to 15 digits. "06-1234 5678" becomes
// "0612345678"; "0031 6 12345678" becomes "+31612345678".
export function cleanPhone(value: string): string | null {
  const compact = value.trim().replace(/[\s\-.()]/g, '').replace(/^00/, '+');
  return /^\+?[0-9]{8,15}$/.test(compact) ? compact : null;
}
