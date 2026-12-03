import { mkdir } from 'node:fs/promises'
import sharp from 'sharp'

const source = 'public/images/details/tool-study.jpg'
const output = 'public/images/details/optimized'
await mkdir(output, { recursive: true })

for (const width of [384, 768, 1120]) {
  const image = sharp(source).resize({ width, withoutEnlargement: true })
  await Promise.all([
    image.clone().avif({ quality: 46 }).toFile(output + '/shears-' + width + '.avif'),
    image.clone().webp({ quality: 77 }).toFile(output + '/shears-' + width + '.webp'),
  ])
}
