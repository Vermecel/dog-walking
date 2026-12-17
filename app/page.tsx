import { auth } from '@/lib/auth/server';
import { Suspense } from 'react';
import { signOut } from './auth/sign-out/actions';

// Reading the session reads cookies, so it renders at request time inside Suspense
async function SessionStatus() {
  const { data: session } = await auth.getSession();

  return (<div className="flex flex-col flex-1 items-center justify-center bg-zinc-50 font-sans dark:bg-black">
    <main className="flex flex-1 w-full max-w-3xl flex-col items-center justify-between py-32 px-16 bg-white dark:bg-black sm:items-start">
      <div className="flex flex-col items-center gap-6 text-center sm:items-start sm:text-left">
        {session?.user ?
          (
            <>
              <h1 className="mb-4 text-4xl">
                Logged in as <span className="font-bold underline">{session.user.name}</span>
              </h1>
              <div className="flex w-full flex-col gap-4 text-base font-medium sm:flex-row sm:justify-center">
                <form action={signOut}>
                  <button
                    type="submit"
                    className="flex h-12 w-full items-center justify-center gap-2 rounded-full bg-foreground px-5 text-background transition-colors hover:bg-[#383838] dark:hover:bg-[#ccc] md:w-[158px]"
                  >
                    Sign out
                  </button>
                </form>
              </div>
            </>
          ) :
          (
            <>
              <h1 className="mb-4 text-4xl">Not logged in</h1>
              <div className="flex flex-col gap-4 text-base font-medium sm:flex-row">
                <a
                  className="flex h-12 w-full items-center justify-center gap-2 rounded-full bg-foreground px-5 text-background transition-colors hover:bg-[#383838] dark:hover:bg-[#ccc] md:w-[158px]"
                  href="/auth/sign-up"
                >
                  Sign up
                </a>
                <a
                  className="flex h-12 w-full items-center justify-center rounded-full border border-solid border-black/[.08] px-5 transition-colors hover:border-transparent hover:bg-black/[.04] dark:border-white/[.145] dark:hover:bg-[#1a1a1a] md:w-[158px]"
                  href="/auth/sign-in"
                >
                  Sign in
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
    <div className="flex flex-col gap-2 min-h-screen items-center justify-center bg-gray-900">
      <Suspense fallback={<p className="text-gray-400">Loading…</p>}>
        <SessionStatus />
      </Suspense>
    </div>
  );
}
