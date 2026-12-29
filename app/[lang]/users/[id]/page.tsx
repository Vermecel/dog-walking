import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { card, mutedText, page, smallButton } from '@/app/ui/styles';
import { userFillStyles, userSwatchStyles } from '@/app/ui/user-color-styles';
import { ViewAsBar } from '@/app/ui/view-as/view-as-bar';
import { getMyRoles } from '@/lib/auth/my-role';
import { requireUser } from '@/lib/auth/require-user';
import { parseDate, toISODate, today } from '@/lib/calendar';
import { hasLocale, type Locale } from '@/lib/i18n';
import { getAvailability, groupIntoPeriods, type UnavailableDate } from '@/lib/availability';
import { getAvailabilityLevel, getColorOwners, getEmail, getPhone, getProfile, getUpcomingWalks } from '@/lib/profiles';
import {
  canAddUnavailability,
  canArchiveWalkers,
  canChangeRoles,
  canSetAvailabilityLevel,
  canManageWalkers,
  canRemoveUnavailability,
  canRestoreWalkers,
  canSeeEmails,
  canSetWantsSecondWalker,
  canSetWeeklyWalks,
  roleKey,
} from '@/lib/roles';
import { getWalkTimes } from '@/lib/walk-times';
import { getDictionary } from '../../dictionaries';
import { Availability } from './availability';
import {
  ArchiveWalkerForm,
  AvailabilityLevelForm,
  PasswordForm,
  ProfileForm,
  RestoreWalkerForm,
  RoleForm,
  WantsSecondWalkerForm,
} from './profile-forms';

// /[lang]/users/[id]: anyone signed in can view a profile; on your own you
// also see your email address and can edit your details and password; dog
// owners see everyone's email address. A
// walker who hasn't signed up yet can't manage themselves: anyone with a role
// can see their phone number and edit them, and admins can archive them (from
// then on only developers see them, and can bring them back). Admins
// can also change other people's roles (lib/roles.ts). Everyone can see when
// someone walks every week and when they can't walk; who may change that is
// in lib/roles.ts too.
export default function UserPage({ params }: PageProps<'/[lang]/users/[id]'>) {
  return (
    <div className={page}>
      {/* The user id is only known per request, so everything renders then */}
      <Suspense fallback={<p className={`${mutedText} text-center`}>…</p>}>
        {params.then(({ lang, id }) => {
          if (!hasLocale(lang)) notFound();
          return <Profile locale={lang} userId={id} />;
        })}
      </Suspense>
    </div>
  );
}

async function Profile({ locale, userId }: { locale: Locale; userId: string }) {
  const me = await requireUser(locale);
  const [dictionary, profile, myRoles] = await Promise.all([getDictionary(locale), getProfile(userId), getMyRoles(me.id)]);
  const myRole = myRoles.current;
  if (!profile || (profile.archived && !canRestoreWalkers(myRole))) notFound();

  const text = dictionary.profile;
  const intlLocale = locale === 'nl' ? 'nl-NL' : 'en-GB';
  const longDate = new Intl.DateTimeFormat(intlLocale, { day: 'numeric', month: 'long', year: 'numeric' });

  const top = (
    <>
      <ViewAsBar roles={myRoles} text={dictionary.viewAs} roleNames={dictionary.roles} />

      <div>
        <Link href={`/${locale}/schedule`} className={smallButton}>
          ‹ {text.backToSchedule}
        </Link>
      </div>

      <header className="flex items-center gap-4">
        <span
          aria-hidden
          className={`flex size-16 shrink-0 items-center justify-center rounded-full text-2xl font-bold ${userFillStyles[profile.color]}`}
        >
          {profile.name.trim().charAt(0).toUpperCase()}
        </span>
        <div className="min-w-0">
          <h1 className="text-2xl/9 font-bold break-words">{profile.name}</h1>
          <p className={`${mutedText} text-sm`}>
            {(profile.pending ? text.addedOn : text.memberSince).replace('{date}', longDate.format(profile.since))}
            {profile.archived && ` · ${text.archived}`}
          </p>
        </div>
      </header>
    </>
  );

  if (profile.archived) {
    return (
      <div className="mx-auto flex max-w-2xl flex-col gap-6">
        {top}
        <RestoreWalkerForm locale={locale} walkerId={profile.id} name={profile.name} text={text} errors={dictionary.errors} />
      </div>
    );
  }

  const isMe = profile.id === me.id;
  const canEdit = isMe || (profile.pending && canManageWalkers(myRole));
  const now = today();
  // Someone else's email address: for dog owners. A developer viewing as one
  // isn't one, so they see where it would be, without the address itself.
  const seesEmail = !isMe && !profile.pending && canSeeEmails(myRole);
  // Colours and the phone number are only fetched when you may edit them, so
  // another account's number never leaves the database
  // How available someone is: only fetched for admins (nobody else sees it)
  const seesLevel = canSetAvailabilityLevel(myRole);
  const [walks, colorOwners, phone, availability, walkTimes, level, email] = await Promise.all([
    getUpcomingWalks(profile.id, toISODate(now)),
    canEdit ? getColorOwners() : null,
    canEdit ? getPhone(profile.id) : null,
    getAvailability(profile.id, toISODate(now)),
    getWalkTimes(),
    seesLevel ? getAvailabilityLevel(profile.id) : null,
    seesEmail && canSeeEmails(myRoles.actual) ? getEmail(profile.id) : null,
  ]);

  const phoneNote = isMe ? text.onlyYou : text.visibleToTeam;
  const walkDate = new Intl.DateTimeFormat(intlLocale, { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });

  // Monday to Sunday (1 January 2024 was a Monday), and labels for the lists
  const weekdayFormat = new Intl.DateTimeFormat(intlLocale, { weekday: 'long', timeZone: 'UTC' });
  const weekdayNames = Array.from({ length: 7 }, (_, i) => weekdayFormat.format(new Date(Date.UTC(2024, 0, 1 + i))));
  const weeklyLabel = (slot: { weekday: number; time: string }) => `${weekdayNames[slot.weekday - 1]} · ${slot.time}`;

  // "Monday 4 January · 09:00", or for more than one walk in a row
  // "Monday 4 January · all day", "Monday 4 January – Sunday 10 January";
  // with times where it doesn't start or end with the day
  const slotLabel = (slot: UnavailableDate) => `${walkDate.format(parseDate(slot.date)!)} · ${slot.time}`;
  const periodLabel = (slots: UnavailableDate[]) => {
    const [first, last] = [slots[0], slots[slots.length - 1]];
    if (slots.length === 1) return slotLabel(first);
    const wholeDays = first.walkTimeId === walkTimes[0].id && last.walkTimeId === walkTimes[walkTimes.length - 1].id;
    const day = (slot: UnavailableDate) => walkDate.format(parseDate(slot.date)!);
    if (first.date === last.date) return wholeDays ? `${day(first)} · ${dictionary.availability.allDay}` : `${slotLabel(first)} – ${last.time}`;
    return wholeDays ? `${day(first)} – ${day(last)}` : `${slotLabel(first)} – ${slotLabel(last)}`;
  };

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-6">
      {top}

      <section className={card} aria-labelledby="details">
        <h2 id="details" className="mb-4 text-lg font-semibold">
          {text.detailsTitle}
        </h2>
        <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-3 text-sm">
          <dt className={mutedText}>{text.name}</dt>
          <dd className="break-words">{profile.name}</dd>

          {(isMe || seesEmail) && (
            <>
              <dt className={mutedText}>{text.email}</dt>
              <dd className="break-all">
                {isMe ? me.email : (email ?? '•••••')}{' '}
                <span className={`${mutedText} text-xs`}>
                  ({isMe ? text.emailYouAndOwners : email ? text.emailOwners : text.emailHidden})
                </span>
              </dd>
            </>
          )}

          {canEdit && (
            <>
              <dt className={mutedText}>{text.phone}</dt>
              <dd className="break-all">
                {phone ? (
                  <>
                    {phone} <span className={`${mutedText} text-xs`}>({phoneNote})</span>
                  </>
                ) : (
                  <a href="#edit" className="font-medium text-red-600 hover:underline dark:text-red-400">
                    {text.phoneMissing}
                  </a>
                )}
              </dd>
            </>
          )}

          <dt className={mutedText}>{text.role}</dt>
          <dd>{dictionary.roles[roleKey(isMe ? myRole : profile.role)]}</dd>

          {seesLevel && (
            <>
              <dt className={mutedText}>{text.availabilityLevel}</dt>
              <dd>
                {level === null ? (
                  <span className={mutedText}>{text.availabilityLevelNotSet}</span>
                ) : (
                  `${level} · ${text.availabilityLevels[level]}`
                )}
              </dd>
            </>
          )}

          <dt className={mutedText}>{text.secondWalker}</dt>
          <dd>{profile.wantsSecondWalker ? text.secondWalkerWanted : text.secondWalkerNotNeeded}</dd>

          <dt className={mutedText}>{text.color}</dt>
          <dd className="flex items-center gap-2">
            <span aria-hidden className={`size-3 rounded-full ${userSwatchStyles[profile.color]}`} />
            {dictionary.colors[profile.color]}
          </dd>
        </dl>
      </section>

      <section className={card} aria-labelledby="walks">
        <h2 id="walks" className="mb-4 text-lg font-semibold">
          {text.upcomingWalks}
        </h2>
        {walks.length === 0 ? (
          <p className={`${mutedText} text-sm`}>{text.noUpcomingWalks}</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {walks.map((walk) => (
              <li
                key={`${walk.date} ${walk.time}`}
                className={`rounded-md border-l-4 px-3 py-2 text-sm ${userFillStyles[profile.color]}`}
              >
                <Link href={`/${locale}/schedule?view=week&date=${walk.date}`} className="hover:underline">
                  <span className="font-semibold tabular-nums">{walk.time}</span>{' '}
                  <span>{walkDate.format(parseDate(walk.date)!)}</span>
                  {walk.weekly && <span className="opacity-80"> · ↻ {dictionary.schedule.everyWeek}</span>}
                  {walk.partner && <span className="opacity-80"> · {text.withPartner.replace('{name}', walk.partner)}</span>}
                </Link>
                {walk.note && <p className="mt-1 whitespace-pre-line break-words opacity-80">{walk.note}</p>}
              </li>
            ))}
          </ul>
        )}
      </section>

      <Availability
        userId={profile.id}
        today={toISODate(now)}
        walkTimes={walkTimes}
        weekdayNames={weekdayNames}
        weeklyWalks={availability.weeklyWalks.map((slot) => ({
          ...slot,
          label: slot.partner ? `${weeklyLabel(slot)} · ${text.withPartner.replace('{name}', slot.partner)}` : weeklyLabel(slot),
        }))}
        weeklyUnavailable={availability.weeklyUnavailable.map((rule) => ({
          ...rule,
          label: weeklyLabel(rule),
        }))}
        unavailablePeriods={groupIntoPeriods(availability.unavailableDates, walkTimes).map((slots) => ({
          label: periodLabel(slots),
          slots: slots.map((slot) => ({ ...slot, label: slotLabel(slot) })),
        }))}
        can={{
          weekly: canSetWeeklyWalks(myRole),
          add: canAddUnavailability(myRole, isMe),
          remove: canRemoveUnavailability(myRole, isMe),
        }}
        text={dictionary.availability}
        errors={dictionary.errors}
      />

      {canSetWantsSecondWalker(myRole, isMe) && (
        <WantsSecondWalkerForm
          locale={locale}
          userId={profile.id}
          wants={profile.wantsSecondWalker}
          text={text}
          errors={dictionary.errors}
        />
      )}

      {/* Admins: someone else's role (never their own) */}
      {!isMe && canChangeRoles(myRole) && (
        <RoleForm
          locale={locale}
          userId={profile.id}
          role={profile.role}
          text={text}
          roleNames={dictionary.roles}
          errors={dictionary.errors}
        />
      )}

      {/* Admins: how available someone is (anyone, themselves included) */}
      {seesLevel && (
        <AvailabilityLevelForm locale={locale} userId={profile.id} level={level} text={text} errors={dictionary.errors} />
      )}

      {canEdit && colorOwners && (
        <>
          <ProfileForm
            locale={locale}
            ownerId={profile.id}
            walkerId={profile.pending ? profile.id : undefined}
            name={profile.name}
            phone={phone ?? ''}
            color={profile.color}
            colorOwners={colorOwners}
            text={text}
            colorNames={dictionary.colors}
            errors={dictionary.errors}
          />
          {isMe && <PasswordForm locale={locale} text={text} errors={dictionary.errors} />}
          {profile.pending && canArchiveWalkers(myRole) && (
            <ArchiveWalkerForm locale={locale} walkerId={profile.id} name={profile.name} text={text} errors={dictionary.errors} />
          )}
        </>
      )}
    </div>
  );
}
