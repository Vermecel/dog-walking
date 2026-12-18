// Notes on a walk assignment (walk_assignments.note). Shared by the browser
// form and the server action, so it must not import server-only code.

export const NOTE_MAX_LENGTH = 500;

// Tidies note text from a form: Windows line breaks become \n, invisible
// control characters are removed (line breaks and tabs are kept), and
// surrounding whitespace is trimmed. Empty becomes null (no note).
export function cleanNote(value: string): string | null {
  const cleaned = value
    .replace(/\r\n?/g, '\n')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim();
  return cleaned === '' ? null : cleaned;
}
