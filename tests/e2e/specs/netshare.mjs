// Files on a network share (file://server/share/...): Chrome opens the folder
// and Markdown files there but lets no extension read the other files, so the
// table page, the pane and the folder search say why instead of a bare
// "cannot read". Uses Windows' own administrative share of the fixtures'
// drive, reached at 127.0.0.1; skipped where there is none (Linux, macOS).
import puppeteer from '../browser.mjs'
import { pathToFileURL } from 'node:url'
import fs from 'fs'
import path from 'path'
const [exe, ext, dir, outDir] = process.argv.slice(2)
const sleep = ms => new Promise(r => setTimeout(r, ms))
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

const drive = /^([A-Za-z]):[\\/]/.exec(path.resolve(dir))
const bs = String.fromCharCode(92) // a backslash
const sharePath = drive
  ? bs + bs + '127.0.0.1' + bs + drive[1] + '$' + path.resolve(dir).slice(2)
  : ''
if (process.platform !== 'win32' || !drive || !fs.existsSync(sharePath)) {
  console.log('SKIP no Windows admin share of the fixtures drive here')
  console.log('ALL PASS')
  process.exit(0)
}
// file://127.0.0.1/D$/.../officetest/
const shared =
  'file://127.0.0.1/' +
  drive[1] +
  '$' +
  pathToFileURL(dir).pathname.slice(3).replace(/\/?$/, '/')
const local = pathToFileURL(dir).href.replace(/\/?$/, '/')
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
  await opt.evaluate(() =>
    chrome.storage.local.set({ pageTheme: 'light', tourDone: true }),
  )
  const page = await browser.newPage()
  page.on('pageerror', e => errors.push(e.message))
  const tableText = async file => {
    await page.goto(
      `chrome-extension://${id}/table.html?src=${encodeURIComponent(file)}`,
    )
    let text = ''
    await waitFor(async () => {
      text = await page.evaluate(
        () => document.getElementById('content').textContent,
      )
      return text && text !== tw.preview_loading
    }, 'table page ' + file)
    return text
  }

  // 1. the table page: a local file shows, the same file on the share explains
  const localText = await tableText(local + 'deck.pptx')
  ok(localText.includes('Sync service 2.7'), 'local deck.pptx shows')
  const shareText = await tableText(shared + 'deck.pptx')
  ok(
    shareText === tw.network_share_blocked,
    'deck.pptx on the share explains: ' + shareText,
  )
  await page.screenshot({ path: `${outDir}/table-share.png` })

  // 2. the pane: a Markdown file on the share opens, its link explains
  await page.goto(shared + 'index.md')
  await page.waitForSelector(
    '.md-reader__markdown-content a[href$="deck.pptx"]',
  )
  await sleep(400)
  await page.click('.md-reader__markdown-content a[href$="deck.pptx"]')
  let pane = ''
  await waitFor(async () => {
    pane = await page.evaluate(
      () => document.querySelector('.md-reader__preview')?.textContent || '',
    )
    return pane.includes(tw.network_share_blocked)
  }, 'pane message').catch(() => {})
  ok(
    pane.includes(tw.network_share_blocked),
    'the pane explains: ' + pane.slice(0, 120),
  )
  await page.screenshot({ path: `${outDir}/pane-share.png` })

  // 3. the folder search: local finds index.md, the share explains
  const search = async folder => {
    await page.goto(folder)
    await page.waitForSelector('.mdr-bar input[type=search]')
    await page.evaluate(() => {
      // the last checkbox in the bar is "search inside files"
      const boxes = document.querySelectorAll('.mdr-bar input[type=checkbox]')
      boxes[boxes.length - 1].click()
      const f = document.querySelector('.mdr-bar input[type=search]')
      f.value = 'Office'
      f.dispatchEvent(new Event('input', { bubbles: true }))
    })
    let head = ''
    await waitFor(async () => {
      head = await page.evaluate(
        () => document.querySelector('.mdr-results h2')?.textContent || '',
      )
      return head && head !== tw.dir_searching
    }, 'search ' + folder)
    return head
  }
  const localHead = await search(local)
  ok(localHead.startsWith(tw.dir_search_found), 'local search: ' + localHead)
  const shareHead = await search(shared)
  ok(
    shareHead === tw.network_share_search,
    'search on the share explains: ' + shareHead,
  )
  await page.screenshot({ path: `${outDir}/search-share.png` })

  ok(!errors.length, 'no page errors: ' + errors.join(' | '))
} catch (e) {
  ok(false, String(e?.stack || e))
} finally {
  await browser.close()
}
console.log(`passed ${pass}, failed ${fail}`)
process.exit(fail ? 1 : 0)
