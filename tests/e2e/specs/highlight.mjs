// Select words on the reading page and press "Highlight": the same words
// everywhere in the document get a yellow background. Only on the screen:
// the file is not changed and a reload clears them.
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
const file = path.join(dir, 'doc.md')
const original = fs.readFileSync(file)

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

  const C = '.md-reader__markdown-content'
  const BAR = '.md-reader__hl-bar'
  /** select `text` (its n-th place in the document, even across bold or
   *  marks) and let go of the mouse */
  const select = (f, text, n = 0) =>
    f.evaluate(
      (C, text, n) => {
        const root = document.querySelector(C)
        const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
        const nodes = []
        let all = ''
        for (let t = walk.nextNode(); t; t = walk.nextNode()) {
          nodes.push([t, all.length])
          all += t.data
        }
        let at = -1
        for (let k = 0; k <= n; k++) at = all.indexOf(text, at + 1)
        if (at < 0) return false
        const place = i => {
          const [t, s] = nodes.findLast(([, s]) => s <= i)
          return [t, i - s]
        }
        const r = document.createRange()
        r.setStart(...place(at))
        r.setEnd(...place(at + text.length - 1))
        r.setEnd(r.endContainer, r.endOffset + 1)
        const s = getSelection()
        s.removeAllRanges()
        s.addRange(r)
        const b = r.getBoundingClientRect()
        r.startContainer.parentElement.dispatchEvent(
          new MouseEvent('mouseup', {
            bubbles: true,
            clientX: b.right,
            clientY: b.bottom,
          }),
        )
        return true
      },
      C,
      text,
      n,
    )
  const bar = f =>
    f.evaluate(BAR => {
      const b = document.querySelector(BAR)
      if (!b || b.style.display === 'none') return null
      const r = b.getBoundingClientRect()
      return r.height ? b.textContent : null
    }, BAR)
  const marks = (f, term) =>
    f.evaluate(
      (C, term) =>
        [...document.querySelectorAll(`${C} mark.md-reader__hl`)]
          .filter(m => !term || m.dataset.term === term)
          .map(m => m.textContent),
      C,
      term,
    )
  const text = f => f.$eval(C, e => e.textContent)
  const clickBar = f =>
    f.evaluate(BAR => document.querySelector(BAR).click(), BAR)

  await page.goto(base + '/doc.md')
  await page.waitForSelector(C + ' h1')
  const before = await text(page)

  // 1. select a word: the button shows; nothing changes yet
  await select(page, 'sync')
  ok((await bar(page)) === tw.highlight_add, 'the button: ' + (await bar(page)))
  ok(!(await marks(page)).length, 'nothing marked before the click')

  // 2. press it: every place in the document, any case, any block
  await clickBar(page)
  const all = await marks(page, 'sync')
  ok(
    all.length === 6 && all.join(',') === 'Sync,sync,Sync,sync,SYNC,sync',
    'six places marked (title, text, list, table, code): ' + all.join(','),
  )
  ok((await bar(page)) === null, 'the button goes away')
  ok((await text(page)) === before, 'the words themselves are unchanged')
  const toast = await page.$eval('.md-reader__toast', e => e.textContent)
  ok(toast.includes('6'), 'a note says how many: ' + toast)
  const bg = await page.$eval(
    `${C} mark.md-reader__hl`,
    e => getComputedStyle(e).backgroundColor,
  )
  ok(bg === 'rgb(255, 235, 59)', 'bright yellow: ' + bg)

  // 3. words that run across bold text are found too
  await select(page, 'sync service', 0)
  await clickBar(page)
  const phrase = await page.evaluate(
    C =>
      [
        ...new Set(
          [...document.querySelectorAll(`${C} mark.md-reader__hl`)]
            .filter(m => m.dataset.term === 'sync service')
            .map(m => m.closest('p,li').tagName),
        ),
      ].join(','),
    C,
  )
  ok(phrase === 'P,LI', 'a phrase across **bold** is marked: ' + phrase)

  // 4. selecting a marked word offers to take it off again
  await select(page, 'SYNC')
  ok(
    (await bar(page)) === tw.highlight_remove,
    'a marked word: ' + (await bar(page)),
  )
  await clickBar(page)
  ok(!(await marks(page, 'sync')).length, 'the word is no longer marked')
  ok(
    (await marks(page, 'sync service')).join('') === 'sync servicesync service',
    'the other highlight stays',
  )
  ok((await text(page)) === before, 'the text is whole again')

  // 5. a click on a mark (no selection) also offers to take it off
  await page.evaluate(C => {
    getSelection().removeAllRanges()
    const m = document.querySelector(`${C} mark.md-reader__hl`)
    m.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }))
  }, C)
  ok(
    (await bar(page)) === tw.highlight_remove,
    'click on a mark: ' + (await bar(page)),
  )

  // 6. Esc closes the button and nothing else
  await page.keyboard.press('Escape')
  ok((await bar(page)) === null, 'Esc closes the button')
  ok(
    (await marks(page, 'sync service')).join('') === 'sync servicesync service',
    'Esc keeps the highlights',
  )

  // 7. a click elsewhere closes it too
  await select(page, 'minute')
  await page.mouse.click(1200, 700)
  await sleep(200)
  ok((await bar(page)) === null, 'a click elsewhere closes the button')

  // 8. while editing, the preview keeps the highlights as it is redrawn
  await select(page, 'minute')
  await clickBar(page)
  await page.evaluate(() =>
    document.querySelector('.md-reader__btn--edit-toggle').click(),
  )
  const TA = '.md-reader__editor-textarea'
  await page.waitForSelector(TA, { visible: true })
  await page.$eval(TA, t => {
    t.focus()
    t.setSelectionRange(t.value.length, t.value.length)
  })
  await page.keyboard.type('\nOne more minute.\n')
  await waitFor(
    async () => (await marks(page, 'minute')).length === 2,
    'redrawn preview',
  )
  ok(true, 'the new line is marked too, after the preview redraws')
  await page.evaluate(() =>
    document.querySelector('.md-reader__btn--edit-toggle').click(),
  )

  // 9. the file is not touched, and a reload clears the highlights
  ok(fs.readFileSync(file).equals(original), 'the file is unchanged')
  page.on('dialog', d => d.accept())
  await page.reload()
  await page.waitForSelector(C + ' h1')
  ok(!(await marks(page)).length, 'after a reload, nothing is marked')

  // 10. the dark theme
  await theme('dark')
  await page.reload()
  await page.waitForSelector(C + ' h1')
  await select(page, 'sync')
  await clickBar(page)
  await select(page, 'service')
  await sleep(300)
  await page.screenshot({ path: `${outDir}/dark.png` })
  const contrast = await page.$eval(`${C} mark.md-reader__hl`, m => {
    const rgb = s => (s.match(/[\d.]+/g) || []).slice(0, 3).map(Number)
    const lum = ([r, g, b]) => {
      const f = c => {
        c /= 255
        return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
      }
      return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b)
    }
    const s = getComputedStyle(m)
    const [x, y] = [lum(rgb(s.color)), lum(rgb(s.backgroundColor))].sort(
      (p, q) => q - p,
    )
    return (x + 0.05) / (y + 0.05)
  })
  ok(contrast >= 4.5, 'dark: marked words readable, ' + contrast.toFixed(1))
  await theme('light')

  // 11. in the folder page: Esc closes the button, the file stays open
  await page.goto(base + '/')
  await page.waitForSelector('.mdr-list a')
  await page.evaluate(() =>
    [...document.querySelectorAll('.mdr-list a')]
      .find(a => a.querySelector('.mdr-name').textContent === 'doc.md')
      .click(),
  )
  const fr = () => page.frames().find(f => f.name() === 'anyread-folder')
  await waitFor(async () => !!(await fr()?.$(C + ' h1')), 'doc.md in folder')
  await sleep(300)
  await select(fr(), 'sync')
  ok((await bar(fr())) === tw.highlight_add, 'folder page: the button shows')
  await clickBar(fr())
  ok((await marks(fr(), 'sync')).length === 6, 'folder page: marked')
  await page.screenshot({ path: `${outDir}/folder.png` })
  // Esc with the file focused (a click in it), then with the tree focused
  const escCloses = async (label, focusFile) => {
    if (focusFile) {
      const h = await fr().$(C + ' h1')
      const r = await h.boundingBox()
      await page.mouse.click(r.x + 5, r.y + r.height / 2)
    } else {
      await page.focus('.mdr-list a')
    }
    await select(fr(), 'minute')
    ok((await bar(fr())) === tw.highlight_add, label + ': the button shows')
    await page.keyboard.press('Escape')
    await sleep(500)
    const frame = await page.evaluate(
      () => !document.querySelector('.mdr-frame').hidden,
    )
    ok(
      frame && (await bar(fr())) === null,
      label + ': Esc closes the button, the file stays open',
    )
  }
  await escCloses('folder page, file focused', true)
  await escCloses('folder page, tree focused', false)

  ok(!errors.length, 'no page errors: ' + errors.join(' | '))
} catch (e) {
  ok(false, String(e?.stack || e))
} finally {
  await browser.close()
}
console.log(`passed ${pass}, failed ${fail}`)
process.exit(fail ? 1 : 0)
