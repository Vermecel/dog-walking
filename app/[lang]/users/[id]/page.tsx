import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { card, mutedText, page, smallButton } from '@/app/ui/styles';
import { userColorStyles, userSwatchStyles } from '@/app/ui/user-color-styles';
import { requireUser } from '@/lib/auth/require-user';
import { parseDate, toISODate, today } from '@/lib/calendar';
import { hasLocale, type Locale } from '@/lib/i18n';
import { getColorOwners, getPhone, getProfile, getUpcomingWalks } from '@/lib/profiles';
import { getDictionary } from '../../dictionaries';
import { PasswordForm, ProfileForm } from './profile-forms';

// /[lang]/users/[id]: anyone signed in can view a profile; on your own you
// also see your email address and can edit your details and password.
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
  const [dictionary, profile] = await Promise.all([getDictionary(locale), getProfile(userId)]);
  if (!profile) notFound();

  const isMe = profile.id === me.id;
  const now = today();
  // Colours and the phone number are only fetched for your own profile, so
  // someone else's number never leaves the database
  const [walks, colorOwners, phone] = await Promise.all([
    getUpcomingWalks(profile.id, toISODate(now)),
    isMe ? getColorOwners() : null,
    isMe ? getPhone(me.id) : null,
  ]);

  const text = dictionary.profile;
  const intlLocale = locale === 'nl' ? 'nl-NL' : 'en-GB';
  const longDate = new Intl.DateTimeFormat(intlLocale, { day: 'numeric', month: 'long', year: 'numeric' });
  const walkDate = new Intl.DateTimeFormat(intlLocale, { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-6">
      <div>
        <Link href={`/${locale}/schedule`} className={smallButton}>
          ‹ {text.backToSchedule}
        </Link>
      </div>

      <header className="flex items-center gap-4">
        <span
          aria-hidden
          className={`flex size-16 shrink-0 items-center justify-center rounded-full text-2xl font-bold text-white ${userSwatchStyles[profile.color]}`}
        >
          {profile.name.trim().charAt(0).toUpperCase()}
        </span>
        <div className="min-w-0">
          <h1 className="text-2xl/9 font-bold break-words">{profile.name}</h1>
          <p className={`${mutedText} text-sm`}>
            {text.memberSince.replace('{date}', longDate.format(profile.memberSince))}
          </p>
        </div>
      </header>

      <section className={card} aria-labelledby="details">
        <h2 id="details" className="mb-4 text-lg font-semibold">
          {text.detailsTitle}
        </h2>
        <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-3 text-sm">
          <dt className={mutedText}>{text.name}</dt>
          <dd className="break-words">{profile.name}</dd>

          {isMe && (
            <>
              <dt className={mutedText}>{text.email}</dt>
              <dd className="break-all">
                {me.email} <span className={`${mutedText} text-xs`}>({text.onlyYou})</span>
              </dd>

              <dt className={mutedText}>{text.phone}</dt>
              <dd className="break-all">
                {phone ? (
                  <>
                    {phone} <span className={`${mutedText} text-xs`}>({text.onlyYou})</span>
                  </>
                ) : (
                  <a href="#edit" className="font-medium text-red-600 hover:underline dark:text-red-400">
                    {text.phoneMissing}
                  </a>
                )}
              </dd>
            </>
          )}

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
                className={`rounded-md border-l-4 px-3 py-2 text-sm ${userColorStyles[profile.color]}`}
              >
                <Link href={`/${locale}/schedule?view=week&date=${walk.date}`} className="hover:underline">
                  <span className="font-semibold tabular-nums">{walk.time}</span>{' '}
                  <span>{walkDate.format(parseDate(walk.date)!)}</span>
                </Link>
                {walk.note && <p className="mt-1 whitespace-pre-line break-words opacity-80">{walk.note}</p>}
              </li>
            ))}
          </ul>
        )}
      </section>

      {isMe && colorOwners && (
        <>
          <ProfileForm
            locale={locale}
            myId={me.id}
            name={profile.name}
            phone={phone ?? ''}
            color={profile.color}
            colorOwners={colorOwners}
            text={text}
            colorNames={dictionary.colors}
            errors={dictionary.errors}
          />
          <PasswordForm locale={locale} text={text} errors={dictionary.errors} />
        </>
      )}
    </div>
  );
}
