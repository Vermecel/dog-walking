// Display names, as typed on the profile page. Shared by the browser form and
// the server action, so it must not import server-only code.

export const NAME_MAX_LENGTH = 50;

// Tidies a name from a form: control characters (line breaks, tabs, …) are
// removed, runs of spaces become one, and surrounding spaces are trimmed.
export function cleanName(value: string): string {
  return value
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// A cleaned name, or why it can't be used (an entry in the dictionaries'
// "errors" section)
export function validName(value: unknown): { name: string } | { error: 'name_required' | 'name_too_long' } {
  const name = typeof value === 'string' ? cleanName(value) : '';
  if (name === '') return { error: 'name_required' };
  if (name.length > NAME_MAX_LENGTH) return { error: 'name_too_long' };
  return { name };
}
