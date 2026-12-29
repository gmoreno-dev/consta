import type { Page } from '@playwright/test'
import { answer, button, checkScreen, deleteAccount, openTab, saveAccount, saved, server } from './helpers'
import { expect, test } from './test'

test.skip(({ browserName }) => browserName === 'webkit', 'Safari only keeps a secure cookie over HTTPS')

/** This many days ago, as 2026-12-29, on the clock of the page. */
const ago = (page: Page, days: number) => page.evaluate((days) => new Date(Date.now() - days * 864e5).toLocaleDateString('sv'), days)

/** Puts finished workouts in the account, one for each number of days ago, all with the exercises of the next one and the same load. */
async function trained(page: Page, days: number[], reps: (max: number) => number, kg = 30) {
  const me = await saved(page)
  const list: { exercise_id: number; sets: number; max_reps: number }[] = me.days[0].exercises
  const sets = list.flatMap(({ exercise_id, sets, max_reps }) =>
    Array.from({ length: sets }, (_, i) => ({ exercise_id, number: i + 1, weight_kg: kg, reps: reps(max_reps), reps_left: 2 })),
  )
  for (const day of days) await server(page, 'PUT', `/workouts/${await ago(page, day)}`, { day: me.days.length - 1, sets, finished: true }) // so the next one is still the first
  await page.reload()
}

test('every number says where it came from', async ({ page }) => {
  await answer(page)
  await saveAccount(page)
  for (const [tap, question] of [
    ['112 g', 'Por que 112 g de proteína?'],
    ['2,5 litros', 'Por que 2,5 litros?'],
    ['7 horas', 'Por que 7 horas?'],
  ] as const) {
    await page.locator('.why', { hasText: tap }).click()
    const sheet = page.getByRole('dialog', { name: question })
    await expect(sheet.getByRole('link').first()).toHaveAttribute('href', /^https:\/\/doi\.org\//)
    await checkScreen(page)
    await button(page, 'Fechar').click()
  }
  await openTab(page, 'Ficha')
  await page.locator('.muscles').getByRole('button', { name: /^Costas/ }).click()
  await expect(page.getByRole('dialog', { name: /^Por que \d+ séries de costas\?$/ })).toBeVisible()
  await checkScreen(page)
  await deleteAccount(page)
})

test('the meals add up to the protein, and change with who eats them', async ({ page }) => {
  await answer(page)
  await saveAccount(page)
  const title = page.getByRole('heading', { level: 1 })
  for (const meal of ['café da manhã', 'almoço', 'lanche', 'jantar']) await button(page, `Comi: ${meal}`).click()
  await expect(title).toHaveText('Faltam três anilhas pra fechar a barra') // the four together are enough
  const all = (await saved(page)).today.protein_g
  expect(all).toBeGreaterThanOrEqual(112)
  await button(page, 'Comi: jantar').click()
  await expect(button(page, 'Comi: jantar')).toHaveAttribute('aria-pressed', 'false')
  await expect(async () => {
    const { today } = await saved(page)
    expect(Object.keys(today.eaten).sort()).toEqual(['breakfast', 'lunch', 'snack'])
    expect(today.protein_g).toBeLessThan(all)
  }).toPass()

  await button(page, /^Almoço/).click()
  const sheet = page.getByRole('dialog', { name: 'Almoço' })
  await checkScreen(page)
  const first = await sheet.locator('.meal-name').textContent()
  await button(page, 'Não quero essa').click()
  await expect(sheet.locator('.meal-name')).not.toHaveText(first!, { timeout: 15_000 })
  await button(page, 'Deixa eu escolher').click()
  await checkScreen(page)
  await button(page, /peixe/).first().click()
  await expect(sheet.locator('.meal-name')).toContainText(/peixe/i)
  const grams = async () => parseInt((await sheet.locator('.load b').textContent())!)
  const before = await grams()
  await button(page, 'Uma porção a mais').click()
  expect(await grams()).toBeGreaterThan(before)
  const lunch = await grams()
  await button(page, 'Fechar').click()
  await expect(button(page, /^Almoço/)).toContainText(`${lunch} g`)
  await expect(async () => expect((await saved(page)).today.eaten.lunch).toBe(lunch)).toPass() // it was already eaten

  await openTab(page, 'Ajustes')
  await button(page, /^O que você não come/).click()
  await checkScreen(page)
  await button(page, 'Peixe').click()
  await button(page, 'Fechar').click()
  await openTab(page, 'Hoje')
  await expect(button(page, /^Almoço/)).not.toContainText(/peixe/i)
  await expect(async () => expect((await saved(page)).settings.avoid).toEqual(['fish'])).toPass()
  await deleteAccount(page)
})

test('the rest: how long, with sound, and skipping it', async ({ page }) => {
  await page.addInitScript(() => {
    const start = OscillatorNode.prototype.start
    OscillatorNode.prototype.start = function (when) {
      document.documentElement.dataset.rings = String(Number(document.documentElement.dataset.rings ?? 0) + 1)
      return start.call(this, when)
    }
  })
  await answer(page)
  await saveAccount(page)
  await button(page, 'Começar').click()
  await button(page, 'Descanso 2:00').click()
  await checkScreen(page)
  await button(page, '3:00').click()
  await button(page, 'Fechar').click()
  await page.locator('.weights button').first().click()
  await page.locator('.reps button').first().click()
  await expect(button(page, /^Descansa (3:00|2:5\d)$/)).toBeVisible()
  await expect(page.locator('html')).toHaveAttribute('data-rings', '3') // three notes, booked for the end
  await button(page, /^Descansa/).click()
  await page.getByRole('switch', { name: 'Tocar um som no fim' }).uncheck()
  await button(page, 'Pular esse descanso').click()
  await expect(button(page, 'Descanso 3:00')).toBeVisible()
  await button(page, 'No ponto').click()
  await page.locator('.reps button').first().click()
  await expect(button(page, /^Descansa/)).toBeVisible()
  await expect(page.locator('html')).toHaveAttribute('data-rings', '3')
  await expect(async () => expect((await saved(page)).settings).toMatchObject({ rest_seconds: 180, sound: false })).toPass()

  await button(page, /^Exercício 1 de/).click()
  await checkScreen(page)
  await page.getByRole('dialog').getByRole('listitem').nth(2).getByRole('button').click()
  await expect(button(page, /^Exercício 3 de/)).toBeVisible()
  await deleteAccount(page)
})

test('a lighter set to warm up, and only once for each muscle', async ({ page }) => {
  await answer(page)
  await saveAccount(page)
  await trained(page, [3], (max) => max - 1)
  await button(page, 'Começar').click()
  await expect(page.locator('.warmup')).toContainText(/5 repetições com (24|22,5|20) kg/) // 80% of 30, in the steps of the gear
  await checkScreen(page)
  await button(page, 'Fiz todas iguais à última vez').click()
  await expect(button(page, /^Exercício 2 de/)).toBeVisible()
  await button(page, 'Errei, voltar').click()
  await expect(page.locator('.warmup')).toHaveCount(0)
  await deleteAccount(page)
})

test('a load that is stuck shows the two ways out', async ({ page }) => {
  await answer(page)
  await saveAccount(page)
  await trained(page, [9, 6, 3], (max) => max - 2)
  await button(page, 'Começar').click()
  await expect(page.getByRole('heading', { name: 'Faz três treinos nos 30 kg' })).toBeVisible()
  await checkScreen(page)
  await button(page, /^Voltar pra .* kg e subir de novo/).click()
  await expect(page.getByRole('heading', { name: /^Faz três treinos/ })).toHaveCount(0)
  await expect(page.getByLabel('Peso em quilos')).not.toHaveValue('30')
  await page.goto('/app#progresso')
  await expect(page.getByText('Parado há três treinos').first()).toBeVisible()
  await deleteAccount(page)
})

test('a day that was forgotten can be written down later', async ({ page }) => {
  await answer(page)
  await saveAccount(page)
  await openTab(page, 'Progresso')
  const [yesterday, before] = [await ago(page, 1), await ago(page, 2)]
  const days = page.locator('.week button')
  await expect(days.nth(5)).toContainText('nada anotado')
  await days.nth(5).click()
  await page.getByLabel('Proteína, em g').fill('120')
  await page.getByLabel('Água, em litros').fill('2,5')
  await button(page, 'Sim').click()
  await checkScreen(page)
  await button(page, 'Fechar').click()
  await expect(days.nth(5)).toContainText('proteína, água e sono')

  await days.nth(4).click()
  await button(page, /^Treino B/).click()
  await button(page, 'Anotar o treino B').click()
  await page.locator('.weights button').first().click()
  await page.locator('.reps button').first().click()
  await expect(page.locator('.rest')).toHaveCount(0) // nobody rests in the past
  await button(page, 'Terminar').click()
  await expect(page.getByText(/^Treino de .* anotado\.$/)).toBeVisible()
  await expect(days.nth(4)).toContainText('treino')
  await checkScreen(page)

  await expect(async () => {
    const { days, workouts } = await server(page, 'GET', '/progress')
    expect(days).toContainEqual(expect.objectContaining({ date: yesterday, protein_g: 120, water_ml: 2500, slept_enough: true }))
    expect(workouts.map((w: { date: string }) => w.date)).toEqual([before])
  }).toPass()
  expect((await saved(page)).today).toMatchObject({ protein_g: 0, water_ml: 0, protein_yesterday_g: 120 })
  await button(page, 'Semana anterior').click()
  await expect(days.filter({ hasText: 'nada anotado' })).toHaveCount(7)
  await expect(button(page, 'Semana seguinte')).toBeEnabled()
  await deleteAccount(page)
})

test('writing down an old workout leaves the one of today alone', async ({ page }) => {
  await answer(page)
  await saveAccount(page)
  await trained(page, [0], (max) => max - 1)
  await expect(page.getByText('Hoje já consta. O próximo é')).toBeVisible()
  const { workout } = await saved(page)
  await openTab(page, 'Progresso')
  await page.locator('.week button').nth(4).click()
  await button(page, /^Anotar o treino/).click()
  await page.locator('.reps button').or(page.locator('.weights button')).first().click()
  if (await page.locator('.reps button').first().isVisible()) await page.locator('.reps button').first().click()
  await page.goBack() // not by the button of the app
  await expect(page.getByText(/^Treino de .* anotado\.$/)).toBeVisible()
  await openTab(page, 'Hoje')
  await expect(page.getByText('Hoje já consta. O próximo é')).toBeVisible()
  await expect(async () => {
    expect((await saved(page)).workout).toEqual(workout)
    expect((await server(page, 'GET', '/progress')).workouts).toHaveLength(2)
  }).toPass()
  await deleteAccount(page)
})

test('the weight is written down in the progress and fixes the protein', async ({ page }) => {
  await answer(page)
  await saveAccount(page)
  await openTab(page, 'Progresso')
  await button(page, 'Anotar').click()
  await page.getByLabel('Peso, em kg').fill('7')
  await page.keyboard.press('Enter')
  await expect(page.getByText('Confere o peso, em quilos.')).toBeVisible()
  await page.getByLabel('Peso, em kg').fill('72,5')
  await page.keyboard.press('Enter')
  await expect(page.getByText('Anotado. Sua proteína agora é 116 g por dia.')).toBeVisible()
  await expect(async () => {
    expect((await saved(page)).answers.weight_kg).toBe(72.5)
    expect((await server(page, 'GET', '/progress')).weights).toMatchObject([{ kg: 72.5 }])
  }).toPass()
  await deleteAccount(page)
})

test('cardio only for who wants it, and hard minutes count twice', async ({ page }) => {
  await answer(page)
  await saveAccount(page)
  await expect(page.getByRole('heading', { name: /^Cardio/ })).toHaveCount(0)
  await openTab(page, 'Ajustes')
  await page.getByRole('switch', { name: 'Cardio' }).check()
  await openTab(page, 'Hoje')
  await button(page, '+20 min').click()
  await page.getByRole('switch', { name: /^Foi puxado/ }).check()
  await button(page, '+10 min').click()
  await expect(page.getByRole('heading', { name: /^Cardio 40 de/ })).toBeVisible()
  await checkScreen(page)
  await button(page, 'Desfazer').click()
  await expect(async () => expect(await saved(page)).toMatchObject({ settings: { cardio: true }, today: { cardio_min: 20 } })).toPass()
  await deleteAccount(page)
})

test('a plan made by the old rules can be redone, and undone', async ({ page }) => {
  await answer(page)
  await saveAccount(page)
  const { answers, refused, cleared, days, rules } = await saved(page)
  const old = days.map((day: { exercises: unknown[] }) => ({ ...day, exercises: day.exercises.slice(0, 3) }))
  await server(page, 'PUT', '/me/plan', { answers, refused, cleared, days: old, rules: rules - 1 })
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Sua ficha pode melhorar' })).toBeVisible()
  await checkScreen(page)
  await button(page, 'Refazer a ficha').click()
  await expect(page.getByRole('heading', { name: 'Sua ficha pode melhorar' })).toHaveCount(0)
  await expect(async () => expect(await saved(page)).toMatchObject({ days, rules })).toPass()
  await button(page, 'Desfazer').click()
  await button(page, 'Deixar como tá').click()
  await expect(page.getByRole('heading', { name: 'Sua ficha pode melhorar' })).toHaveCount(0)
  await expect(async () => expect((await saved(page)).days).toEqual(old)).toPass()
  await deleteAccount(page)
})

test('a beginner is told when it is time for more', async ({ page }) => {
  await answer(page, { level: 'Nunca treinei' })
  await saveAccount(page)
  const total = async () => (await saved(page)).days.flatMap((day: { exercises: { sets: number }[] }) => day.exercises).reduce((sum: number, e: { sets: number }) => sum + e.sets, 0)
  const before = await total()
  await trained(page, Array.from({ length: 24 }, (_, i) => i + 1), (max) => max - 1)
  await expect(page.getByRole('heading', { name: 'Você não é mais iniciante' })).toBeVisible()
  await button(page, 'Quero mais séries').click()
  await expect(page.getByText('Ficha nova. Suas cargas continuam.')).toBeVisible()
  await expect(async () => {
    expect((await saved(page)).answers.level).toBe('trained')
    expect(await total()).toBeGreaterThan(before)
  }).toPass()
  await deleteAccount(page)
})

test('without internet the meals and the past days wait for it', async ({ page, context }) => {
  await answer(page)
  await saveAccount(page)
  await page.evaluate(() => navigator.serviceWorker.ready)
  await openTab(page, 'Progresso')
  await expect(page.locator('.week button').nth(5)).toContainText('nada anotado')
  await openTab(page, 'Hoje')
  await context.setOffline(true)
  await page.reload()
  await button(page, 'Comi: almoço').click()
  await button(page, /^Jantar/).click()
  await button(page, 'Não quero essa').click()
  await expect(page.getByText(/^Sem internet não dá pra pedir outra/)).toBeVisible()
  await button(page, 'Fechar').click()
  await openTab(page, 'Progresso')
  await expect(page.getByText(/^Sem internet: o que aparece aqui/)).toBeVisible()
  await page.locator('.week button').nth(5).click()
  await page.getByLabel('Água, em litros').fill('2')
  await button(page, 'Fechar').click()
  await expect(async () => expect(await page.evaluate(() => localStorage.getItem('consta.app'))).toContain('"water_ml":2000')).toPass()
  const yesterday = await ago(page, 1)
  await context.setOffline(false)
  await expect(async () => {
    expect(Object.keys((await saved(page)).today.eaten)).toEqual(['lunch'])
    expect((await server(page, 'GET', '/progress')).days).toContainEqual(expect.objectContaining({ date: yesterday, water_ml: 2000 }))
  }).toPass()

  // What came another day may miss something, so it must not write over the server.
  await context.setOffline(true)
  await page.evaluate(() => {
    const kept = JSON.parse(localStorage.getItem('consta.app')!)
    localStorage.setItem('consta.app', JSON.stringify({ ...kept, history: { ...kept.history, asOf: '2026-01-01' } }))
    location.reload() // in the same breath, before the page writes its own copy again
  })
  await expect(page.getByText('Pra anotar um dia que passou, precisa de internet.')).toBeVisible()
  await expect(page.locator('.week button').nth(5)).toBeDisabled()
  await context.setOffline(false)
  await deleteAccount(page)
})
