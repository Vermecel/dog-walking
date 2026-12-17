import { auth } from '@/lib/auth/server';
import { Suspense } from 'react';
import { signOut } from './auth/sign-out/actions';
import { buttonRow, pillPrimary, pillSecondary, screen } from './ui/styles';

// Reading the session reads cookies, so it renders at request time inside Suspense
async function SessionStatus() {
  const { data: session } = await auth.getSession();

  return (<div className="flex flex-col flex-1 items-center justify-center bg-zinc-50 font-sans dark:bg-black">
    <main className="flex flex-1 w-full max-w-3xl flex-col items-center justify-between py-32 px-16 bg-white dark:bg-black sm:items-start">
      <div className="flex flex-col items-center gap-6 text-center sm:items-start sm:text-left">
        {session?.user ?
          (
            <>
              <h1 className="mb-4 w-full text-4xl sm:text-center">
                Logged in as <span className="font-bold underline">{session.user.name}</span>
              </h1>
              <div className={`${buttonRow} w-full sm:justify-center`}>
                <form action={signOut}>
                  <button type="submit" className={pillPrimary}>
                    Sign out
                  </button>
                </form>
              </div>
            </>
          ) :
          (
            <>
              <h1 className="mb-4 text-4xl">Not logged in</h1>
              <div className={buttonRow}>
                <a className={pillPrimary} href="/auth/sign-in">
                  Sign in
                </a>
                <a className={pillSecondary} href="/auth/sign-up">
                  Sign up
                </a>
              </div>
            </>
          )
        }
        <p className="max-w-md text-lg leading-8 text-zinc-600 dark:text-zinc-400"></p>
      </div>
    </main>
  </div>);
}

export default function Home() {
  return (
    <div className={`${screen} gap-2`}>
      <Suspense fallback={<p className="text-gray-400">Loading…</p>}>
        <SessionStatus />
      </Suspense>
    </div>
  );
}
