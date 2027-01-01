import type { Page } from '@playwright/test'
import { answer, button, checkScreen, deleteAccount, makeFood, openTab, saveAccount, saved } from './helpers'
import { expect, test } from './test'

test.skip(({ browserName }) => browserName === 'webkit', 'Safari only keeps a secure cookie over HTTPS')

const DAYS = ['segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado', 'domingo']
const sheet = (page: Page) => page.getByRole('dialog')
/** Every meal of the week, as it shows on the screen. */
async function week(page: Page) {
  const days: string[][] = []
  for (const day of DAYS) {
    await button(page, new RegExp(`, ${day}`)).click()
    days.push(await page.locator('.day-line .what small').allTextContents())
  }
  return days
}

test('the food is made with the person, screen by screen', async ({ page }) => {
  await answer(page)
  await saveAccount(page)
  await openTab(page, 'Comida')
  await checkScreen(page)
  await button(page, 'Montar minha comida').click()
  await expect(page.getByLabel('Altura')).toBeVisible()
  await page.getByLabel('Altura').fill('17')
  await button(page, 'Continuar').click()
  await expect(page.getByRole('alert')).toHaveText('Confere a altura, em centímetros.')
  await page.getByLabel('Altura').fill('1,76')
  await checkScreen(page)
  await button(page, 'Continuar').click()
  await checkScreen(page)
  await button(page, 'Sentado a maior parte').click()
  await checkScreen(page)
  await button(page, 'Subir no ritmo certo').click()
  await checkScreen(page)
  await button(page, 'Nenhum desses').click()
  await checkScreen(page)
  await button(page, 'Posso comer de tudo').click()
  await page.reload() // what was answered stays
  await expect(page.getByRole('heading', { name: 'O que você come de boa?' })).toBeVisible()
  await button(page, 'Arroz integral').click()
  await checkScreen(page)
  await button(page, 'Só essa comida').click()
  await button(page, 'Voltar').click()
  await button(page, 'Arroz integral').click()
  await button(page, 'Como de tudo').click()
  await checkScreen(page)
  await button(page, '5 vezes').click()
  await checkScreen(page)
  await button(page, 'Enjoo, quero variar').click()

  await expect(page.getByRole('heading', { name: 'Sua comida', exact: true })).toBeVisible()
  await checkScreen(page)
  const days = await week(page)
  expect(days.every((day) => day.length === 5)).toBe(true)
  expect(new Set(days.map((day) => day.join())).size).toBe(7) // no day like another
  for (let i = 1; i < 7; i++) expect(days[i]![2]).not.toBe(days[i - 1]![2]) // nor the same lunch twice in a row
  await page.locator('.why').first().click()
  await expect(sheet(page).getByRole('heading', { name: /^Por que [\d.]+ kcal por dia\?$/ })).toBeVisible()
  await checkScreen(page)
  await button(page, 'Fechar').click()

  await expect(async () => {
    const { food, menu, settings } = await saved(page)
    expect(food).toMatchObject({ height_cm: 176, activity: 'sitting', aim: 'gain', likes: null, meals: 5, vary: true, care: false })
    expect(menu.kcal).toBeGreaterThan(menu.keep)
    expect(settings.hours).toMatchObject({ morning: 10, lunch: 13 })
  }).toPass()
  await openTab(page, 'Hoje')
  await expect(page.locator('.day-line .check')).toHaveCount(5)
  await deleteAccount(page)
})

test('who eats few things only sees those, and what is forbidden never shows up', async ({ page }) => {
  await answer(page)
  await saveAccount(page)
  const likes = ['Frango grelhado', 'Carne moída', 'Arroz', 'Feijão', 'Batata', 'Pão francês', 'Tapioca', 'Banana', 'Cenoura', 'Pasta de amendoim']
  await makeFood(page, { avoid: ['Lactose', 'Ovo'], likes })
  const { menu, food } = await saved(page)
  expect(food.avoid.sort()).toEqual(['egg', 'lactose'])
  const used = new Set(
    Object.values(menu.options).flatMap((meals) => (meals as { parts: { food: string }[] }[]).flatMap(({ parts }) => parts.map((part) => part.food))),
  )
  expect([...used].filter((id) => !food.likes.includes(id))).toEqual([])
  expect(used.size).toBeGreaterThan(6)
  await expect(page.getByText('Se você tem alergia, lê o rótulo sempre.')).toBeVisible()

  // Another restriction: what goes out of the menu goes out of the list too.
  await button(page, /^Não pode comer/).click()
  await page.getByRole('button', { name: 'Amendoim', exact: true }).click()
  await button(page, 'Continuar').click()
  await expect(page.getByText('Pronto, a semana se refez.')).toBeVisible()
  await expect(button(page, /^O que você come/)).toContainText('9 comidas')
  for (const day of await week(page)) expect(day.join()).not.toMatch(/amendoim/i)

  // Too few to reach the target: the app says so.
  await button(page, /^O que você come/).click()
  for (const name of likes.slice(0, -1).filter((name) => name !== 'Arroz' && name !== 'Frango grelhado'))
    await page.getByRole('button', { name, exact: true }).click()
  await button(page, 'Só essas 2 comidas').click()
  await expect(page.getByRole('heading', { name: 'Falta comida na sua lista' })).toBeVisible()
  await checkScreen(page)

  // And with nothing that holds a meal together, there is no week to make.
  await button(page, 'Marcar mais comidas').click()
  await page.getByRole('button', { name: 'Frango grelhado', exact: true }).click()
  await button(page, 'Só essa comida').click()
  await expect(page.getByRole('alert')).not.toBeEmpty()
  await deleteAccount(page)
})

test('one meal: another one, choosing, the portions, loving it and never again', async ({ page }) => {
  await answer(page)
  await saveAccount(page)
  await makeFood(page)
  await openTab(page, 'Hoje')
  const today = async () => (await saved(page)).today
  await button(page, 'Comi: almoço').click()
  await expect(async () => expect((await today()).eaten.lunch).toBeGreaterThan(20)).toPass()

  await page.locator('.lunch .what').click()
  const name = sheet(page).locator('.meal-name')
  const first = (await name.textContent())!
  await checkScreen(page)
  await button(page, 'Não quero essa').click()
  await expect(name).not.toHaveText(first)
  await button(page, 'Deixa eu escolher').click()
  await checkScreen(page)
  await sheet(page)
    .getByRole('button', { name: new RegExp(`^${first}`) })
    .first()
    .click()
  await expect(name).toHaveText(first)

  const grams = async () => Number(/(\d+) g de proteína/.exec((await sheet(page).locator('p[aria-live]').textContent())!)![1])
  const before = await grams()
  const main = sheet(page).locator('.parts li').nth(1)
  await main.getByRole('button', { name: /^Menos/ }).click()
  expect(await grams()).toBeLessThan(before)
  const lunch = await grams()
  await expect(async () => expect((await today()).eaten.lunch).toBe(lunch)).toPass() // it was already eaten
  await page.getByRole('switch', { name: 'Adoro, quero ver mais vezes' }).check()
  await expect(async () => expect((await saved(page)).food.loved).toHaveLength(1)).toPass()

  // Taking all of one thing out of the plate, and then for good.
  const last = sheet(page).locator('.parts li').last()
  const food = /^Menos (.+)$/.exec((await last.getByRole('button').first().getAttribute('aria-label'))!)![1]!
  const count = await sheet(page).locator('.parts li').count()
  while ((await sheet(page).locator('.parts li').count()) === count)
    await sheet(page)
      .getByRole('button', { name: `Menos ${food}`, exact: true })
      .click()
  await button(page, `Nunca mais quero ${food}`).click()
  await expect(page.getByText(`Pronto, a semana se refez sem ${food}.`)).toBeVisible()
  await expect(async () => {
    const { food: answers, menu } = await saved(page)
    expect(answers.likes.length).toBeGreaterThan(40)
    const { foods } = await page.evaluate(async () => (await fetch('/api/catalog')).json())
    const id = Object.keys(foods).find((id) => foods[id].name === food)!
    expect(JSON.stringify(menu.options)).not.toContain(`"${id}"`)
  }).toPass()

  await openTab(page, 'Comida')
  const old = await week(page)
  await button(page, 'Quero outra semana').click()
  await expect(page.getByText('Outra semana, com as mesmas metas.')).toBeVisible()
  expect(await week(page)).not.toEqual(old)
  await button(page, 'Desfazer').click()
  expect(await week(page)).toEqual(old)

  await page.getByRole('switch', { name: 'Mostrar as calorias' }).uncheck()
  await expect(page.getByText('kcal')).toHaveCount(0)
  await openTab(page, 'Hoje')
  await expect(page.getByText('kcal')).toHaveCount(0)
  await deleteAccount(page)
})

test('an illness means a nutritionist, not a number', async ({ page }) => {
  await answer(page)
  await saveAccount(page)
  await page.goto('/app#comida-1')
  await page.getByLabel('Altura').fill('176')
  await button(page, 'Continuar').click()
  await button(page, 'Sentado a maior parte').click()
  await button(page, 'Subir no ritmo certo').click()
  await page.getByLabel('Tenho ou já tive transtorno alimentar').check()
  await button(page, 'Continuar').click()
  await expect(page.getByRole('heading', { name: 'Quem monta a sua é um nutricionista' })).toBeVisible()
  await checkScreen(page)
  await expect(async () => {
    const { food, menu, settings } = await saved(page)
    expect([food.care, menu, settings.hidden]).toEqual([true, null, ['protein']])
    expect(JSON.stringify(food)).not.toMatch(/transtorno/i) // which one it is stays with the person
  }).toPass()
  await openTab(page, 'Hoje')
  await expect(page.getByText(/kcal|proteína/i)).toHaveCount(0)

  await openTab(page, 'Comida')
  await button(page, 'Marquei errado').click()
  await button(page, 'Nenhum desses').click()
  await expect(page.locator('.day-line .what')).not.toHaveCount(0)
  await openTab(page, 'Hoje')
  await expect(page.getByRole('progressbar', { name: 'Proteína de hoje' })).toBeVisible()
  await deleteAccount(page)
})

test('the scale fixes the target', async ({ page }) => {
  await answer(page)
  await saveAccount(page)
  await makeFood(page)
  const kcal = (await saved(page)).menu.kcal
  await page.route('**/api/me', async (route) => {
    if (route.request().method() !== 'GET') return route.fallback()
    const answer = await route.fetch()
    const me = await answer.json()
    await route.fulfill({
      response: answer,
      json: { ...me, food_check: me.food.extra ? null : { week_kg: 0, low_kg: 0.17, high_kg: 0.35, change: 150 } },
    })
  })
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Bora comer um pouco mais?' })).toBeVisible()
  await expect(page.getByText('Seu peso tá parado, e o alvo é subir de 170 g a 350 g.')).toBeVisible()
  await checkScreen(page)
  await button(page, 'Acertar a meta').click()
  await expect(page.getByText(/^Meta nova: [\d.]+ kcal por dia\.$/)).toBeVisible()
  await expect(async () => {
    const { food, menu } = await saved(page)
    expect([food.extra, menu.kcal]).toEqual([150, kcal + 150])
  }).toPass()
  await button(page, 'Desfazer').click()
  await expect(async () => expect((await saved(page)).menu.kcal).toBe(kcal)).toPass()
  await deleteAccount(page)
})

test('the AI only marks what the person wrote', async ({ page }) => {
  await answer(page)
  await saveAccount(page)
  await makeFood(page, { avoid: ['Peixe'] })
  await button(page, /^O que você come/).click()
  await page.route('**/api/food/taste', (route) => route.fulfill({ json: { likes: ['ovo', 'peixe'], dislikes: ['brocolis'], only: false } }))
  await page.getByLabel('Se preferir, escreve do seu jeito').fill('Amo ovo e peixe, odeio brócolis')
  await button(page, 'Marcar pra mim').click()
  await expect(page.getByText('Marquei o que entendi. Confere aí embaixo.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Ovo', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await expect(button(page, 'Brócolis')).toHaveAttribute('aria-pressed', 'false')
  await expect(button(page, 'Peixe assado')).toHaveCount(0) // what cannot be eaten is not on the list, even if the AI says so
  await page.unroute('**/api/food/taste')
  await button(page, 'Marcar pra mim').click() // the tests run without a key
  await expect(page.getByText('Não consegui ler agora. Marca na lista, que dá no mesmo.')).toBeVisible()
  await deleteAccount(page)
})

test('the shopping list adds up what is left of the week', async ({ page }) => {
  await page.clock.install({ time: new Date('2027-01-06T12:00:00') }) // a Wednesday
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'share', { value: async ({ text }: ShareData) => void (document.title = text!) })
  })
  await answer(page)
  await saveAccount(page)
  await makeFood(page, { likes: ['Arroz', 'Feijão', 'Frango grelhado', 'Ovo', 'Banana', 'Leite', 'Aveia', 'Brócolis', 'Pão francês'] })
  await button(page, 'Lista de compras').click()
  const { menu } = await saved(page)
  let eggs = 0
  let rice = 0
  for (const day of menu.days.slice(2)) {
    for (const [slot, n] of Object.entries<number>(day)) {
      for (const { food, n: portions } of menu.options[slot][n].parts) {
        if (food === 'ovo') eggs += portions
        if (food === 'arroz') rice += portions * 45 * 0.36
      }
    }
  }
  const list = sheet(page)
  if (eggs) await expect(list.getByLabel(`${eggs} ovos`)).toBeVisible()
  const grams = Math.ceil(rice / 50) * 50
  await expect(list.getByLabel(/^Arroz, /)).toBeVisible()
  await expect(list.locator('label', { hasText: /^Arroz, / })).toHaveText(grams < 1000 ? `Arroz, ${grams} g` : /kg$/)
  await checkScreen(page)
  await list.getByLabel(/^Arroz, /).check()
  await button(page, 'Mandar a lista').click()
  await expect(page).toHaveTitle(/Feijão, .*g/)
  expect(await page.title()).not.toContain('Arroz') // already at home
  await button(page, 'Semana que vem').click()
  await expect(list.getByLabel(/^Arroz, /)).not.toBeChecked()
  await button(page, 'De hoje a domingo').click()
  await expect(list.getByLabel(/^Arroz, /)).toBeChecked()
  await button(page, 'Fechar').click()
  await deleteAccount(page)
})

test('where the food is not open yet, nothing talks about it', async ({ page }) => {
  await page.route('**/api/me', async (route) => {
    const answer = await route.fetch()
    await route.fulfill({ response: answer, json: { ...(await answer.json()), food_open: false } })
  })
  await answer(page)
  await saveAccount(page)
  await expect(page.getByRole('heading', { name: 'Proteína' })).toBeVisible() // the count of protein stays
  await expect(page.getByText('Montar minha comida')).toHaveCount(0)
  await expect(page.getByRole('navigation', { name: 'App' }).getByRole('link', { name: 'Comida' })).toHaveCount(0)
  await checkScreen(page)
  for (const place of ['comida', 'comida-1']) {
    await page.goto(`/app#${place}`)
    await expect(page.getByRole('link', { name: 'Hoje', exact: true })).toHaveAttribute('aria-current', 'page')
  }
  await deleteAccount(page)
})

test('the food opens without internet', async ({ page, context }) => {
  await answer(page)
  await saveAccount(page)
  await makeFood(page)
  await page.evaluate(() => navigator.serviceWorker.ready)
  await context.setOffline(true)
  await page.reload()
  await page.locator('.lunch .what').click()
  const name = sheet(page).locator('.meal-name')
  const first = (await name.textContent())!
  await button(page, 'Não quero essa').click() // the other choices are already in the phone
  await expect(name).not.toHaveText(first)
  const second = (await name.textContent())!
  await button(page, 'Fechar').click()
  await button(page, 'Quero outra semana').click()
  await expect(page.getByText(/internet/)).toBeVisible()
  await context.setOffline(false)
  await expect(async () => {
    const { menu } = await saved(page)
    const day = (new Date().getDay() + 6) % 7
    expect(menu.options.lunch[menu.days[day].lunch].name).toBe(second)
  }).toPass()
  await deleteAccount(page)
})
