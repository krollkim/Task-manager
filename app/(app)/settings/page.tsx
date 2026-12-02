import type { Metadata } from 'next';
import SettingsView from '@/components/account/SettingsView';

export const metadata: Metadata = {
  title: 'Settings · Task Manager',
};

export default function SettingsPage() {
  return <SettingsView />;
}
