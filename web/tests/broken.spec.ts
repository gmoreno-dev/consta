import { expect, test } from '@playwright/test' // not ours: here the page breaks on purpose

test('when something breaks, the person gets a way out instead of a blank page', async ({ page }) => {
  await page.addInitScript(() => {
    if (!sessionStorage.broken) localStorage.setItem('consta.app', JSON.stringify({ draft: { answers: {} }, catalog: { foods: {} } }))
    sessionStorage.broken = 'once'
  })
  await page.goto('/app')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('A barra caiu aqui do nosso lado.')
  await page.getByText('Continua assim?').click()
  await page.getByRole('button', { name: 'Limpar e entrar de novo' }).click()
  await page.waitForURL('**/entrar')
  await page.goto('/app')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('O que você quer do treino?')
})
