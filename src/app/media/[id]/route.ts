import { pool } from '@/server/db'
import { uuid } from '@/server/booking'
export const dynamic = 'force-dynamic'
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const key = uuid.safeParse((await params).id)
  if (!key.success) return new Response(null, { status: 404 })
  try {
    const r = await pool().query('select image from studio.assets where id=$1 and published', [
      key.data,
    ])
    if (!r.rowCount) return new Response(null, { status: 404 })
    return new Response(new Uint8Array(r.rows[0].image), {
      headers: {
        'Content-Type': 'image/webp',
        'Cache-Control': 'public, max-age=60, must-revalidate',
        'X-Content-Type-Options': 'nosniff',
      },
    })
  } catch {
    return new Response(null, { status: 503 })
  }
}
