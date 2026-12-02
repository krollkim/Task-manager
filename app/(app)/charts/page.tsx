import type { Metadata } from 'next';
import ChartsView from '@/components/charts/ChartsView';

export const metadata: Metadata = {
  title: 'Charts · Task Manager',
};

export default function ChartsPage() {
  return <ChartsView />;
}
