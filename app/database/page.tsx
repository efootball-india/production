import { readCatalogue } from '@/lib/catalogue/database';
import Directory from './Directory';

export const metadata = { title: 'Player database', description: 'Search eFootball card editions, compare attributes and explore player skills and builds.' };
export const dynamic = 'force-dynamic';

export default function DatabasePage() {
  return <Directory entries={readCatalogue()} />;
}
