import { mutedText } from '@/app/ui/styles';
import { hasStool } from '@/lib/bowel-kinds';
import { sumOf, walkParts, type BowelPageText, type DogDay, type DogWalk } from './dog-days';
import { EntryButton } from './entry-dialog';
import { kindStyles, missingPieceStyles, notRecordedStyle } from './kind-styles';
import { TodayScroller } from './today-scroller';

const plotHeight = 'h-48';

const pieceStyles = { ...kindStyles, ...missingPieceStyles, notRecorded: notRecordedStyle };
type Piece = { kind: keyof typeof pieceStyles; height: number };

// The pieces of one walk's bar, from the bottom up. What's missing, and a walk
// that wasn't recorded, is a piece of height 1; a walk still to come has none.
function barPieces({ counts, upcoming }: DogWalk): Piece[] {
  if (!counts) return upcoming ? [] : [{ kind: 'notRecorded', height: 1 }];
  const pieces: Piece[] = [
    { kind: 'noStool', height: hasStool(counts) ? 0 : 1 },
    { kind: 'solid', height: counts.solid },
    { kind: 'soft', height: counts.soft },
    { kind: 'diarrhoea', height: counts.diarrhoea },
    { kind: 'constipation', height: counts.constipation },
    { kind: 'noUrine', height: counts.urine > 0 ? 0 : 1 },
  ];
  return pieces.filter(({ height }) => height > 0);
}

// The top of the graph for these days: the highest bar, rounded up to a number
// with a whole number halfway
export function graphTop(days: DogDay[]): number {
  const heights = days.flatMap((day) => day.walks.map((walk) => sumOf(barPieces(walk), ({ height }) => height)));
  return Math.max(4, Math.ceil(Math.max(...heights) / 2) * 2);
}

type MonthGraphProps = {
  days: DogDay[];
  top: number; // see graphTop; the same for every dog, so they can be compared
  text: BowelPageText;
};

// One dog's month: per day a bar for each walk, with what the dog did and, in
// red, what it didn't. Hover over a day for its walks; click it to enter or
// change them.
export function MonthGraph({ days, top, text }: MonthGraphProps) {
  const times = days[0].walks.map((walk) => walk.time);
  const legend: [Piece['kind'], string][] = [
    ['solid', text.kinds.solid],
    ['soft', text.kinds.soft],
    ['diarrhoea', text.kinds.diarrhoea],
    ['constipation', text.kinds.constipation],
    ['noStool', text.noStool],
    ['noUrine', text.noUrine],
    ['notRecorded', text.notRecorded],
  ];

  return (
    <div className="flex flex-col gap-4">
      <div className={`${mutedText} flex flex-col gap-1.5 text-xs`}>
        <p>{text.barPerWalk.replace('{times}', times.join(' · '))}</p>
        <ul className="flex flex-wrap items-center gap-x-4 gap-y-1">
          {legend.map(([kind, label]) => (
            <li key={kind} className="flex items-center gap-1.5">
              <span aria-hidden="true" className={`size-3 rounded-sm [--edge:2px] ${pieceStyles[kind]}`} />
              {label}
            </li>
          ))}
        </ul>
      </div>

      <div className="flex gap-2">
        {/* The scale stays in place while the days scroll sideways */}
        <div aria-hidden="true" className={`${mutedText} ${plotHeight} mt-1 flex w-4 shrink-0 flex-col justify-between text-right text-xs tabular-nums`}>
          <span className="-translate-y-1/2">{top}</span>
          <span>{top / 2}</span>
          <span className="translate-y-1/2">0</span>
        </div>

        {/* p-1: room for the focus outline, which scrolling would cut off */}
        <TodayScroller key={days[0].iso} className="min-w-0 flex-1 py-1">
          {/* At least 9px per bar and 7px between days */}
          <ol className="flex" style={{ minWidth: days.length * (times.length * 9 + 7) }}>
            {days.map((day, index) => {
              const open = day.walks.filter((walk) => walk.canRecord);
              const lines = day.walks
                .filter((walk) => walk.counts || !walk.upcoming)
                .map((walk) => `${walk.time}: ${walk.counts ? walkParts(walk.counts, text).map(({ label }) => label).join(', ') : text.notRecorded}`);

              const column = (
                <>
                  <span className={`${plotHeight} relative flex items-end justify-center gap-0.5 border-b border-gray-400 px-1 dark:border-gray-500`}>
                    {/* Grid lines at the top and halfway */}
                    <span className="absolute inset-x-0 top-0 h-1/2 border-y border-gray-200 dark:border-white/10" />
                    {day.walks.map((walk) => (
                      // One walk's bar; without pieces it still keeps its place
                      <span key={walk.id} className="relative flex h-full max-w-4 min-w-0 flex-1 flex-col-reverse">
                        {barPieces(walk).map(({ kind, height }, piece, pieces) => (
                          // pt-0.5: a gap between the pieces
                          <span key={kind} className="pt-0.5" style={{ height: `${(height / top) * 100}%` }}>
                            <span className={`block h-full [--edge:4px] ${pieceStyles[kind]} ${piece === pieces.length - 1 ? 'rounded-t-sm' : ''}`} />
                          </span>
                        ))}
                      </span>
                    ))}
                  </span>
                  <span
                    className={`flex h-6 items-center justify-center tabular-nums ${day.isToday ? 'font-bold text-indigo-600 dark:text-indigo-400' : mutedText}`}
                  >
                    {day.dayOfMonth}
                  </span>
                  {/* The day's walks, on hover or focus; opens towards the middle */}
                  {lines.length > 0 && (
                    <span
                      className={`pointer-events-none absolute top-0 z-10 hidden w-max max-w-64 flex-col gap-0.5 rounded-md bg-white p-2 text-left text-gray-900 shadow-lg outline-1 outline-gray-200 group-hover:flex group-focus-visible:flex dark:bg-gray-700 dark:text-white dark:outline-white/10 ${
                        index < days.length / 2 ? 'left-full' : 'right-full'
                      }`}
                    >
                      <span className="font-semibold">{day.label}</span>
                      {lines.map((line) => (
                        <span key={line}>{line}</span>
                      ))}
                    </span>
                  )}
                </>
              );

              const label = [day.label, ...lines].join('. ');
              const style = 'group relative flex w-full flex-col text-xs';
              return (
                <li key={day.iso} data-today={day.isToday || undefined} className="min-w-0 flex-1">
                  {open.length > 0 ? (
                    <EntryButton
                      day={{ iso: day.iso, label: day.label, walks: open.map(({ id, time }) => ({ id, time })) }}
                      // The first walk still to fill in
                      walkId={(open.find((walk) => !walk.counts) ?? open[0]).id}
                      label={label}
                      className={style}
                    >
                      {column}
                    </EntryButton>
                  ) : (
                    <div role="img" aria-label={label} className={style}>
                      {column}
                    </div>
                  )}
                </li>
              );
            })}
          </ol>
        </TodayScroller>
      </div>
    </div>
  );
}
