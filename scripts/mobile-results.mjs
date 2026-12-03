import fs from 'node:fs/promises'

const result = JSON.parse(await fs.readFile('artifacts/lighthouse-mobile.json', 'utf8'))
if (result.runtimeError) throw Error(result.runtimeError.message)
const { categories, audits } = result
const report = {
  performance: Math.round(categories.performance.score * 100),
  accessibility: Math.round(categories.accessibility.score * 100),
  lcpMs: Math.round(audits['largest-contentful-paint'].numericValue),
  lcpElement: audits['largest-contentful-paint-element']?.details?.items?.[0]?.items?.[0]?.node?.selector,
  cls: audits['cumulative-layout-shift'].numericValue,
  findings: Object.values(audits).filter(a => a.score !== null && a.score < 0.9).map(a => a.id),
}
console.log('STUDIO_MOBILE_RESULTS ' + JSON.stringify(report))
