import type { Page } from '@playwright/test'
import type { Exercise } from '../src/app/data'
import { MOVES, frame } from '../src/app/moves'
import { answer, button, checkScreen, deleteAccount, logIn, newEmail, openTab, PASSWORD, saveAccount, saved } from './helpers'
import { expect, test } from './test'

/** Taps through the sets until this text shows up. */
async function trainUntil(page: Page, text: string) {
  const weight = page.locator('.weights button').first()
  const right = button(page, 'No ponto')
  const reps = page.locator('.reps button').first()
  const end = page.getByText(text)
  for (;;) {
    await weight.or(right).or(reps).or(end).first().waitFor()
    if (await end.isVisible()) return
    if (await weight.isVisible()) await weight.click()
    else if (await right.isVisible()) await right.click()
    else if (await reps.isVisible()) await reps.click()
  }
}

test('the plan is 11 taps away, without an account', async ({ page }) => {
  const sent: string[] = []
  page.on('request', (request) => void (request.url().includes('/api/') && sent.push(new URL(request.url()).pathname)))
  expect(await answer(page)).toBe(11)
  expect(new Set(sent)).toEqual(new Set(['/api/health', '/api/catalog', '/api/plans/preview'])) // nothing gets saved
  await page.reload()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Sua ficha tá pronta.')
})

test('saving the plan goes to the sign up, even with an old login left in the browser', async ({ page }) => {
  await answer(page)
  await page.evaluate(() => localStorage.setItem('consta.logged-in', '1'))
  await page.getByRole('link', { name: 'Salvar minha ficha' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Onde a gente guarda sua ficha?')
  await expect(async () => expect(await page.evaluate(() => localStorage.getItem('consta.logged-in'))).toBeNull()).toPass()
  expect(new URL(page.url()).pathname).toBe('/cadastro')

  await page.evaluate(() => localStorage.setItem('consta.logged-in', '1'))
  await page.goto('/app')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Sua ficha tá pronta.')
})

test('each question is accessible and fits a small phone', async ({ page }) => {
  await page.goto('/app')
  for (const next of ['Ficar mais forte', 'Tudo por igual', 'Nunca treinei', '3 vezes', 'Academia pequena', 'Pronto']) {
    await button(page, next).waitFor()
    await checkScreen(page)
    await button(page, next).click()
  }
  await button(page, 'Continuar').click()
  await expect(page.getByRole('alert')).toHaveText('Falta a idade.')
  await page.getByLabel('Idade').fill('17')
  await page.getByLabel('Peso, em kg').fill('60,5')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('alert')).toHaveText('Por enquanto a Consta é só pra maiores de 18.')
  await page.getByLabel('Idade').fill('30')
  await expect(page.getByText('Sua proteína: 97 g por dia.')).toBeVisible()
  await checkScreen(page)
  await button(page, 'Continuar').click()
  await expect(button(page, 'Nada dói')).toBeVisible()
  await checkScreen(page)
  await button(page, 'Nada dói').click()
  await expect(page.getByLabel('Estou grávida')).toBeVisible()
  await checkScreen(page)
  await button(page, 'Nenhum desses').click()
  await expect(page.getByText('Trocar').first()).toBeVisible()
  await checkScreen(page)
})

test('the back button of the phone goes to the question before', async ({ page }) => {
  await page.goto('/app')
  await button(page, 'Ganhar músculo').click()
  await button(page, 'Tudo por igual').click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Já treinou com peso?')
  await page.goBack()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Quer caprichar em alguma parte?')
  await button(page, 'Voltar').click()
  await expect(button(page, 'Ganhar músculo')).toHaveAttribute('aria-pressed', 'true')
  await page.goto('/app#pergunta-7') // nobody skips questions
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Já treinou com peso?')
})

test('swaps: one tap, a whole kind of gear, and back', async ({ page }) => {
  await answer(page)
  const names = () => page.locator('.exercise b').allTextContents()
  const before = await names()
  expect(before).toContain('Puxada na frente')
  await button(page, 'Trocar Puxada na frente').click()
  await checkScreen(page)
  await button(page, /Não tem na minha academia/).click()
  await expect(page.getByText(/^Saiu puxada na frente, entrou/)).toBeVisible()
  expect(await names()).not.toContain('Puxada na frente')
  await button(page, 'Não tem polia nenhuma lá. Tirar tudo').click()
  await expect(page.getByText(/^Pronto, troquei mais/)).toBeVisible()
  await expect(async () => expect((await names()).join()).not.toContain('polia')).toPass()
  await button(page, 'Desfazer').click()
  expect(await names()).toEqual(before) // the two steps at once

  await button(page, 'Trocar Supino reto').click()
  await button(page, /Deixa eu escolher/).click()
  await button(page, /^Supino com halteres/).click()
  await expect(page.getByText('Saiu supino reto, entrou supino com halteres.')).toBeVisible()
  expect(await names()).toContain('Supino com halteres')
})

test('each exercise says how to do it and shows the study', async ({ page }) => {
  await answer(page)
  await button(page, /^Supino reto/).click()
  await expect(page.locator('.about li')).toHaveCount(3)
  await expect(page.locator('.about a').first()).toHaveAttribute('href', /^https:\/\/doi\.org\//)
  await checkScreen(page)
})

test('every exercise has a drawing that moves, and stops when asked', async ({ page, request }) => {
  const { exercises } = (await (await request.get('/api/catalog')).json()) as { exercises: Exercise[] }
  expect(Object.keys(MOVES).sort()).toEqual(exercises.map((e) => e.name).sort())
  for (const { name, muscle } of exercises) {
    const shape = (t: number) => frame(MOVES[name]!, muscle, t).map(({ is, d }) => `${is} ${d.replace(/[-\d.]+/g, '#')}`)
    expect(shape(0.5), name).toEqual(shape(0)) // the browser can only go from one drawing to another with the same pieces
    expect(shape(1), name).toEqual(shape(0))
    for (const t of [0, 0.3, 1])
      expect(
        frame(MOVES[name]!, muscle, t)
          .map(({ d }) => d)
          .join(),
        name,
      ).not.toMatch(/NaN|undefined/)
    expect(
      frame(MOVES[name]!, muscle, 0).some(({ is }) => is.includes('painted')),
      name,
    ).toBe(true)
  }

  await answer(page)
  await page.locator('.exercise').first().click()
  const drawing = page.getByRole('img', { name: /^Desenho de como fazer/ })
  await expect(drawing.locator('animate').first()).toBeAttached()
  await button(page, 'Parar o desenho').click()
  await expect(drawing.locator('animate')).toHaveCount(0)
  await expect(drawing.locator('.later').first()).toBeVisible() // both ends at once
  await checkScreen(page)
})

test.describe('with the API out of reach', () => {
  test.use({ serviceWorkers: 'block' }) // in Safari, what passes near the worker cannot be faked

  test('without internet the last question waits and says why', async ({ page }) => {
    await page.route('**/api/plans/preview', (route) => route.abort())
    const waiting = answer(page).catch(() => {})
    await expect(page.getByRole('alert')).toHaveText(/Confere sua internet/, { timeout: 15_000 })
    await page.unroute('**/api/plans/preview')
    await button(page, 'Nenhum desses').click()
    await waiting
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Sua ficha tá pronta.')
  })
})

test.describe('with an account', () => {
  test.skip(({ browserName }) => browserName === 'webkit', 'Safari only keeps a secure cookie over HTTPS')

  test('the plan made before goes into the account, and the workout gets done', async ({ page }) => {
    await answer(page)
    await button(page, 'Trocar Supino reto').click()
    await button(page, /Não quero fazer esse/).click()
    await expect(page.getByText(/^Saiu supino reto/)).toBeVisible()
    const plan = await page.locator('.exercise b').allTextContents()
    await saveAccount(page)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Faltam quatro anilhas pra fechar a barra')
    await checkScreen(page)
    await openTab(page, 'Ficha')
    await expect(page.locator('.exercise b')).toHaveText(plan)
    await checkScreen(page)
    await openTab(page, 'Hoje')

    await button(page, 'Começar').click()
    await checkScreen(page)
    await button(page, '10 kg').or(button(page, 'Só a barra')).first().click()
    await checkScreen(page)
    await button(page, '10 repetições').click() // one tap for a set
    await expect(page.locator('.rest')).toContainText('Descansa')
    await button(page, /Sobrava muito/).click()
    await button(page, 'Errei, voltar').click()
    await expect(page.locator('.sets .done')).toHaveCount(0)

    const first = await page.getByRole('heading', { level: 1 }).textContent()
    await button(page, 'Tá ocupado').click()
    await expect(page.getByRole('heading', { level: 1 })).not.toHaveText(first!)
    await button(page, 'Desfazer').click()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(first!)
    await trainUntil(page, 'Exercício 2 de')
    await button(page, 'Sair').click()
    await expect(page.getByText('Você parou no meio')).toBeVisible()
    await button(page, 'Continuar').click()
    await expect(page.getByText('Exercício 2 de')).toBeVisible()
    await trainUntil(page, 'Agora consta.')
    await checkScreen(page)
    await button(page, 'Não precisa').click()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Faltam três anilhas pra fechar a barra')
    await expect(page.getByRole('heading', { name: 'Treino B: pernas' })).toBeVisible()

    const me = await saved(page)
    expect(me).toMatchObject({ next: 1, workout: { finished: true, day: 0 } })
    expect(me.workout.sets).toHaveLength(me.days[0].exercises.reduce((sum: number, e: { sets: number }) => sum + e.sets, 0))
    await openTab(page, 'Progresso')
    await page.locator('.history').first().click()
    await expect(page.getByRole('cell', { name: /kg/ }).first()).toBeVisible()
    await checkScreen(page)
    await deleteAccount(page)
  })

  test('the day: water, protein and sleep', async ({ page }) => {
    await answer(page)
    await saveAccount(page)
    await button(page, '5ª garrafa de 500 ml').click()
    await button(page, /^Frango ou carne/).click()
    await button(page, 'Digitar').click()
    await page.getByLabel('Gramas').fill('80')
    await button(page, 'Somar').click()
    await button(page, 'Sim').click()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Falta só o treino pra fechar a barra')
    await expect(async () => {
      expect((await saved(page)).today).toMatchObject({ protein_g: 110, water_ml: 2500, slept_enough: true })
    }).toPass()
    await button(page, 'Desfazer').click()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Faltam duas anilhas pra fechar a barra')
    await deleteAccount(page)
  })

  test('everything works without internet and arrives later', async ({ page, context }) => {
    await answer(page)
    await saveAccount(page)
    await page.evaluate(() => navigator.serviceWorker.ready)
    await context.setOffline(true)
    await page.reload()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Faltam quatro anilhas pra fechar a barra')
    await button(page, '2ª garrafa de 500 ml').click()
    await button(page, /pouco tempo/).click()
    await expect(page.getByText('Exercício 1 de 4')).toBeVisible()
    await trainUntil(page, 'Exercício 2 de')
    await button(page, 'Trocar').click()
    await button(page, /Não quero fazer esse/).click()
    await expect(page.getByText(/Sem internet não dá pra trocar agora/)).toBeVisible()
    await page.reload() // even closing it in the middle
    await expect(page.getByText('Exercício 2 de 4')).toBeVisible()
    await trainUntil(page, 'Agora consta.')
    await page.goto('/app#ajustes')
    await button(page, 'Sair').click()
    await expect(page.getByText(/Sem internet agora. Sai depois/)).toBeVisible()

    await context.setOffline(false)
    await expect(async () => {
      expect(await saved(page)).toMatchObject({ next: 1, today: { water_ml: 1000 }, workout: { finished: true } })
    }).toPass()
    await deleteAccount(page)
  })

  test('changing one answer changes only that', async ({ page }) => {
    await answer(page)
    await saveAccount(page)
    await openTab(page, 'Ajustes')
    await checkScreen(page)
    await button(page, /^Vezes por semana/).click()
    await button(page, '3 vezes').click()
    await expect(page.getByText('Ficha refeita. Suas cargas continuam.')).toBeVisible()
    await expect(page.locator('.letters button')).toHaveCount(3)

    await button(page, 'Trocar Leg press')
      .or(button(page, /^Trocar Agachamento/))
      .first()
      .click()
    await button(page, /Não quero fazer esse/).click()
    await expect(page.getByText(/^Saiu/)).toBeVisible()
    const plan = await page.locator('.exercise b').allTextContents()
    await openTab(page, 'Ajustes')
    await button(page, /^Idade e peso/).click()
    await page.getByLabel('Peso, em kg').fill('80')
    await button(page, 'Continuar').click()
    await expect(button(page, /^Idade e peso/)).toContainText('80 kg')
    await openTab(page, 'Ficha')
    await expect(page.locator('.exercise b')).toHaveText(plan) // the weight does not touch the swaps

    await openTab(page, 'Ajustes')
    await page.locator('.chip').click()
    await expect(page.getByText('Voltou. A ficha se refez.')).toBeVisible()
    await page.getByRole('switch', { name: 'Água' }).uncheck()
    await openTab(page, 'Hoje')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Faltam três anilhas pra fechar a barra')
    await expect(page.getByRole('heading', { name: 'Água' })).toHaveCount(0)
    await expect(async () => {
      expect(await saved(page)).toMatchObject({ answers: { days: 3, weight_kg: 80 }, refused: {}, settings: { hidden: ['water'] } })
    }).toPass()
    await deleteAccount(page)
  })

  test('the workout stays locked until a doctor clears it', async ({ page }) => {
    await answer(page, { health: 'Tenho problema no coração', pain: 'Joelho' })
    await saveAccount(page)
    await button(page, 'Ver o que falta').click()
    await expect(page.getByText('Fala com um médico antes de começar.')).toBeVisible()
    await checkScreen(page)
    await button(page, 'Já fui liberado por um médico').click()
    await openTab(page, 'Hoje')
    await button(page, 'Começar').click()
    await expect(page.getByText('Exercício 1 de')).toBeVisible()
    await deleteAccount(page)
  })

  test('another device gets everything, and its own unsaved plan gives way', async ({ page, browser, baseURL }) => {
    await answer(page, { days: '5 vezes' })
    const email = await saveAccount(page)
    await button(page, '1ª garrafa de 500 ml').click()
    const other = await browser.newContext({ baseURL })
    const second = await other.newPage()
    await answer(second, { days: '2 vezes' })
    await second.goto('/entrar')
    await logIn(second, email)
    await second.waitForURL('**/app')
    await expect(second.getByText('0,5 de 2,5 litros')).toBeVisible()
    await openTab(second, 'Ficha')
    await expect(second.locator('.letters button')).toHaveCount(5)
    await other.close()
    await deleteAccount(page)
  })

  test('one person never sees what another left in the same phone', async ({ page, context }) => {
    await answer(page)
    const first = await saveAccount(page)
    await button(page, '3ª garrafa de 500 ml').click()
    await expect(async () => expect((await saved(page)).today.water_ml).toBe(1500)).toPass()
    await context.clearCookies() // the login ended without a goodbye
    await page.goto('/app')
    await page.waitForURL('/entrar') // so it asks to come back in
    const second = newEmail()
    await page.request.post('/api/users', { data: { email: second, password: PASSWORD } })
    await logIn(page, second)
    await page.waitForURL('**/app')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('O que você quer do treino?')
    expect(await page.evaluate(() => localStorage.getItem('consta.app'))).not.toContain(first)
    await context.clearCookies()
    await page.goto('/app')
    await page.waitForURL('/entrar')
    await logIn(page, first)
    await expect(page.getByText('1,5 de 2,5 litros')).toBeVisible()
    await deleteAccount(page)
  })

  test('goes to the home screen of the phone with one tap', async ({ page }) => {
    await answer(page)
    await saveAccount(page)
    await openTab(page, 'Ajustes')
    await expect(page.getByText('Pôr a Consta na tela de início')).toHaveCount(0) // not where the browser cannot do it
    await page.evaluate(() => {
      const offer = Object.assign(new Event('beforeinstallprompt'), { prompt: async () => void (document.title = 'pediu') })
      dispatchEvent(offer)
    })
    await page.getByText('Pôr a Consta na tela de início').click()
    await expect(page).toHaveTitle('pediu')
    await expect(page.getByText('Pôr a Consta na tela de início')).toHaveCount(0)
    await deleteAccount(page)
  })

  test('on an iPhone the reminder explains the step that is missing', async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'userAgent', { value: 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X)' })
      delete (window as { PushManager?: unknown }).PushManager
    })
    await answer(page)
    await saveAccount(page)
    await openTab(page, 'Ajustes')
    await button(page, /^Lembretes/).click()
    await checkScreen(page)
    await button(page, /^18h/).click()
    await expect(page.getByRole('heading', { name: 'No iPhone falta um passo' })).toBeVisible()
    await button(page, 'Fechar').click()
    await expect(button(page, /^Lembretes/)).toContainText('Treino às 18h')
    await expect(async () => expect((await saved(page)).settings.remind_hour).toBe(18)).toPass()
    await deleteAccount(page)
  })

  test('the reminder is turned on with the permission of the phone', async ({ page, context }) => {
    await context.grantPermissions(['notifications'])
    await page.addInitScript(() => {
      Notification.requestPermission = async () => 'granted'
      PushManager.prototype.subscribe = async () => ({ endpoint: 'https://fcm.googleapis.com/teste' }) as PushSubscription
    })
    await page.route('**/api/push-key', (route) => route.fulfill({ json: { key: 'x' } }))
    const sent = page.waitForRequest((request) => request.url().endsWith('/api/me/push'))
    await answer(page)
    await saveAccount(page)
    await openTab(page, 'Ajustes')
    await button(page, /^Lembretes/).click()
    await page.getByRole('switch', { name: 'Me lembra de dormir' }).check()
    expect((await sent).postDataJSON()).toEqual({ endpoint: 'https://fcm.googleapis.com/teste' })
    await expect(page.getByText('Avisos ligados.')).toBeVisible()
    await button(page, 'Fechar').click()
    await deleteAccount(page)
  })
})
