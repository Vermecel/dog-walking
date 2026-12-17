import { getDictionary, localeFromParams } from '@/app/[lang]/dictionaries';
import { SignInForm } from './sign-in-form';

export default async function SignInPage({ params }: PageProps<'/[lang]/auth/sign-in'>) {
  const locale = await localeFromParams(params);
  const dict = await getDictionary(locale);

  return <SignInForm locale={locale} text={dict.signIn} errors={dict.errors} />;
}
