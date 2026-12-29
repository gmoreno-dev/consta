import { readFile } from 'node:fs/promises'
import type { Page } from '@playwright/test'
import { expect, test } from './test'

const PASSWORD = 'uma-senha-boa'
const newEmail = () => `teste-${crypto.randomUUID()}@consta.app`

async function fill(page: Page, email: string, name = 'Teste') {
  await page.goto('/cadastro')
  await page.getByLabel('Como te chamam').fill(name)
  await page.getByLabel('E-mail').fill(email)
  await page.getByLabel('Senha', { exact: true }).fill(PASSWORD)
  await page.getByLabel(/Tenho 18 anos/).check()
  await page.getByLabel(/Autorizo usar/).check()
}

const create = (page: Page) => page.getByRole('button', { name: 'Criar conta' }).click()

async function deleteAccount(page: Page) {
  await page.getByText('Apagar minha conta').click()
  await page.getByLabel('Sua senha').fill(PASSWORD)
  await page.getByRole('button', { name: 'Apagar tudo' }).click()
  await page.waitForURL('/')
}

async function logIn(page: Page, email: string, password: string) {
  await page.getByLabel('E-mail').fill(email)
  await page.getByLabel('Senha', { exact: true }).fill(password)
  await page.getByRole('button', { name: 'Entrar' }).click()
}

test.describe('with an account', () => {
  test.skip(({ browserName }) => browserName === 'webkit', 'Safari only keeps a secure cookie over HTTPS')

  test('from sign-up to deleting everything', async ({ page }) => {
    const email = newEmail()
    await fill(page, email)
    await expect(page.locator('aside')).toHaveAttribute('data-plates', '4')
    await create(page)

    await page.waitForURL('/conta')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Oi, Teste.')
    await page.reload() // the login survives
    await expect(page.getByText(email)).toBeVisible()

    const download = page.waitForEvent('download')
    await page.getByRole('link', { name: /Baixar tudo/ }).click()
    const saved = JSON.parse(await readFile(await (await download).path(), 'utf8'))
    expect(saved.account).toMatchObject({ name: 'Teste', email })

    await page.goto('/entrar') // already in: no need to type the password again
    await page.waitForURL('/conta')

    await page.getByRole('button', { name: 'Sair' }).click()
    await page.waitForURL('/')
    await page.goto('/conta')
    await page.waitForURL('/entrar')

    await logIn(page, email, 'senha-errada')
    await expect(page.getByRole('alert')).toHaveText('E-mail ou senha não conferem.')
    await logIn(page, ` ${email.toUpperCase()} `, PASSWORD)
    await page.waitForURL('/conta')

    await page.getByText('Apagar minha conta').click()
    await page.getByLabel('Sua senha').fill('senha-errada')
    await page.getByRole('button', { name: 'Apagar tudo' }).click()
    await expect(page.getByText('E-mail ou senha não conferem.')).toBeVisible()
    await page.getByText('Apagar minha conta').click() // closes it, to start over
    await deleteAccount(page)

    await page.goto('/entrar')
    await logIn(page, email, PASSWORD)
    await expect(page.getByRole('alert')).toHaveText('E-mail ou senha não conferem.')
  })

  test('two clicks create one account', async ({ page }) => {
    let sent = 0
    page.on('request', (request) => void (request.url().endsWith('/api/users') && sent++))
    await fill(page, newEmail())
    await page.getByRole('button', { name: 'Criar conta' }).dblclick()
    await page.waitForURL('/conta')
    expect(sent).toBe(1)
    await deleteAccount(page)
  })

  test('a taken e-mail and a name with code in it', async ({ page, context }) => {
    const email = newEmail()
    await fill(page, email, '<img src=x onerror=alert(1)>')
    await create(page)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Oi, <img src=x onerror=alert(1)>.')

    const other = await context.newPage()
    await fill(other, email)
    await create(other)
    await expect(other.getByRole('alert')).toHaveText('Já existe uma conta com esse e-mail.')
    await deleteAccount(page)
  })
})

test('the form says what is missing and takes the person there', async ({ page }) => {
  let sent = 0
  page.on('request', (request) => void (request.url().includes('/api/') && sent++))
  await page.goto('/cadastro')
  await create(page)
  await expect(page.locator('.error')).toHaveText([
    'Escreve seu nome ou apelido.',
    'Escreve seu e-mail.',
    'A senha precisa de pelo menos 8 caracteres.',
    'Precisa marcar pra criar a conta.',
    'Sem essa autorização não dá pra montar a ficha.',
  ])
  await expect(page.getByLabel('Como te chamam')).toBeFocused()
  await page.getByLabel('Como te chamam').fill('Teste')
  await page.getByLabel('E-mail').fill('sem-arroba')
  await page.keyboard.press('Enter')
  await expect(page.getByLabel('E-mail')).toBeFocused()
  await expect(page.locator('.error').first()).toHaveText('Confere o e-mail: falta algo, tipo o @ ou o .com.')
  expect(sent).toBe(0)
})

test('an easy password is refused with a reason', async ({ page }) => {
  await fill(page, newEmail())
  await page.getByLabel('Senha', { exact: true }).fill('senha123')
  await create(page)
  await expect(page.getByRole('alert')).toHaveText('Essa senha é fácil de adivinhar. Escolhe outra.')
})

test('the password can be shown', async ({ page }) => {
  await page.goto('/entrar')
  const password = page.getByLabel('Senha', { exact: true })
  await password.fill(PASSWORD)
  await page.getByRole('button', { name: 'Mostrar a senha' }).click()
  await expect(password).toHaveAttribute('type', 'text')
  await page.getByRole('button', { name: 'Esconder a senha' }).click()
  await expect(password).toHaveAttribute('type', 'password')
})

for (const [name, answer] of [
  ['no connection', undefined],
  ['a broken server', { status: 502, body: '<html>Bad gateway</html>' }],
] as const) {
  test(`${name} shows a message and lets the person try again`, async ({ page }) => {
    await page.route('**/api/sessions', (route) => (answer ? route.fulfill(answer) : route.abort()))
    await page.goto('/entrar')
    await logIn(page, 'teste@consta.app', PASSWORD)
    await expect(page.getByRole('alert')).toHaveText(answer ? /tá com um problema/ : /Não deu pra falar com a Consta/)
    await expect(page.getByRole('button', { name: 'Entrar' })).toBeEnabled()
  })
}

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
  await page.getByRole('button', { name: 'Entrar' }).click()
  await expect(page.getByRole('alert')).toContainText('cedo@consta.app')
})
