import ResetPassword from '@/components/auth/ResetPassword';
import { safeNextPath } from '@/utils/nextPath';

interface PageProps {
  params: { token: string };
  searchParams: { next?: string | string[] };
}

// The link in the "forgot password" email. Works signed out, and signed in as anyone.
export default function ResetPasswordPage({ params, searchParams }: PageProps) {
  return <ResetPassword token={params.token} next={safeNextPath(searchParams.next)} />;
}
