import ForgotPassword from '@/components/auth/ForgotPassword';
import { safeNextPath } from '@/utils/nextPath';

// ?next=<path>: where to continue after the reset (e.g. back to an invite) — a path on this site only
export default function ForgotPasswordPage({ searchParams }: { searchParams: { next?: string | string[] } }) {
  return <ForgotPassword next={safeNextPath(searchParams.next)} />;
}
