import { mutedText } from '@/app/ui/styles';
import { walkParts, type BowelPageText, type DogDay, type DogWalk } from './dog-days';
import { EntryButton } from './entry-dialog';
import { kindStyles, missingLabelStyles } from './kind-styles';

const labelStyles = { ...kindStyles, ...missingLabelStyles };

// One dog's week: a row per day, a column per walk. Click a walk to enter or
// change what the dogs did.
export function WeekTable({ days, text }: { days: DogDay[]; text: BowelPageText }) {
  return (
    // relative: keeps the scrolling inside the table on phones
    <div className="relative overflow-x-auto">
      <table className="w-full table-fixed text-left text-sm">
        <thead>
          <tr>
            <th scope="col" className="w-20">
              <span className="sr-only">{text.day}</span>
            </th>
            {days[0].walks.map((walk) => (
              <th key={walk.id} scope="col" className="p-1.5 font-semibold tabular-nums">
                {walk.time}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {days.map((day) => (
            <tr key={day.iso} className="border-t border-gray-200 align-top dark:border-white/10">
              <th scope="row" className="py-2 pr-1 text-xs font-semibold whitespace-nowrap">
                <time dateTime={day.iso}>{day.label}</time>
              </th>
              {day.walks.map((walk) => (
                <td key={walk.id} className="p-0.5">
                  {walk.canRecord ? (
                    <EntryButton
                      day={{ iso: day.iso, label: day.label, walks: day.walks.filter(({ canRecord }) => canRecord).map(({ id, time }) => ({ id, time })) }}
                      walkId={walk.id}
                      className="block w-full rounded-md p-1 text-left"
                    >
                      <Walk walk={walk} isToday={day.isToday} text={text} />
                    </EntryButton>
                  ) : (
                    <div className="p-1">
                      <Walk walk={walk} isToday={day.isToday} text={text} />
                    </div>
                  )}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// What was entered on one walk, and what's missing. Urine is only mentioned when
// it's missing.
function Walk({ walk, isToday, text }: { walk: DogWalk; isToday: boolean; text: BowelPageText }) {
  if (!walk.counts) {
    return (
      <span className={`${mutedText} text-xs`}>
        {walk.canRecord && <span aria-hidden="true">+ </span>}
        {/* Later today can already be filled in; after today is left blank */}
        <i>{walk.upcoming ? isToday && text.stillToCome : text.notRecorded}</i>
      </span>
    );
  }
  return (
    <span className="flex flex-wrap gap-1">
      {walkParts(walk.counts, text).map(
        ({ kind, label }) =>
          kind !== 'urine' && (
            <span key={kind} className={`rounded px-1.5 py-0.5 text-xs font-medium ${labelStyles[kind]}`}>
              {label}
            </span>
          ),
      )}
    </span>
  );
}
