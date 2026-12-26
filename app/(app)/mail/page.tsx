'use client';

import ComingSoon from '@/components/layout/ComingSoon';
import { useT } from '@/i18n/LocaleContext';

export default function MailPage() {
  const t = useT();
  return <ComingSoon title={t.shell.mailPage} icon="mail" />;
}
