import { headers } from 'next/headers'
import '@fontsource/barlow-condensed/latin-600.css'
import '@fontsource/barlow-condensed/latin-ext-600.css'
import '@fontsource/dm-sans/latin-400.css'
import '@fontsource/dm-sans/latin-ext-400.css'
import '@fontsource/dm-sans/latin-600.css'
import '@fontsource/dm-sans/latin-ext-600.css'
import './studio.css'
const themeScript =
  "try{var v=localStorage.getItem('grsa-theme');document.documentElement.dataset.theme=v||((matchMedia('(prefers-color-scheme: dark)').matches)?'dark':'light')}catch(e){}"
export default async function Layout({ children }: { children: React.ReactNode }) {
  const lang = (await headers()).get('x-studio-lang') || 'sr'
  return (
    <html lang={lang === 'sr' ? 'sr-Latn' : lang} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>{children}</body>
    </html>
  )
}
