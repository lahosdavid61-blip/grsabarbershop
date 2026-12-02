import type { MetadataRoute } from 'next'
export default function robots(): MetadataRoute.Robots {
  const origin = process.env.SITE_ORIGIN?.replace(/\/$/, '')
  return {
    rules:
      process.env.ALLOW_INDEXING === 'true'
        ? { userAgent: '*', allow: '/', disallow: ['/api', '/admin', '/*/manage'] }
        : { userAgent: '*', disallow: '/' },
    ...(origin ? { sitemap: origin + '/sitemap.xml' } : {}),
  }
}
