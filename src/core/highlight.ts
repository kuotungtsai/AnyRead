/**
 * Highlight while reading: select some words and press "Highlight", and the
 * same words everywhere in the document get a yellow background. Only on the
 * screen: the file is not changed, and a reload clears them. While the page
 * is redrawn (editing, settings) the highlights are put back.
 */
import Ele from './ele'

export interface HighlightLabels {
  add: string
  remove: string
  /** "{n} places highlighted" */
  done: string
}

const MARK = 'md-reader__hl'
const BAR = 'md-reader__hl-bar'
/** longer selections are not words to look for */
const MAX_LENGTH = 200
/** text that is not part of the reading: formulas' hidden copy, drawings */
const SKIP = 'script,style,svg,textarea,button,.katex-mathml'

/** words to look for: any case, any run of spaces or line breaks between */
function pattern(term: string) {
  const words = term
    .trim()
    .split(/\s+/)
    .map(w => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
  return new RegExp(words.join('\\s+'), 'gi')
}

/** mark every place `term` appears in `root`; returns how many */
export function highlightAll(root: HTMLElement, term: string): number {
  const nodes: Text[] = []
  const starts: number[] = []
  let all = ''
  const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode: n =>
      n.parentElement?.closest(SKIP)
        ? NodeFilter.FILTER_REJECT
        : NodeFilter.FILTER_ACCEPT,
  })
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    nodes.push(n as Text)
    starts.push(all.length)
    all += (n as Text).data
  }
  // the pieces of each place, by text node: [node index, from, to]
  const pieces: Array<[number, number, number]> = []
  let count = 0
  for (const m of all.matchAll(pattern(term))) {
    if (!m[0]) continue
    count++
    const from = m.index
    const to = from + m[0].length
    for (let i = 0; i < nodes.length; i++) {
      const s = starts[i]
      const e = s + nodes[i].data.length
      if (e <= from) continue
      if (s >= to) break
      pieces.push([i, Math.max(from, s) - s, Math.min(to, e) - s])
    }
  }
  // from the end, so earlier offsets in the same node stay right
  for (let k = pieces.length - 1; k >= 0; k--) {
    const [i, from, to] = pieces[k]
    if (to <= from) continue
    const mid = nodes[i].splitText(from)
    mid.splitText(to - from)
    const mark = document.createElement('mark')
    mark.className = MARK
    mark.dataset.term = term
    mid.replaceWith(mark)
    mark.append(mid)
  }
  return count
}

/** take the marks of `term` off again */
export function unhighlight(root: HTMLElement, term: string) {
  const parents = new Set<Node>()
  root.querySelectorAll<HTMLElement>(`mark.${MARK}`).forEach(m => {
    if (m.dataset.term !== term) return
    if (m.parentNode) parents.add(m.parentNode)
    m.replaceWith(...Array.from(m.childNodes))
  })
  parents.forEach(p => p.normalize())
}

export function createHighlighter(
  root: HTMLElement,
  labels: HighlightLabels,
  toast: (text: string) => void,
) {
  /** the words highlighted now, kept to put back after a redraw */
  const terms: string[] = []
  const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase()
  let pending: { term: string; marked: boolean } | null = null

  const bar = new Ele<HTMLButtonElement>('button', { className: BAR })
  bar.hide()
  document.body.append(bar.ele)
  const isOpen = () => bar.ele.style.display !== 'none'
  const close = () => {
    bar.hide()
    pending = null
  }

  function open(term: string, marked: boolean, x: number, y: number) {
    pending = { term, marked }
    bar.textContent = marked ? labels.remove : labels.add
    bar.show()
    // above the end of the selection, inside the window
    const w = bar.ele.offsetWidth
    const h = bar.ele.offsetHeight
    bar.ele.style.left = `${Math.max(
      4,
      Math.min(x - w / 2, innerWidth - w - 4),
    )}px`
    bar.ele.style.top = `${y - h - 8 < 4 ? y + 8 : y - h - 8}px`
  }

  // keep the selection when the button is pressed
  bar.on('mousedown', (e: Event) => e.preventDefault())
  bar.on('click', () => {
    if (!pending) return
    const { term, marked } = pending
    close()
    if (marked) {
      const known = terms.find(t => same(t, term)) ?? term
      terms.splice(terms.indexOf(known), 1)
      unhighlight(root, known)
    } else {
      const n = highlightAll(root, term)
      if (n) terms.push(term)
      toast(labels.done.replace('{n}', String(n)))
    }
    getSelection()?.removeAllRanges()
  })

  root.addEventListener('mouseup', (e: MouseEvent) => {
    // after the browser has finished the selection
    setTimeout(() => {
      const sel = getSelection()
      const text = sel?.toString().replace(/\s+/g, ' ').trim() || ''
      if (sel && text && sel.rangeCount && text.length <= MAX_LENGTH) {
        const range = sel.getRangeAt(0)
        if (!root.contains(range.commonAncestorContainer)) return
        const box = range.getBoundingClientRect()
        const known = terms.find(t => same(t, text))
        open(known ?? text, !!known, box.left + box.width / 2, box.top)
        return
      }
      // a click on a highlighted word
      const mark = (e.target as HTMLElement).closest?.(`mark.${MARK}`)
      if (mark && !text) {
        const box = mark.getBoundingClientRect()
        open(
          (mark as HTMLElement).dataset.term ?? '',
          true,
          box.left + box.width / 2,
          box.top,
        )
      }
    }, 0)
  })
  document.addEventListener('mousedown', (e: MouseEvent) => {
    if (isOpen() && e.target !== bar.ele) close()
  })
  window.addEventListener('scroll', () => isOpen() && close(), true)
  // before the page's other Esc handlers (closing the file in the folder page)
  window.addEventListener(
    'keydown',
    (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || !isOpen()) return
      e.preventDefault()
      e.stopPropagation()
      close()
    },
    true,
  )

  return {
    get isOpen() {
      return isOpen()
    },
    close,
    /** after the document was drawn again */
    reapply() {
      close()
      terms.forEach(t => highlightAll(root, t))
    },
  }
}
