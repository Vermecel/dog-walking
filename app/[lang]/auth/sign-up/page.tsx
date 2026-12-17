import { getDictionary, localeFromParams } from '@/app/[lang]/dictionaries';
import { SignUpForm } from './sign-up-form';

export default async function SignUpPage({ params }: PageProps<'/[lang]/auth/sign-up'>) {
  const locale = await localeFromParams(params);
  const dict = await getDictionary(locale);

  return <SignUpForm locale={locale} text={dict.signUp} errors={dict.errors} />;
}
