import { headers } from 'next/headers'
import '@fontsource/cinzel/latin-600.css'
import '@fontsource/cinzel/latin-ext-600.css'
import '@fontsource/dm-sans/latin-400.css'
import '@fontsource/dm-sans/latin-ext-400.css'
import '@fontsource/dm-sans/latin-600.css'
import '@fontsource/dm-sans/latin-ext-600.css'
import { openingScript } from '@/lib/opening'
import './studio.css'
const themeScript =
  "try{var v=localStorage.getItem('grsa-theme');document.documentElement.dataset.theme=v||'dark'}catch(e){}"
export default async function Layout({ children }: { children: React.ReactNode }) {
  const lang = (await headers()).get('x-studio-lang') || 'sr'
  return (
    <html lang={lang === 'sr' ? 'sr-Latn' : lang} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
        <script dangerouslySetInnerHTML={{ __html: openingScript }} />
      </head>
      <body>{children}</body>
    </html>
  )
}
