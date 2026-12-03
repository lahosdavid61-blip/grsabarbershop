import { cache } from 'react'
import { cookies } from 'next/headers'
import { notFound, redirect } from 'next/navigation'
import type { Metadata } from 'next'
import { StudioSite } from '@/components/StudioSite'
import { languages, pages, url, type Page, type Lang } from '@/lib/types'
import { words } from '@/lib/copy'
import { studioData } from '@/server/db'
import { instagram } from '@/lib/base'
const readStudio = cache(studioData)
export const dynamic = 'force-dynamic'
type Props = { params: Promise<{ route?: string[] }> }
function parse(parts: string[]) {
  const [lang, slug = 'home'] = parts
  if (parts.length > 2 || !languages.includes(lang as Lang) || !pages.includes(slug as Page))
    notFound()
  return { lang: lang as Lang, page: slug as Page }
}
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const parts = (await params).route || []
  if (!parts.length) return { title: 'Hair Studio Grša' }
  const { lang, page } = parse(parts),
    t = words(lang),
    origin = process.env.SITE_ORIGIN?.replace(/\/$/, '')
  const studio = await readStudio()
  const hero = studio.assets.find(a => a.kind === 'hero')
  const logo = studio.assets.find(a => a.kind === 'logo')
  const darkLogo = studio.assets.find(a => a.kind === 'logo_dark')
  const title = (page === 'home' ? t.city : t[page]) + ' | Hair Studio Grša',
    image = (origin || '') + (hero ? '/media/' + hero.id : '/images/details/tool-study.jpg')
  return {
    title,
    description: t.meta,
    ...(logo ? { icons: {
      icon: [
        { url: '/media/' + logo.id + '?icon=32', sizes: '32x32', type: 'image/png' },
        ...(darkLogo ? [{ url: '/media/' + darkLogo.id + '?icon=32', media: '(prefers-color-scheme: dark)' }] : []),
      ],
      apple: [{ url: '/media/' + logo.id + '?icon=180', sizes: '180x180' }],
    }} : { icons: { icon: '/brand/grsa.jpg', apple: '/brand/grsa.jpg' } }),
    robots: { index: process.env.ALLOW_INDEXING === 'true' && page !== 'manage', follow: true },
    ...(origin
      ? {
          metadataBase: new URL(origin),
          alternates: {
            canonical: origin + url(lang, page),
            languages: Object.fromEntries([
              ...languages.map((l) => [l === 'sr' ? 'sr-Latn' : l, origin + url(l, page)]),
              ['x-default', origin + url('sr', page)],
            ]),
          },
        }
      : {}),
    openGraph: {
      title,
      description: t.meta,
      type: 'website',
      siteName: 'Hair Studio Grša',
      locale: { sr: 'sr_RS', hu: 'hu_HU', en: 'en_GB' }[lang],
      images: [{ url: image, alt: hero?.caption[lang] ?? t.toolAlt }],
    },
  }
}
export default async function PageView({ params }: Props) {
  const parts = (await params).route || []
  if (!parts.length) {
    const saved = (await cookies()).get('grsa_lang')?.value
    redirect(url(languages.includes(saved as Lang) ? (saved as Lang) : 'sr'))
  }
  const { lang, page } = parse(parts),
    studio = await readStudio(),
    s = studio.settings
  const schema = {
    '@context': 'https://schema.org',
    '@type': 'HairSalon',
    name: 'Hair Studio Grša',
    telephone: s.phone,
    email: s.email,
    areaServed: { '@type': 'City', name: 'Subotica' },
    sameAs: [instagram],
    ...(s.location_verified
      ? {
          address: {
            '@type': 'PostalAddress',
            streetAddress: s.address,
            addressLocality: 'Subotica',
            addressCountry: 'RS',
          },
          geo: { '@type': 'GeoCoordinates', latitude: s.latitude, longitude: s.longitude },
        }
      : {}),
    ...(s.hours_verified
      ? {
          openingHoursSpecification: studio.hours.map((h) => ({
            '@type': 'OpeningHoursSpecification',
            dayOfWeek: [
              '',
              'Monday',
              'Tuesday',
              'Wednesday',
              'Thursday',
              'Friday',
              'Saturday',
              'Sunday',
            ][h.weekday],
            opens: h.opens,
            closes: h.closes,
          })),
        }
      : {}),
  }
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(schema).replace(/</g, '\\u003c') }}
      />
      <StudioSite initialLang={lang} page={page} studio={studio} />
    </>
  )
}
