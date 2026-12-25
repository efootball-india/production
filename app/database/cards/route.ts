import { readEditions } from '@/lib/catalogue/database';

export const dynamic = 'force-dynamic';

export function GET(request: Request) {
  const name = new URL(request.url).searchParams.get('name');
  if (!name || name.length > 120) return new Response(null, { status: 400 });
  const editions = readEditions(name);
  return Response.json(editions, {
    status: editions.length ? 200 : 404,
    headers: { 'Cache-Control': 'private, no-store' },
  });
}
