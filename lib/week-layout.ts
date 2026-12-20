// How the week view lays out its days (browser-safe). Saved per browser in a
// cookie, so the server renders the chosen layout straight away.
//
// - auto (the default): side by side where there's room for every walk's
//   time, otherwise one below the other
// - columns: always side by side (scrolling sideways on narrow screens)
// - rows: always one below the other

export const weekLayouts = ['auto', 'columns', 'rows'] as const;
export type WeekLayout = (typeof weekLayouts)[number];

export const WEEK_LAYOUT_COOKIE = 'week-layout';

export function isWeekLayout(value: unknown): value is WeekLayout {
  return (weekLayouts as readonly unknown[]).includes(value);
}
