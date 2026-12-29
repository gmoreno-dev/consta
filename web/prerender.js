// Writes each page's HTML into dist/, so it shows up before the JavaScript loads.
import { readFile, writeFile } from 'node:fs/promises'
import { createElement } from 'react'
import { renderToString } from 'react-dom/server'
import { createServer } from 'vite'

const vite = await createServer({ server: { middlewareMode: true, ws: false }, appType: 'custom', logLevel: 'error' })
for (const file of ['index', 'entrar', 'cadastro', 'termos', 'senha', 'app']) {
  const source = await readFile(`${file}.html`, 'utf8')
  const { default: Page } = await vite.ssrLoadModule(source.match(/import Page from '(.+)'/)[1])
  const built = await readFile(`dist/${file}.html`, 'utf8')
  const page = built.replace('<div id="root"></div>', () => `<div id="root">${renderToString(createElement(Page))}</div>`)
  if (page === built) throw new Error(`dist/${file}.html: #root not found`)
  await writeFile(`dist/${file}.html`, page)
}
await vite.close()
