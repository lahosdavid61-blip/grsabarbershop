'use client'
import { useEffect, useRef, useState } from 'react'
import { words } from '@/lib/copy'
import { instagram } from '@/lib/base'
import { type Asset, type Lang } from '@/lib/types'
import { Comb, Icon } from './Art'
import posts from '@/data/instagram-gallery.json'
import { Dialog } from './Dialog'
type GalleryPhoto = Asset & { source?: string; image?: string }
const instagramPhotos: GalleryPhoto[] = posts.map(({ id, caption }) => ({
  id, caption, kind: 'gallery', category: 'haircuts', published: true, pair_id: null,
  source: instagram + 'p/' + id + '/', image: '/images/haircuts/' + id + '.webp',
}))
const photoUrl = (photo: GalleryPhoto) => photo.image ?? '/media/' + photo.id

export function Gallery({
  assets,
  lang,
  preview = false,
}: {
  assets: Asset[]
  lang: Lang
  preview?: boolean
}) {
  const t = words(lang),
    [filter, setFilter] = useState('all'),
    [index, setIndex] = useState<number | null>(null),
    [split, setSplit] = useState(50),
    touch = useRef(0)
  const uploaded = assets.filter((a) => ['gallery', 'before', 'after'].includes(a.kind)),
    set: GalleryPhoto[] = uploaded.length ? uploaded : instagramPhotos,
    cats = Array.from(new Set(set.map((a) => a.category)))
  const shown = (filter === 'all' ? set : set.filter((a) => a.category === filter)).slice(
    0,
    preview ? 3 : undefined,
  )
  const active = index === null ? null : shown[index],
    pair = active?.pair_id
      ? set.find(
          (a) =>
            a.pair_id === active.pair_id &&
            ((a.kind === 'before' && active.kind === 'after') ||
              (a.kind === 'after' && active.kind === 'before')),
        )
      : null
  const basePhoto = pair && active?.kind === 'after' ? pair : active
  const afterPhoto = pair && active?.kind === 'after' ? active : pair
  const length = shown.length
  useEffect(() => {
    if (index === null) return
    function key(e: KeyboardEvent) {
      if ((e.target as HTMLElement)?.tagName === 'INPUT') return
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        e.preventDefault()
        setSplit(50)
        setIndex((i) => ((i ?? 0) + length + (e.key === 'ArrowRight' ? 1 : -1)) % length)
      }
    }
    document.addEventListener('keydown', key)
    return () => document.removeEventListener('keydown', key)
  }, [index, length])
  function move(n: number) {
    setIndex((i) => ((i ?? 0) + n + length) % length)
    setSplit(50)
  }
  return (
    <>
      {!preview && cats.length > 1 && (
        <div className="filters">
          <Comb key={filter} />
          {(['all', ...cats] as const).map((c) => (
            <button key={c} aria-pressed={filter === c} onClick={() => setFilter(c)}>
              {t[c]}
            </button>
          ))}
        </div>
      )}
      <div className="gallery-grid">
        {shown.map((a, i) => (
          <button
            key={a.id}
            className="photo"
            onClick={() => {
              setIndex(i)
              setSplit(50)
            }}
          >
            <img src={photoUrl(a)} alt={a.caption[lang]} loading="lazy" />
            <span>
              {a.caption[lang]} <Icon name="diagonal" />
            </span>
          </button>
        ))}
      </div>
      {!preview && <a className="textlink" href={instagram} target="_blank" rel="noreferrer">@hair_studio_grsa <Icon name="diagonal" /></a>}
      {active && basePhoto && (
        <Dialog label={t.gallery} close={() => setIndex(null)} className="viewer">
          <div className="viewer-inner">
            <button
              className="viewer-close round"
              aria-label={t.close}
              onClick={() => setIndex(null)}
            >
              <Icon name="close" />
            </button>
            <figure
              onTouchStart={(e) => {
                touch.current = e.touches[0].clientX
              }}
              onTouchEnd={(e) => {
                const dx = e.changedTouches[0].clientX - touch.current
                if (Math.abs(dx) > 48) move(dx < 0 ? 1 : -1)
              }}
            >
              <div className="viewer-img">
                <img
                  src={photoUrl(basePhoto)}
                  alt={basePhoto.caption[lang]}
                />
                {afterPhoto && (
                  <img
                    className="pair"
                    src={photoUrl(afterPhoto)}
                    alt={t.after + ' · ' + afterPhoto.caption[lang]}
                    style={{ clipPath: 'inset(0 ' + (100 - split) + '% 0 0)' }}
                  />
                )}
              </div>
              <figcaption>{active.caption[lang]} {active.source && (
                <a href={active.source} target="_blank" rel="noreferrer">@hair_studio_grsa</a>
              )}</figcaption>
            </figure>
            {pair && (
              <label>
                {t.compare}
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={split}
                  onChange={(e) => setSplit(+e.target.value)}
                />
              </label>
            )}
            <div className="viewer-controls">
              <button className="round" aria-label={t.prev} onClick={() => move(-1)}>
                <Icon name="back" />
              </button>
              <span>
                {(index ?? 0) + 1} / {length}
              </span>
              <button className="round" aria-label={t.next} onClick={() => move(1)}>
                <Icon name="arrow" />
              </button>
            </div>
          </div>
        </Dialog>
      )}
    </>
  )
}
