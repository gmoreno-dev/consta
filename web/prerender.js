// Writes each page's HTML into dist/, so it shows up before the JavaScript loads, and the files for the search engines.
import { readFile, writeFile } from 'node:fs/promises'
import { createElement } from 'react'
import { renderToString } from 'react-dom/server'
import { createServer } from 'vite'

// WhatsApp and the search engines only take whole addresses. Vercel says which one it is.
const site = process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : ''
const SEARCHED = { index: '/', app: '/app', termos: '/termos' }
const vite = await createServer({ server: { middlewareMode: true, ws: false }, appType: 'custom', logLevel: 'error' })
const { PAGES } = await vite.ssrLoadModule('/vercel.ts')
for (const file of ['index', '404', ...PAGES]) {
  const source = await readFile(`${file}.html`, 'utf8')
  const { default: Page } = await vite.ssrLoadModule(source.match(/import Page from '(.+)'/)[1])
  const built = await readFile(`dist/${file}.html`, 'utf8')
  const page = built.replace('<div id="root"></div>', () => `<div id="root">${renderToString(createElement(Page))}</div>`)
  if (page === built) throw new Error(`dist/${file}.html: #root not found`)
  const address =
    site && SEARCHED[file] && `<link rel="canonical" href="${site}${SEARCHED[file]}" /><meta property="og:url" content="${site}${SEARCHED[file]}" />`
  await writeFile(
    `dist/${file}.html`,
    page.replace('content="/compartilhar.jpg"', `content="${site}/compartilhar.jpg"`).replace('</head>', `${address || ''}</head>`),
  )
}
await vite.close()

await writeFile('dist/robots.txt', `User-agent: *\nDisallow: /api/\n${site && `Sitemap: ${site}/sitemap.xml\n`}`)
const urls = Object.values(SEARCHED)
  .map((path) => `<url><loc>${site}${path}</loc></url>`)
  .join('')
await writeFile(
  'dist/sitemap.xml',
  `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls}</urlset>\n`,
)
