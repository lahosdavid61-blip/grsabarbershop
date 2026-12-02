import fs from 'node:fs/promises'
import sharp from 'sharp'
const path = 'artifacts/screens/'
const widths = [320, 390, 768, 1024, 1440, 1920],
  languages = ['sr', 'hu', 'en'],
  themes = ['light', 'dark']
const thumbs = []
for (const [r, w] of widths.entries())
  for (const [l, lang] of languages.entries())
    for (const [t, theme] of themes.entries()) {
      const file = path + w + '-' + lang + '-' + theme + '.png',
        meta = await sharp(file).metadata()
      const height = w < 700 ? 844 : 940
      const tile = await sharp(file)
        .extract({ left: 0, top: 0, width: meta.width, height: Math.min(meta.height, height) })
        .resize(196, 172, { fit: 'contain', background: '#aaa99f' })
        .png()
        .toBuffer()
      thumbs.push({ input: tile, left: 196 * (l * 2 + t), top: 172 * r })
    }
await sharp({ create: { width: 1176, height: 1032, channels: 3, background: '#aaa99f' } })
  .composite(thumbs)
  .jpeg({ quality: 84 })
  .toFile('artifacts/responsive-matrix.jpg')
for (const [name, width, height] of [
  ['desktop', 1440, 940],
  ['mobile', 390, 844],
]) {
  await sharp(path + width + '-sr-light.png')
    .extract({ left: 0, top: 0, width, height })
    .resize({ width: name === 'desktop' ? 1152 : 390 })
    .jpeg({ quality: 83 })
    .toFile('artifacts/' + name + '.jpg')
}
if (process.env.STUDIO_REVIEW_EXPORT === '1') {
  for (const file of ['responsive-matrix', 'desktop', 'mobile'])
    console.log(
      'STUDIO_VISUAL_' +
        file +
        ' ' +
        (await fs.readFile('artifacts/' + file + '.jpg')).toString('base64'),
    )
}
