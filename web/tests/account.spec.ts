import { readFile } from 'node:fs/promises'
import { answer, button, deleteAccount, logIn, newEmail, openTab, PASSWORD, saveAccount, withParts } from './helpers'
import { expect, test } from './test'

test.describe('with an account', () => {
  test.skip(({ browserName }) => browserName === 'webkit', 'Safari only keeps a secure cookie over HTTPS')

  test('from saving the plan to deleting everything', async ({ page }) => {
    await answer(page)
    const email = await saveAccount(page)
    await openTab(page, 'Ajustes')
    await expect(page.getByText(email)).toBeVisible()

    const download = page.waitForEvent('download')
    await page.getByRole('link', { name: 'Baixar meus dados' }).click()
    const saved = JSON.parse(await readFile(await (await download).path(), 'utf8'))
    expect(saved.account).toMatchObject({ email })

    await page.goto('/entrar') // already in: no need to type the password again
    await page.waitForURL('**/app')
    await openTab(page, 'Ajustes')
    await button(page, 'Sair').click()
    await page.waitForURL('/')
    expect(await page.evaluate(() => Object.keys(localStorage))).toEqual([]) // nothing stays in the phone
    await page.goto('/app')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('O que você quer do treino?')

    await page.goto('/entrar')
    await logIn(page, email, 'senha-errada')
    await expect(page.getByRole('alert')).toHaveText('E-mail ou senha não conferem.')
    await logIn(page, ` ${email.toUpperCase()} `)
    await page.waitForURL('**/app')

    await openTab(page, 'Ajustes')
    await page.getByText('Apagar minha conta').click()
    await page.getByLabel('Sua senha').fill('senha-errada')
    await button(page, 'Apagar tudo').click()
    await expect(page.getByText('E-mail ou senha não conferem.')).toBeVisible()
    await page.reload()
    await deleteAccount(page)

    await page.goto('/entrar')
    await logIn(page, email)
    await expect(page.getByRole('alert')).toHaveText('E-mail ou senha não conferem.')
  })

  test('another password', async ({ page }) => {
    await answer(page)
    const email = await saveAccount(page)
    await openTab(page, 'Ajustes')
    await page.getByText('Trocar a senha').click()
    const save = page.getByRole('button', { name: 'Trocar a senha' })
    await save.click()
    await expect(page.getByText('Escreve a senha que você usa hoje.')).toBeVisible()
    await page.getByLabel('Senha atual').fill('senha-errada')
    await page.getByLabel('Senha nova').fill('outra-senha-456')
    await save.click()
    await expect(page.getByText('Essa não é a sua senha atual.')).toBeVisible()
    await page.getByLabel('Senha atual').fill(PASSWORD)
    await save.click()
    await expect(page.getByText('Senha trocada.')).toBeVisible()
    await button(page, 'Sair').click()
    await page.waitForURL('/')
    await page.goto('/entrar')
    await logIn(page, email, 'outra-senha-456')
    await page.waitForURL('**/app')
    await page.goto('/app#ajustes')
    await page.getByText('Apagar minha conta').click()
    await page.getByLabel('Sua senha').fill('outra-senha-456')
    await button(page, 'Apagar tudo').click()
    await page.waitForURL('/')
  })

  test('two clicks create one account, and a taken e-mail is refused', async ({ page, browser, baseURL }) => {
    let sent = 0
    page.on('request', (request) => void (request.url().endsWith('/api/users') && sent++))
    await answer(page)
    const email = newEmail()
    await page.goto('/cadastro')
    await page.getByLabel('E-mail').fill(email)
    await page.getByLabel('Senha', { exact: true }).fill(PASSWORD)
    await button(page, 'Salvar').dblclick()
    await page.waitForURL('**/app')
    expect(sent).toBe(1)

    const other = await (await browser.newContext({ baseURL })).newPage()
    await other.goto('/cadastro')
    await other.getByLabel('E-mail').fill(email)
    await other.getByLabel('Senha', { exact: true }).fill(PASSWORD)
    await button(other, 'Salvar').click()
    await expect(other.getByRole('alert')).toHaveText(/Já existe uma conta com esse e-mail/)
    await other.context().close()
    await page.getByRole('navigation', { name: 'App' }).waitFor()
    await deleteAccount(page)
  })
})

test('the form says what is missing and takes the person there', async ({ page }) => {
  let sent = 0
  page.on('request', (request) => void (request.url().includes('/api/users') && sent++))
  await page.goto('/cadastro')
  await button(page, 'Salvar').click()
  await expect(page.locator('.error')).toHaveText(['Escreve seu e-mail.', 'A senha precisa de pelo menos 8 caracteres.'])
  await expect(page.getByLabel('E-mail')).toBeFocused()
  await page.getByLabel('E-mail').fill('sem-arroba')
  await page.keyboard.press('Enter')
  await expect(page.locator('.error').first()).toHaveText('Confere o e-mail: falta algo, tipo o @ ou o .com.')
  expect(sent).toBe(0)
})

test('an easy password is refused with a reason', async ({ page }) => {
  await page.goto('/cadastro')
  await page.getByLabel('E-mail').fill(newEmail())
  await page.getByLabel('Senha', { exact: true }).fill('senha123')
  await button(page, 'Salvar').click()
  await expect(page.getByRole('alert')).toHaveText('Essa senha é fácil de adivinhar. Escolhe outra.')
})

test('the password can be shown', async ({ page }) => {
  await page.goto('/entrar')
  const password = page.getByLabel('Senha', { exact: true })
  await password.fill(PASSWORD)
  await button(page, 'Mostrar a senha').click()
  await expect(password).toHaveAttribute('type', 'text')
  await button(page, 'Esconder a senha').click()
  await expect(password).toHaveAttribute('type', 'password')
})

test('a forgotten password: the e-mail, the link and a link that is over', async ({ page }) => {
  await page.route('**/api/password-resets', (route) =>
    route.request().method() === 'POST'
      ? route.fulfill({ status: 202, json: { ok: true } })
      : route.fulfill({ status: 410, json: { detail: 'Esse link já foi usado ou venceu. Pede outro.' } }),
  )
  await withParts(page, { mail: true })
  await page.goto('/entrar')
  await page.getByRole('link', { name: 'Esqueci a senha' }).click()
  await page.getByLabel('E-mail').fill('teste@consta.app')
  await button(page, 'Mandar o link').click()
  await expect(page.getByText('Se existe uma conta com esse e-mail')).toBeVisible()

  await page.goto('/')
  await page.goto('/senha#um-codigo')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Escolhe uma senha nova')
  expect(page.url()).not.toContain('um-codigo')
  await page.getByLabel('Senha nova').fill(PASSWORD)
  await button(page, 'Trocar a senha').click()
  await expect(page.getByRole('alert')).toHaveText('Esse link já foi usado ou venceu. Pede outro.')
  await expect(button(page, 'Mandar o link')).toBeVisible()
})

for (const path of ['/entrar', '/cadastro']) {
  test(`Google that did not work out goes back to ${path} with a message`, async ({ page }) => {
    await withParts(page, { google: true })
    await page.goto(path)
    await page.getByRole('link', { name: 'Continuar com o Google' }).click() // the tests have no key for it
    await expect(page.getByRole('alert')).toHaveText(/Não deu pra entrar com o Google agora/)
    expect(new URL(page.url()).pathname).toBe(path)
  })
}

for (const [name, answer] of [
  ['no connection', undefined],
  ['a broken server', { status: 500, body: '<html>Error</html>' }],
] as const) {
  test(`${name} shows a message and lets the person try again`, async ({ page }) => {
    await page.route('**/api/sessions', (route) => (answer ? route.fulfill(answer) : route.abort()))
    await page.goto('/entrar')
    await logIn(page, 'teste@consta.app')
    await expect(page.getByRole('alert')).toHaveText(answer ? /tá com um problema/ : /Não deu pra falar com a Consta/)
    await expect(page.getByRole('button', { name: 'Entrar', exact: true })).toBeEnabled()
  })
}

test('what is not on in the server does not show up', async ({ page }) => {
  await page.goto('/entrar')
  await expect(page.getByText('Ainda não tem ficha?')).toBeVisible()
  await expect(page.getByRole('link', { name: 'Continuar com o Google' })).toHaveCount(0)
  await expect(page.getByRole('link', { name: 'Esqueci a senha' })).toHaveCount(0)
})

test('a server that is waking up: the person knows why, and does not have to try again', async ({ page }) => {
  let tries = 0
  await page.route('**/api/sessions', (route) =>
    ++tries < 3 ? route.fulfill({ status: 503, body: '<html>waking up</html>' }) : route.fulfill({ status: 401, json: { detail: 'Acordou.' } }),
  )
  await page.goto('/entrar')
  await logIn(page, 'teste@consta.app')
  await expect(page.getByText('Se o servidor tava dormindo, ele acorda em até um minuto.')).toBeVisible()
  await expect(page.getByRole('alert')).toHaveText('Acordou.', { timeout: 15_000 })
  await expect(page.getByText('Se o servidor tava dormindo')).toHaveCount(0)
})

test('what was filled before the page woke up is not lost', async ({ page }) => {
  let wake = () => {}
  const awake = new Promise<void>((resolve) => (wake = resolve))
  await page.route('**/*.js', async (route) => {
    await awake
    await route.continue()
  })
  await page.route('**/api/sessions', (route) => route.fulfill({ status: 401, json: { detail: route.request().postData() } }))
  await page.goto('/entrar', { waitUntil: 'commit' })
  await page.getByLabel('E-mail').fill('cedo@consta.app') // as a password manager does
  await page.getByLabel('Senha', { exact: true }).fill(PASSWORD)
  wake()
  await expect(page.locator('aside')).toHaveAttribute('data-plates', '2')
  await page.getByRole('button', { name: 'Entrar', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('cedo@consta.app')
})
