import { auth } from '@/lib/auth/server';
import { Suspense } from 'react';
import { signOut } from './auth/sign-out/actions';
import { buttonPrimary, buttonSecondary, heading, mutedText, screen } from './ui/styles';

// Reading the session reads cookies, so it renders at request time inside Suspense
async function SessionStatus() {
  const { data: session } = await auth.getSession();

  if (session?.user) {
    return (
      <>
        <h1 className={heading}>
          Logged in as <span className="underline">{session.user.name}</span>
        </h1>
        <form action={signOut}>
          <button type="submit" className={buttonPrimary}>
            Sign out
          </button>
        </form>
      </>
    );
  }

  return (
    <>
      <h1 className={heading}>Not logged in</h1>
      <a className={buttonPrimary} href="/auth/sign-in">
        Sign in
      </a>
      <a className={buttonSecondary} href="/auth/sign-up">
        Sign up
      </a>
    </>
  );
}

export default function Home() {
  return (
    <div className={screen}>
      <Suspense fallback={<p className={mutedText}>Loading…</p>}>
        <SessionStatus />
      </Suspense>
    </div>
  );
}
