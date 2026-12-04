// The editor's strikethrough, highlight and text color buttons: pick words,
// press a button, and the Markdown gets the marks and the page shows them.
import puppeteer from '../browser.mjs'
import { pathToFileURL } from 'node:url'
import fs from 'fs'
import path from 'path'
const [exe, ext, dir, outDir] = process.argv.slice(2)
const sleep = ms => new Promise(r => setTimeout(r, ms))
const base = pathToFileURL(dir).href
fs.mkdirSync(outDir, { recursive: true })
let pass = 0,
  fail = 0
const ok = (c, m) => {
  c ? pass++ : fail++
  console.log(c ? 'PASS' : 'FAIL', m)
}
const waitFor = async (fn, label, n = 50) => {
  for (let i = 0; i < n; i++) {
    if (await fn().catch(() => false)) return true
    await sleep(200)
  }
  throw new Error('timeout: ' + label)
}
const tw = JSON.parse(
  fs.readFileSync(
    new URL('../../../src/config/i18n/locale.json', import.meta.url),
    'utf8',
  ),
)['zh-TW']

const browser = await puppeteer.launch({
  executablePath: exe,
  headless: false,
  pipe: true,
  userDataDir: fs.mkdtempSync(path.join(outDir, 'prof-')),
  ignoreDefaultArgs: ['--disable-extensions'],
  defaultViewport: { width: 1300, height: 800 },
  args: [
    `--disable-extensions-except=${ext}`,
    `--load-extension=${ext}`,
    '--no-first-run',
    '--lang=zh-TW',
  ],
  env: { ...process.env, LANGUAGE: 'zh_TW' },
})
const errors = []
try {
  const sw = await browser.waitForTarget(t => t.type() === 'service_worker', {
    timeout: 10000,
  })
  const id = new URL(sw.url()).host
  const opt = await browser.newPage()
  await opt.goto(`chrome-extension://${id}/options.html`)
  const theme = t =>
    opt.evaluate(
      t => chrome.storage.local.set({ pageTheme: t, tourDone: true }),
      t,
    )
  await theme('light')
  const page = await browser.newPage()
  page.on('pageerror', e => errors.push(e.message))

  const TA = '.md-reader__editor-textarea'
  const value = () => page.$eval(TA, t => t.value)
  const openEditor = async () => {
    await page.goto(base + '/note.md')
    await page.waitForSelector('.md-reader__btn--edit-toggle')
    await page.evaluate(() =>
      document.querySelector('.md-reader__btn--edit-toggle').click(),
    )
    await page.waitForSelector(TA, { visible: true })
  }
  /** select a piece of the Markdown, as a person would with the mouse */
  const select = text =>
    page.$eval(
      TA,
      (t, text) => {
        const s = t.value.indexOf(text)
        t.focus()
        t.setSelectionRange(s, s + text.length)
        return s
      },
      text,
    )
  const selected = () =>
    page.$eval(TA, t => t.value.slice(t.selectionStart, t.selectionEnd))
  /** the rendered page on the right, once it has caught up with the text */
  const shown = (sel, label) =>
    waitFor(
      () => page.evaluate(sel => !!document.querySelector(sel), sel),
      label,
    )
  const palette = () =>
    page.evaluate(() => {
      const p = document.querySelector('.md-reader__editor-colors')
      return !!p && !p.hidden && p.getBoundingClientRect().height > 0
    })

  await openEditor()

  // the buttons are there, with their names in the page's language
  const titles = await page.evaluate(() =>
    ['strike', 'mark', 'color'].map(
      id => document.querySelector(`.tool-${id}`)?.title || '',
    ),
  )
  ok(
    titles[0] === tw.tool_strike &&
      titles[1] === tw.tool_mark &&
      titles[2] === tw.tool_color,
    'the three buttons, named: ' + titles.join(' / '),
  )

  // 1. strikethrough
  await select('beta')
  await page.click('.tool-strike')
  ok((await value()).includes('~~beta~~'), 'strikethrough: ~~beta~~')
  ok((await selected()) === 'beta', 'the word stays selected')
  await shown('.md-reader__markdown-content s', 'struck words shown')
  ok(
    (await page.$eval('.md-reader__markdown-content s', e => e.textContent)) ===
      'beta',
    'the page shows beta struck through',
  )

  // 2. highlight
  await select('gamma')
  await page.click('.tool-mark')
  ok((await value()).includes('==gamma=='), 'highlight: ==gamma==')
  await shown('.md-reader__markdown-content mark', 'mark shown')

  // 3. color: the palette opens, a color wraps the words
  await select('delta')
  await page.click('.tool-color')
  ok(await palette(), 'the color button opens the palette')
  const swatches = await page.$$eval(
    '.md-reader__editor-colors button[data-color]',
    bs => bs.map(b => [b.dataset.color, b.title]),
  )
  ok(
    swatches.length === 7 &&
      swatches.every(([, t]) => t) &&
      swatches.some(([c, t]) => c === '' && t === tw.tool_color_none),
    'six colors and "no color", all named: ' +
      swatches.map(s => s[1]).join(','),
  )
  const red = swatches[0][0]
  await page.click(`.md-reader__editor-colors button[data-color="${red}"]`)
  ok(!(await palette()), 'choosing a color closes the palette')
  ok(
    (await value()).includes(`<span style="color:${red}">delta</span>`),
    'delta in a color span: ' + (await value()).split('\n')[2],
  )
  ok((await selected()) === 'delta', 'the word stays selected')
  await shown('.md-reader__markdown-content span[style]', 'color shown')
  ok(
    (await page.$eval(
      '.md-reader__markdown-content span[style]',
      e => e.textContent,
    )) === 'delta',
    'the page shows delta in color',
  )

  // 4. another color on the same words replaces it, it does not nest
  const blue = swatches[3][0]
  await page.click('.tool-color')
  await page.click(`.md-reader__editor-colors button[data-color="${blue}"]`)
  const v4 = await value()
  ok(
    v4.includes(`<span style="color:${blue}">delta</span>`) &&
      !v4.includes(red) &&
      (v4.match(/<span/g) || []).length === 1,
    'a new color replaces the old one: ' + v4.split('\n')[2],
  )

  // 5. "no color" takes it off again
  await page.click('.tool-color')
  await page.click('.md-reader__editor-colors button[data-color=""]')
  ok(
    (await value()).includes('==gamma== delta\n') &&
      !(await value()).includes('<span'),
    'no color: the span is gone',
  )

  // 6. the whole span selected (as written) also loses its color
  await select('The plan')
  await page.click('.tool-color')
  await page.click(`.md-reader__editor-colors button[data-color="${red}"]`)
  await select(`<span style="color:${red}">The plan</span>`)
  await page.click('.tool-color')
  await page.click('.md-reader__editor-colors button[data-color=""]')
  ok(
    (await value()).includes('The plan is ready.') &&
      !(await value()).includes('<span'),
    'a selected span loses its color: ' + (await value()).split('\n')[4],
  )

  // 7. Ctrl+Z undoes a color
  await select('ready')
  await page.click('.tool-color')
  await page.click(`.md-reader__editor-colors button[data-color="${red}"]`)
  await page.focus(TA)
  await page.keyboard.down('Control')
  await page.keyboard.press('z')
  await page.keyboard.up('Control')
  ok(!(await value()).includes('<span'), 'Ctrl+Z takes the color back off')

  // 8. Esc or a click elsewhere closes the palette, the editor stays
  await select('alpha')
  await page.click('.tool-color')
  await page.keyboard.press('Escape')
  ok(!(await palette()), 'Esc closes the palette')
  ok(
    await page.$eval(TA, t => t.offsetParent !== null),
    'the editor is still open',
  )
  await page.click('.tool-color')
  await page.click(TA)
  ok(!(await palette()), 'a click in the text closes the palette')

  await page.click('.tool-color')
  await sleep(300)
  await page.screenshot({ path: `${outDir}/light.png` })

  // 9. the dark theme
  await page.keyboard.press('Escape')
  await theme('dark')
  // leaving with unsaved changes asks first; the test does not keep them
  page.on('dialog', d => d.accept())
  await openEditor()
  await select('delta')
  await page.click('.tool-color')
  await page.click(`.md-reader__editor-colors button[data-color="${red}"]`)
  await select('alpha')
  await page.click('.tool-mark')
  await select('beta')
  await page.click('.tool-strike')
  await shown('.md-reader__markdown-content span[style]', 'dark color')
  await page.click('.tool-color')
  await sleep(400)
  await page.screenshot({ path: `${outDir}/dark.png` })
  // highlighted and colored words stay readable on the dark page
  await shown('.md-reader__markdown-content mark', 'dark mark')
  const contrast = await page.evaluate(() => {
    const rgb = s => (s.match(/[\d.]+/g) || []).slice(0, 3).map(Number)
    const lum = ([r, g, b]) => {
      const f = c => {
        c /= 255
        return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
      }
      return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b)
    }
    const ratio = (a, b) => {
      const [x, y] = [lum(rgb(a)), lum(rgb(b))].sort((p, q) => q - p)
      return (x + 0.05) / (y + 0.05)
    }
    const page = getComputedStyle(document.body).backgroundColor
    const m = getComputedStyle(
      document.querySelector('.md-reader__markdown-content mark'),
    )
    const span = getComputedStyle(
      document.querySelector('.md-reader__markdown-content span[style]'),
    )
    return {
      mark: ratio(m.color, m.backgroundColor),
      color: ratio(span.color, page),
    }
  })
  ok(
    contrast.mark >= 4.5,
    'dark: highlighted words readable, contrast ' + contrast.mark.toFixed(1),
  )
  ok(
    contrast.color >= 3,
    'dark: colored words readable, contrast ' + contrast.color.toFixed(1),
  )

  ok(!errors.length, 'no page errors: ' + errors.join(' | '))
} catch (e) {
  ok(false, String(e?.stack || e))
} finally {
  await browser.close()
}
console.log(`passed ${pass}, failed ${fail}`)
process.exit(fail ? 1 : 0)
