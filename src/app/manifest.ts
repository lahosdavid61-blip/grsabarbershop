import type { MetadataRoute } from 'next'
import { studioData } from '@/server/db'

export const dynamic = 'force-dynamic'

export default async function manifest(): Promise<MetadataRoute.Manifest> {
  const { assets } = await studioData()
  const logo = assets.find(asset => asset.kind === 'logo')
  return {
    name: 'Hair Studio Grša',
    short_name: 'Hair Studio Grša',
    start_url: '/',
    display: 'standalone',
    background_color: '#090806',
    theme_color: '#090806',
    icons: logo ? [192, 512].map(size => ({
      src: '/media/' + logo.id + '?icon=' + size,
      sizes: size + 'x' + size,
      type: 'image/png',
    })) : [{ src: '/brand/grsa.jpg', sizes: '150x150', type: 'image/jpeg' }],
  }
}
