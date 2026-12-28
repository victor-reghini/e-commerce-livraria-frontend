import type { Metadata } from 'next';
import { BuyerBudget } from './BuyerBudget';

export const metadata: Metadata = {
  title: 'Orçamento',
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
};

export default function BuyerBudgetPage() {
  return <BuyerBudget />;
}
