import type { MetadataRoute } from 'next'
import { pages, languages, url } from '@/lib/types'
export default function sitemap(): MetadataRoute.Sitemap {
  const base = process.env.SITE_ORIGIN?.replace(/\/$/, '')
  if (!base) return []
  return pages
    .filter((p) => p !== 'manage')
    .flatMap((p) =>
      languages.map((l) => ({
        url: base + url(l, p),
        alternates: {
          languages: Object.fromEntries(
            languages.map((k) => [k === 'sr' ? 'sr-Latn' : k, base + url(k, p)]),
          ),
        },
      })),
    )
}
