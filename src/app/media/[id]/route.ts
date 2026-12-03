import sharp from 'sharp'
import { pool } from '@/server/db'
import { uuid } from '@/server/booking'
export const dynamic = 'force-dynamic'
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const key = uuid.safeParse((await params).id)
  if (!key.success) return new Response(null, { status: 404 })
  try {
    const r = await pool().query('select kind,image from studio.assets where id=$1 and published', [
      key.data,
    ])
    if (!r.rowCount) return new Response(null, { status: 404 })
    const size = new URL(req.url).searchParams.get('icon')
    if (size) {
      const pixels = Number(size)
      if (!['logo', 'logo_dark'].includes(r.rows[0].kind) || ![32, 180, 192, 512].includes(pixels))
        return new Response(null, { status: 404 })
      const png = await sharp(r.rows[0].image)
        .resize(pixels, pixels, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
        .png()
        .toBuffer()
      return new Response(new Uint8Array(png), {
        headers: { 'Content-Type': 'image/png', 'Cache-Control': 'public, max-age=60, must-revalidate' },
      })
    }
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
