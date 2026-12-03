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

if (process.env.GITHUB_STEP_SUMMARY) {
  await fs.appendFile(process.env.GITHUB_STEP_SUMMARY, [
    '## Mobile home page', '',
    '| Performance | Accessibility | LCP | CLS |',
    '| --- | --- | --- | --- |',
    '| ' + report.performance + ' | ' + report.accessibility + ' | ' + (report.lcpMs / 1000).toFixed(2) + ' s | ' + report.cls.toFixed(4) + ' |',
    '', 'The studio-qa artifact contains the mobile report and 36 responsive captures.', '',
  ].join('\n'))
}
