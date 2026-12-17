export type Theme = 'light' | 'dark';

export const THEME_STORAGE_KEY = 'theme';

// Picks the theme and sets <html data-theme>. It runs in the browser from an
// inline <script> in <head>, before the first paint, so the page never flashes
// the wrong theme. Uses the saved choice, otherwise the operating system setting.
//
// It's sent to the browser as source text (see themeScript below), so it must be
// self-contained: use only its parameter and browser globals, never imports or
// other variables from this file.
function applySavedTheme(storageKey: string) {
  let theme: string | null = null;
  try {
    theme = localStorage.getItem(storageKey);
  } catch {
    // Storage unavailable (e.g. blocked): fall back to the system setting
  }

  if (theme !== 'light' && theme !== 'dark') {
    const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    theme = prefersDark ? 'dark' : 'light';
  }

  document.documentElement.dataset.theme = theme;
}

// The inline script: the function above, called immediately with the storage key
export const themeScript = `(${applySavedTheme.toString()})(${JSON.stringify(THEME_STORAGE_KEY)})`;
