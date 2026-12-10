import throttle from 'lodash.throttle'
import Event from '@/core/event'
import storage from '@/core/storage'
import Ele, { svg } from '@/core/ele'
import { initPlugins } from '@/plugins'
import lifecycle from '@/core/lifecycle'
import className from '@/config/class-name'
import type { Theme } from '@/config/page-themes'
import { getDefaultData, getDefaultMdConfig, type Data } from '@/core/data'
import { mdRender, type MdOptions } from '@/core/markdown'
import { createFileTree, inFolderFrame, isFileProtocol } from '@/core/files'
import {
  MAX_CODE_CHARS,
  codeTypeOf,
  fileName,
  isDiagramName,
  isPlainTextName,
  prepareCode,
  textMatcher,
  toCodeFence,
  viewableMatcher,
} from '@/core/file-types'
import { codeViewFor, renderCodeView } from '@/core/code-view'
import { createEditor } from '@/core/editor'
import { startTour, type TourStep } from '@/core/tour'
import { safeCall, setRuntimeLanguage, onStale } from '@/core/runtime'
import i18n from '@/config/i18n'
import {
  getHeads,
  getRawContainer,
  setTheme,
  CONTENT_TYPES,
  darkMediaQuery,
  getMediaQueryTheme,
  toTheme,
} from '@/shared'
import codeIcon from '@/images/icon_code.svg'
import sideIcon from '@/images/icon_side.svg'
import goTopIcon from '@/images/icon_go_top.svg'
import editIcon from '@/images/icon_edit.svg'
import exportIcon from '@/images/icon_export.svg'
import closeIcon from '@/images/icon_close.svg'
import { createLinkPreview } from '@/core/preview'
import { openTablePage } from '@/core/table-open'
import { officeLabels } from '@/core/office-view'
import { headingIndex, isSameFile, previewTarget, sameSite } from '@/core/links'
import { isPageName } from '@/core/file-types'
import { exportHtml, printPage } from '@/core/export'
import { applyCustomCss, applyReading } from '@/core/reading'
import { rememberPage } from '@/core/recent'
import { createHighlighter } from '@/core/highlight'
import { writeText } from '@/shared'
import '@/style/index.less'

/** Markdown options for .txt files: line breaks kept, text shown as written */
const TXT_CORE = { breaks: true, html: false, typographer: false }

function main(data: Data) {
  const configData = getDefaultData(data)
  const actions = {
    reload() {
      window.location.reload()
    },
    updateMdPlugins() {
      reloading = true
      if (mdRaw) {
        contentRender(editorDraft ?? mdRaw)
        renderSide()
      } else {
        window.location.reload()
      }
      reloading = false
    },
    updatePageTheme(theme: Theme, prevTheme: Theme) {
      setTheme(theme)
      renderContentByTheme(theme, prevTheme)
    },
    toggleRefresh(value) {
      clearTimeout(pollingTimer)
      value && polling()
    },
    toggleCentered(value) {
      mdContent.classList.toggle('centered', value)
    },
    toggleSide() {
      // the folder page's frame keeps its side to itself
      if (!embedded) onToggleSide()
    },
    startTour() {
      mounted && runTour()
    },
  }
  let mounted = false
  chrome.runtime.onMessage.addListener(({ action, data: { key, value } }) => {
    const oldValue = configData[key]
    configData[key] = value
    actions[action]?.(value, oldValue)
  })

  /* a Mermaid file (.mmd): the whole file is one diagram */
  const diagram = isDiagramName(location.href)
  /* a .txt file: read as Markdown, every line break kept, and <...> shown
     as written (a text file is not HTML) */
  const plainText = isPlainTextName(location.href)
  /* shown on the right of AnyRead's folder page */
  const embedded = inFolderFrame()
  /* data, settings and log files, dotfiles, and the user's code types */
  const codeLang = !diagram
    ? codeTypeOf(location.href, configData.codeExts)
    : null
  /* VS Code colours (Shiki) when there is a grammar for it, else highlight.js */
  const viewLang = codeLang ? codeViewFor(location.href) : null

  if (
    !configData.enable ||
    !(codeLang
      ? isTextDocument()
      : CONTENT_TYPES.includes(document.contentType))
  ) {
    showPage() // not ours: show the text as Chrome does
    return
  }

  /* a .mmd file is drawn even when the Mermaid plugin is switched off */
  const withMermaid = () =>
    configData.mdPlugins.includes('Mermaid')
      ? configData.mdPlugins
      : [...configData.mdPlugins, 'Mermaid']

  let pollingTimer: number = null
  onStale(() => clearTimeout(pollingTimer))
  let reloading: boolean = false
  let mdRaw: string = null
  let isSideHover: boolean = false
  let globalEvent: Event = new Event()

  initPlugins({ event: globalEvent })

  /* init md page */
  setTheme(configData.pageTheme)
  document.body.classList.toggle(
    className.SIDE_COLLAPSED,
    // the folder page has its own tree on the left
    embedded || configData.hiddenSide,
  )

  const rawContainer = getRawContainer()
  lifecycle.init(rawContainer)
  showPage() // the raw text is hidden by init, the rendered page follows
  mdRaw = rawContainer?.textContent

  /* render content */
  const mdContent = new Ele<HTMLElement>('article', {
    className: `${className.MD_CONTENT} ${
      configData.centered ? 'centered' : ''
    }`,
  })

  const localize = i18n(configData.language)
  setRuntimeLanguage(configData.language)

  const mdRenderer =
    (target: HTMLElement | Ele) =>
    (code: string = '', options?: MdOptions) => {
      const mdConfig = getDefaultMdConfig(configData.mdConfig)
      // JSON pretty-printed; a very long file only in part, with a note
      const prepared = codeLang ? prepareCode(code ?? '', location.href) : null
      if (prepared) code = prepared.text
      if (viewLang) {
        target.innerHTML = renderCodeView(code ?? '', viewLang)
      } else {
        if (codeLang) code = toCodeFence(code ?? '', codeLang)
        if (diagram) code = toCodeFence(code ?? '', 'mermaid')
        target.innerHTML = mdRender(code, {
          theme: toTheme(configData.pageTheme),
          plugins: diagram ? withMermaid() : configData.mdPlugins,
          config: plainText ? { ...mdConfig.core, ...TXT_CORE } : mdConfig.core,
          pluginOptions: mdConfig.plugins,
          ...options,
        })
      }
      const ele = target instanceof Ele ? target.ele : target
      if (prepared?.cut) ele.prepend(codeNote(prepared.cut, localize))
      document.title =
        (!codeLang &&
          !diagram &&
          ele.querySelector('h1')?.textContent.trim()) ||
        fileName(location.pathname)
      editor?.syncTitle()
      globalEvent.emit(
        'contentRendered',
        target instanceof Ele ? target.ele : target,
      )
    }
  let editor: ReturnType<typeof createEditor> = null
  const contentRender = mdRenderer(mdContent)
  contentRender(mdRaw)

  /* select words and highlight them everywhere, on the screen only */
  const highlighter = createHighlighter(
    mdContent.ele,
    {
      add: localize('highlight_add'),
      remove: localize('highlight_remove'),
      done: localize('highlight_done'),
    },
    text => toast(text),
  )
  globalEvent.on('contentRendered', (target: HTMLElement) => {
    if (target === mdContent.ele) highlighter.reapply()
  })

  /* advanced markdown config changed in the options page */
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local') return
    if (changes.reading) {
      configData.reading = getDefaultData({
        reading: changes.reading.newValue,
      }).reading
      applyReading(mdContent.ele, configData.reading)
    }
    if (changes.customCss) {
      configData.customCss = changes.customCss.newValue || ''
      applyCustomCss(configData.customCss)
    }
    if (changes.linkPreview) {
      configData.linkPreview = changes.linkPreview.newValue !== false
      if (!configData.linkPreview) preview.close()
    }
    if (!changes.mdConfig && !changes.mdPlugins) return
    if (changes.mdConfig) configData.mdConfig = changes.mdConfig.newValue
    if (changes.mdPlugins) configData.mdPlugins = changes.mdPlugins.newValue
    reloading = true
    // keep an unsaved draft in the preview if there is one
    contentRender(editorDraft ?? mdRaw)
    renderSide()
    preview.refresh()
    reloading = false
  })
  /* unsaved editor content, null when nothing pending */
  let editorDraft: string = null

  applyReading(mdContent.ele, configData.reading)
  applyCustomCss(configData.customCss)

  /* .txt and the user's code types also open in the pane */
  const paneText = textMatcher(configData.codeExts)
  /* a link to another Markdown file opens in a pane on the right */
  const preview = createLinkPreview({
    labels: {
      open: localize('preview_open'),
      openHere: localize('preview_open_here'),
      openHereTip: localize('preview_open_here_tip'),
      close: localize('editor_close'),
      back: localize('preview_back'),
      forward: localize('preview_forward'),
      resize: localize('preview_resize'),
      loading: localize('preview_loading'),
      error: localize('preview_error'),
      networkShare: localize('network_share_blocked'),
      tooLarge: localize('preview_too_large'),
      table: {
        size: localize('table_size'),
        truncated: localize('table_truncated'),
        empty: localize('table_empty'),
      },
      office: officeLabels(localize),
    },
    isText: name => paneText(name),
    render(target, source, file) {
      const mdConfig = getDefaultMdConfig(configData.mdConfig)
      // like the file's own page: a diagram, .txt as Markdown with its line
      // breaks, a code file as one highlighted block
      const isDiagram = isDiagramName(file)
      const isTxt = isPlainTextName(file)
      let cut: number | undefined
      if (isDiagram) {
        source = toCodeFence(source, 'mermaid')
      } else if (!isTxt && paneText(file)) {
        const prepared = prepareCode(source, file)
        cut = prepared.cut
        source = toCodeFence(
          prepared.text,
          codeTypeOf(file, configData.codeExts) || 'plaintext',
        )
      }
      target.innerHTML = mdRender(source, {
        theme: toTheme(configData.pageTheme),
        plugins: isDiagram ? withMermaid() : configData.mdPlugins,
        config: isTxt ? { ...mdConfig.core, ...TXT_CORE } : mdConfig.core,
        pluginOptions: mdConfig.plugins,
      })
      applyReading(target, configData.reading)
      if (cut) target.prepend(codeNote(cut, localize))
      globalEvent.emit('contentRendered', target)
    },
    onClick: target => globalEvent.emit('click', target),
  })

  mdContent.on(
    'click',
    async (e: MouseEvent) => {
      const target = e.target as HTMLElement
      /* "#" next to a heading: copy the address of that section */
      if (target.classList?.contains(className.HEAD_ANCHOR)) {
        const url = location.href.split('#')[0] + target.getAttribute('href')
        writeText(url).then(() => toast(localize('link_copied')))
      }
      const link = target.closest?.('a[href]')
      const href = link?.getAttribute('href') || ''
      // "#name" written for GitHub (punctuation dropped) when no id matches
      if (href.startsWith('#') && href.length > 1 && !findById(href.slice(1))) {
        const i = headingIndex(headTitles(), href)
        if (i >= 0) {
          e.preventDefault()
          location.hash = headElements[i].id
          return
        }
      }
      if (
        link &&
        configData.linkPreview &&
        !codeLang &&
        !editor?.isEditing &&
        e.button === 0 &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.shiftKey &&
        !e.altKey
      ) {
        const url = previewTarget(
          link.getAttribute('href'),
          location.href,
          paneText,
        )
        if (url) {
          e.preventDefault()
          preview.open(url)
          return
        }
      }
      // a CSV file outside the pane: Chrome would only download it
      if (link && e.button === 0 && !e.shiftKey && !e.altKey) {
        const csv = tableLink(link as HTMLAnchorElement)
        if (csv) {
          e.preventDefault()
          openTablePage(csv, e.ctrlKey || e.metaKey)
          return
        }
      }
      // any other local file (a picture, a PDF, a folder...): a tab of its
      // own, so the document stays, as in the pane
      if (
        link &&
        configData.linkPreview &&
        e.button === 0 &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.shiftKey &&
        !e.altKey &&
        !href.startsWith('#') &&
        (link as HTMLAnchorElement).protocol === 'file:' &&
        !isSameFile(href, location.href)
      ) {
        e.preventDefault()
        window.open((link as HTMLAnchorElement).href, '_blank', 'noopener')
        return
      }
      // a link to another web site opens in a tab of its own, so the
      // document stays (from a local file every web link is another site).
      // In the folder page every web link does: one would take the frame,
      // and most sites refuse to be shown in one.
      const webLink =
        link && /^https?:$/.test((link as HTMLAnchorElement).protocol)
          ? (link as HTMLAnchorElement)
          : null
      if (
        webLink &&
        e.button === 0 &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.shiftKey &&
        !e.altKey &&
        (embedded || webLink.origin !== location.origin)
      ) {
        e.preventDefault()
        window.open((link as HTMLAnchorElement).href, '_blank', 'noopener')
        return
      }
      globalEvent.emit('click', e.target)
    },
    true,
  )
  // middle click on a CSV link: the table page in a new tab
  mdContent.on('auxclick', (e: MouseEvent) => {
    const link = (e.target as HTMLElement).closest?.('a[href]')
    const csv = e.button === 1 && link && tableLink(link as HTMLAnchorElement)
    if (csv) {
      e.preventDefault()
      openTablePage(csv, true)
    }
  })

  let toastTimer: number = null
  const toastEle = new Ele<HTMLElement>('div', { className: className.TOAST })
  toastEle.hide()
  function toast(text: string) {
    toastEle.textContent = text
    toastEle.show()
    clearTimeout(toastTimer)
    toastTimer = setTimeout(() => toastEle.hide(), 1600)
  }

  const mdBody = new Ele<HTMLElement>(
    'main',
    { className: className.MD_BODY },
    mdContent,
  )

  /* render side: tabs (outline / files) + panels */
  const mdSide = new Ele<HTMLElement>('div', { className: className.MD_SIDE })
  const tocList = new Ele<HTMLElement>('ul', {
    className: className.MD_SIDE_TOC,
  })
  // in the folder page the tree on its left already lists the files
  const fileTree =
    isFileProtocol() && !embedded
      ? createFileTree(
          {
            up: localize('files_up'),
            empty: localize('files_empty'),
            error: localize('files_error'),
            expand: localize('files_expand'),
          },
          viewableMatcher(configData.codeExts),
          () => configData.dirShowHidden === true,
        )
      : null
  if (fileTree) {
    const tabs = new Ele<HTMLElement>('div', {
      className: className.MD_SIDE_TABS,
    })
    const tocTab = new Ele<HTMLElement>('button', {
      className: className.MD_SIDE_TAB,
    })
    tocTab.textContent = localize('tab_toc')
    const filesTab = new Ele<HTMLElement>('button', {
      className: className.MD_SIDE_TAB,
    })
    filesTab.textContent = localize('tab_files')
    tabs.append([tocTab, filesTab])
    mdSide.append([tabs, tocList, fileTree.panel])

    const switchTab = (tab: 'toc' | 'files', persist = true) => {
      const isFiles = tab === 'files'
      tocTab.classList.toggle(className.MD_SIDE_TAB_ACTIVE, !isFiles)
      filesTab.classList.toggle(className.MD_SIDE_TAB_ACTIVE, isFiles)
      tocList.toggle(!isFiles)
      fileTree.panel.toggle(isFiles)
      if (isFiles) fileTree.ensureLoaded()
      if (persist) {
        configData.sideTab = tab
        safeCall(() => storage.set('sideTab', tab))
      }
    }
    tocTab.on('click', () => switchTab('toc'))
    filesTab.on('click', () => switchTab('files'))
    switchTab(configData.sideTab === 'files' ? 'files' : 'toc', false)
  } else {
    mdSide.append(tocList)
  }
  let idCache: { [content: string]: number } = Object.create(null)
  let headElements: HTMLElement[] = []
  let sideLiElements: HTMLElement[] = []
  let df: Ele<DocumentFragment> = null
  let targetIndex: number = null
  mdSide.on('mouseenter', () => {
    isSideHover = true
  })
  mdSide.on('mouseleave', () => {
    isSideHover = false
  })

  renderSide()
  document.addEventListener('scroll', throttle(onScroll, 100))

  /* render raw toggle button */
  const rawToggleBtn = new Ele<HTMLElement>(
    'button',
    {
      className: [className.MD_BUTTON, className.CODE_TOGGLE_BTN],
      title: 'Toggle raw',
    },
    svg(codeIcon),
  )
  rawToggleBtn.on('click', () => {
    editor.close()
    preview.close()
    lifecycle.toggleRaw([mdBody, mdSide])
  })

  /* edit mode */
  editor = createEditor({
    labels: {
      save: localize('editor_save'),
      saveAs: localize('editor_save_as'),
      close: localize('editor_close'),
      saved: localize('editor_saved'),
      unsaved: localize('editor_unsaved'),
      saveFailed: localize('editor_save_failed'),
      firstSaveHint: localize('editor_first_save_hint'),
      imageHint: localize('editor_image_hint'),
      imageUnsupported: localize('editor_image_unsupported'),
      tools: Object.fromEntries(
        [
          'bold',
          'italic',
          'strike',
          'mark',
          'color',
          'color_red',
          'color_orange',
          'color_green',
          'color_blue',
          'color_purple',
          'color_gray',
          'color_none',
          'heading',
          'link',
          'code',
          'list',
          'numbered',
          'task',
          'quote',
          'table',
        ].map(id => [id, localize(`tool_${id}`)]),
      ),
    },
    getContent: () => editorDraft ?? mdRaw,
    onInput(content) {
      editorDraft = content
      contentRender(content)
      renderSide()
    },
    onSaved(content) {
      editorDraft = null
      mdRaw = content
      if (rawContainer) rawContainer.textContent = content
    },
  })
  const editToggleBtn = new Ele<HTMLElement>(
    'button',
    {
      className: [className.MD_BUTTON, className.EDIT_TOGGLE_BTN],
      title: `${localize('editor_toggle')} (Alt+Shift+E)`,
    },
    svg(editIcon),
  )
  editToggleBtn.on('click', () => {
    preview.close()
    editor.toggle()
  })

  /* export: PDF through the print dialog, or one HTML file */
  const exportBtn = new Ele<HTMLElement>(
    'button',
    {
      className: [className.MD_BUTTON, className.EXPORT_BTN],
      title: localize('export_title'),
    },
    svg(exportIcon),
  )
  const exportMenu = new Ele<HTMLElement>('div', {
    className: className.EXPORT_MENU,
  })
  const pdfItem = new Ele<HTMLElement>('button')
  pdfItem.textContent = localize('export_pdf')
  const htmlItem = new Ele<HTMLElement>('button')
  htmlItem.textContent = localize('export_html')
  exportMenu.append([pdfItem, htmlItem])
  exportMenu.hide()
  const closeExportMenu = () => exportMenu.hide()
  exportBtn.on('click', (e: MouseEvent) => {
    e.stopPropagation()
    exportMenu.toggle()
  })
  document.addEventListener('click', closeExportMenu)
  pdfItem.on('click', () => {
    closeExportMenu()
    printPage()
  })
  htmlItem.on('click', async () => {
    closeExportMenu()
    const name = fileName(location.pathname).replace(/\.[^.]+$/, '')
    await exportHtml(
      mdContent.ele,
      document.title.replace(/^● /, '') || name,
      name || 'document',
      configData.customCss,
    )
    toast(localize('export_done'))
  })
  document.addEventListener('keydown', (e: KeyboardEvent) => {
    if (e.altKey && e.shiftKey && e.code === 'KeyE') {
      e.preventDefault()
      preview.close()
      editor.toggle()
    }
  })

  /* render side expand button */
  const sideExpandBtn = new Ele<HTMLElement>(
    'button',
    {
      className: [className.MD_BUTTON, className.SIDE_EXPAND_BTN],
      title: 'Expand side',
    },
    svg(sideIcon),
  )
  sideExpandBtn.on('click', () => {
    // in the folder page: open the outline here only, not in every tab
    if (embedded) {
      onToggleSide()
      return
    }
    safeCall(() =>
      chrome.runtime.sendMessage({
        action: 'storage',
        data: {
          key: 'hiddenSide',
          value: !configData.hiddenSide,
        },
      }),
    )
  })
  function onToggleSide() {
    if (window.innerWidth <= 960) {
      const value = document.body.classList.toggle(className.SIDE_EXPANDED)
      mdBody.off('click', foldSide, true)
      window.removeEventListener('resize', foldSide)
      document.removeEventListener('keydown', foldSide)
      if (value) {
        setTimeout(() => {
          mdBody.on('click', foldSide, { capture: true, once: true })
          window.addEventListener('resize', foldSide, { once: true })
          document.addEventListener('keydown', foldSide, { once: true })
        }, 0)
      }
    } else {
      configData.hiddenSide = document.body.classList.toggle(
        className.SIDE_COLLAPSED,
      )
    }
  }
  function foldSide(e: UIEvent) {
    if (e.type === 'keydown' && (e as KeyboardEvent).code !== 'Escape') {
      return
    }
    document.body.classList.remove(className.SIDE_EXPANDED)
    mdBody.off('click', foldSide, true)
    window.removeEventListener('resize', foldSide)
    document.removeEventListener('keydown', foldSide)
    e.stopPropagation()
    e.preventDefault()
    return false
  }
  /* render go top button */
  const goTopBtn = new Ele<HTMLElement>(
    'button',
    {
      className: [className.MD_BUTTON, className.GO_TOP_BTN],
      title: 'Go top',
    },
    svg(goTopIcon),
  )
  goTopBtn.hide()
  goTopBtn.on('click', () => window.scrollTo({ top: 0, behavior: 'smooth' }))

  /* in the folder page: close this file, back to the folder's file list */
  const closeFile = () =>
    window.parent.postMessage({ type: 'anyread:close' }, '*')
  const closeFileBtn = embedded
    ? new Ele<HTMLElement>(
        'button',
        {
          className: [className.MD_BUTTON, className.CLOSE_FILE_BTN],
          title: `${localize('editor_close')} (Esc)`,
        },
        svg(closeIcon),
      )
    : null
  closeFileBtn?.on('click', closeFile)

  const buttonWrap = new Ele<HTMLElement>(
    'div',
    {
      className: embedded
        ? [className.BUTTON_WRAP_ELE, className.BUTTON_WRAP_CLOSABLE]
        : className.BUTTON_WRAP_ELE,
    },
    [
      sideExpandBtn,
      exportBtn,
      exportMenu,
      editToggleBtn,
      rawToggleBtn,
      ...(closeFileBtn ? [closeFileBtn] : []),
      goTopBtn,
    ],
  )

  /* mount elements */
  lifecycle.mount([
    buttonWrap,
    mdBody,
    mdSide,
    editor.panel,
    preview.panel,
    toastEle,
  ])
  /* popup: recently opened files (local list, can be turned off) */
  safeCall(() => rememberPage(location.href, document.title))
  updateAnchorPosition()
  mounted = true

  /* the folder page shows which file its right side holds */
  if (embedded) {
    window.parent.postMessage(
      { type: 'anyread:shown', url: location.href.split('#')[0] },
      '*',
    )
    // Esc closes what is on top: an image viewer, the export menu, the
    // edit mode's text box or the split pane handle it themselves; with
    // none of them, Esc closes this file and the folder's list comes back
    const nothingOpen = () =>
      !preview.isOpen &&
      !editor.isEditing &&
      !document.querySelector(`.${className.MODAL}`) &&
      !document.body.classList.contains(className.SIDE_EXPANDED) &&
      exportMenu.ele.style.display === 'none'
    window.addEventListener(
      'keydown',
      e => {
        if (e.key !== 'Escape' || e.defaultPrevented) return
        const tag = (document.activeElement?.tagName || '').toLowerCase()
        if (tag === 'input' || tag === 'textarea') return
        // decided before the pane's own Esc handler closes it
        if (nothingOpen()) closeFile()
      },
      true,
    )
    // Esc pressed on the folder page (its tree focused): the same here
    window.addEventListener('message', e => {
      if (e.source !== window.parent || e.data?.type !== 'anyread:esc') return
      if (document.querySelector(`.${className.MODAL}`)) return
      if (highlighter.isOpen) return highlighter.close()
      if (preview.isOpen) preview.close()
      else if (nothingOpen()) closeFile()
    })
  }

  /* first-run quick tutorial (on a page of its own, not in the folder page) */
  if (!configData.tourDone && !embedded) {
    setTimeout(runTour, 800)
  }

  function runTour() {
    const t = localize
    const steps: TourStep[] = [
      { title: t('tour_welcome_title'), body: t('tour_welcome_body') },
      fileTree
        ? {
            target: `.${className.MD_SIDE_TABS}`,
            title: t('tour_side_title'),
            body: t('tour_side_body'),
          }
        : {
            target: `.${className.MD_SIDE}`,
            title: t('tour_toc_title'),
            body: t('tour_toc_body'),
          },
      // the pane is closed during the tour, so this card sits in the middle
      { title: t('tour_pane_title'), body: t('tour_pane_body') },
      {
        target: `.${className.EDIT_TOGGLE_BTN}`,
        title: t('tour_edit_title'),
        body: t('tour_edit_body'),
      },
      {
        target: `.${className.CODE_TOGGLE_BTN}`,
        title: t('tour_raw_title'),
        body: t('tour_raw_body'),
      },
      {
        target: `.${className.EXPORT_BTN}`,
        title: t('tour_export_title'),
        body: t('tour_export_body'),
      },
      { title: t('tour_folder_title'), body: t('tour_folder_body') },
      { title: t('tour_settings_title'), body: t('tour_settings_body') },
      { title: t('tour_done_title'), body: t('tour_done_body') },
    ]
    editor.close()
    startTour(
      steps,
      {
        next: t('tour_next'),
        prev: t('tour_prev'),
        skip: t('tour_skip'),
        done: t('tour_finish'),
      },
      () => {
        configData.tourDone = true
        safeCall(() => storage.set('tourDone', true))
      },
    )
  }

  darkMediaQuery.addEventListener('change', (e: MediaQueryListEvent) => {
    if (configData.pageTheme === 'auto') {
      renderContentByTheme(
        e.matches ? 'light' : 'dark',
        e.matches ? 'dark' : 'light',
      )
    }
  })

  /* auto refresh */
  if (configData.refresh) {
    polling()
  }

  function polling() {
    void (function watch() {
      clearTimeout(pollingTimer)
      // stop polling once the extension was reloaded / updated
      safeCall(() =>
        chrome.runtime.sendMessage({ action: 'fetch' }, res => {
          void chrome.runtime.lastError
          // never overwrite the editor's draft with file content
          if (res !== undefined && editorDraft === null) {
            if (mdRaw === undefined || mdRaw === null) {
              if (res) {
                window.location.reload()
                return
              }
            } else if (mdRaw !== res) {
              mdRaw = res
              contentRender(res)
              renderSide()
              /* update raw content */
              setTimeout(() => {
                rawContainer.textContent = res
              }, 0)
            }
          }
          pollingTimer = setTimeout(watch, 500)
        }),
      )
    })()
  }

  function renderSide() {
    idCache = Object.create(null)
    headElements = getHeads(mdContent)
    df = new Ele<DocumentFragment>('#document-fragment')
    sideLiElements = headElements.reduce(handleHeadItem, [])
    tocList.innerHTML = null
    tocList.append(df)
    setTimeout(onScroll, 0)
  }

  function handleHeadItem(
    eleList: HTMLElement[],
    head: HTMLElement,
  ): HTMLElement[] {
    const content = String(head.textContent).trim()
    const encodeContent = getDecodeContent(content)

    head.setAttribute('id', encodeContent)
    head.dataset.title = content

    const headAnchor = new Ele<HTMLElement>('a', {
      className: className.HEAD_ANCHOR,
      href: `#${encodeContent}`,
    })
    headAnchor.textContent = '#'
    head.insertBefore(headAnchor.ele, head.firstChild)

    const link = new Ele<HTMLElement>('a', {
      title: content,
      href: `#${encodeContent}`,
    })
    link.textContent = content
    const li = new Ele<HTMLElement>('li', {
      className: `${className.MD_SIDE}-${head.tagName.toLowerCase()}`,
    })
    eleList.push(li.ele)
    li.append(link)
    df.append(li.ele)

    return eleList
  }

  function headTitles() {
    return headElements.map(h => h.dataset.title ?? h.textContent ?? '')
  }

  function findById(hash: string) {
    let id = hash
    try {
      id = decodeURIComponent(hash)
    } catch {
      // keep as written
    }
    return document.getElementById(id) || document.getElementById(hash)
  }

  function getDecodeContent(content: string): string {
    return (function unique(key: string): string {
      if (key in idCache) {
        return unique(`${key}-${idCache[key]++}`)
      } else {
        idCache[key] = 1
        return key
      }
    })(encodeURIComponent(content.toLowerCase().replace(/\s+/g, '-')))
  }

  function onScroll() {
    const documentScrollTop = document.documentElement.scrollTop
    goTopBtn.toggle(documentScrollTop >= 640)

    headElements.some((_, index) => {
      let sectionHeight = -20
      const item = headElements[index + 1]
      if (item) {
        sectionHeight += item.offsetTop
      }

      const hit = sectionHeight <= 0 || sectionHeight > documentScrollTop

      if (hit && (targetIndex !== index || reloading)) {
        let target = sideLiElements[targetIndex]
        target && target.classList.remove(className.MD_SIDE_ACTIVE)

        target = sideLiElements[(targetIndex = index)]
        if (target) {
          target.classList.add(className.MD_SIDE_ACTIVE)
          if (!isSideHover && target.scrollIntoView) {
            target.scrollIntoView({ block: 'nearest' })
          }
        }
      }
      return hit
    })
  }

  function renderContentByTheme(theme: Theme, prevTheme: Theme) {
    if (configData.mdPlugins.includes('Mermaid')) {
      if (theme === 'auto' || prevTheme === 'auto') {
        const themeScheme = getMediaQueryTheme()
        if (theme !== themeScheme && prevTheme !== themeScheme) {
          contentRender(editorDraft ?? mdRaw)
          renderSide()
        }
      } else {
        contentRender(editorDraft ?? mdRaw)
        renderSide()
      }
    }
  }

  function updateAnchorPosition() {
    if (window.location.hash) {
      setTimeout(() => {
        const hash = window.location.hash.slice(1)
        let target = headElements.find(head => {
          return head.getAttribute('id') === hash
        })
        if (!target) target = headElements[headingIndex(headTitles(), hash)]
        if (target) {
          const top = target.offsetTop
          top && window.scrollTo(0, top)
        }
      })
    }
  }
}

/** Chrome shows the file as plain text (a lone <pre>), e.g. text/x-c */
function isTextDocument(): boolean {
  const type = document.contentType
  return (
    !!getRawContainer() &&
    (CONTENT_TYPES.includes(type) ||
      (/^text\//.test(type) && type !== 'text/html') ||
      /^application\/(json|(x-)?javascript|x-sh|x-python|x-yaml|yaml|toml)$/.test(
        type,
      ))
  )
}

/** a link to a CSV file this page may read (local, or on the same site) */
function tableLink(link: HTMLAnchorElement): string | null {
  try {
    const url = new URL(link.href)
    return isPageName(url.pathname) && sameSite(url, new URL(location.href))
      ? url.href
      : null
  } catch {
    return null
  }
}

/** lift the style that hides the raw text while the reader loads */
function showPage() {
  document.documentElement.classList.add('anyread-ready')
}

// inside another page's frame (not the folder page): the file stays as it is
if (window.top !== window && !inFolderFrame()) {
  showPage()
} else {
  storage
    .get()
    .then(main)
    .catch(err => {
      showPage()
      throw err
    })
}

/** "Large file: only the first 1 MB of 12 MB is shown." above cut code */
function codeNote(size: number, localize: (key: string) => string) {
  // characters, about bytes for a log or settings file
  const mb = (n: number) =>
    n >= 1e6 ? `${(n / 1e6).toFixed(1)} MB` : `${Math.round(n / 1e3)} KB`
  const note = document.createElement('p')
  note.className = 'md-reader__code-note'
  note.textContent = localize('code_truncated')
    .replace('{shown}', mb(MAX_CODE_CHARS))
    .replace('{size}', mb(size))
  return note
}
