import './foliate/view.js'
import { paperFold } from './paper.js'
import { EPUB } from './foliate/epub.js'
import { configure, ZipReader, BlobReader, TextWriter, BlobWriter } from './foliate/vendor/zip.js'

configure({ useWebWorkers: false })
const view = document.querySelector('foliate-view')
const motion = matchMedia('(prefers-reduced-motion: reduce)')
let book, archive, callbacks, preferences, active, closed = false

const configureView = value => {
    preferences = value
    const { theme, readingMode, animation, fontSize, lineHeight } = value
    const palette = {
        paper: ['#f8f3e9', '#3b332c'],
        green: ['#e3eddd', '#293b2c'],
        night: ['#242726', '#d2d5ca'],
    }[theme]
    document.body.style.background = palette[0]
    document.body.style.color = palette[1]
    if (!view.renderer) return
    view.renderer.setAttribute('flow', readingMode === 'scroll' ? 'scrolled' : 'paginated')
    view.renderer.setAttribute('margin', '22px')
    view.renderer.setAttribute('gap', '5.5%')
    view.renderer.setAttribute('max-inline-size', `${Math.min(840, 40 * fontSize)}px`)
    view.renderer.setAttribute('max-column-count', readingMode === 'scroll' ? '1' : '2')
    view.renderer.toggleAttribute('animated', animation === 'slide' && !motion.matches)
    if (!view.isFixedLayout) view.renderer.setStyles(`
        html { touch-action: ${readingMode === 'page' ? 'pan-y pinch-zoom' : 'auto'}; }
        html, body { color: ${palette[1]} !important; background: ${palette[0]} !important; }
        body {
            font-family: "PingFang SC", "Microsoft YaHei", "Noto Sans CJK SC", sans-serif !important;
            font-size: ${fontSize}px !important;
            line-height: ${lineHeight} !important;
        }
        h1, h2, h3, h4, h5, h6 {
            color: inherit !important;
            font-family: "Songti SC", "Noto Serif CJK SC", serif !important;
            font-weight: 600 !important;
            line-height: 1.6 !important;
            border: 0 !important;
            text-align: start !important;
            margin-block: 1.5em 1.2em !important;
        }
        h1 { font-size: 1.35em !important; }
        h2 { font-size: 1.2em !important; }
        h3, h4, h5, h6 { font-size: 1.05em !important; }
        p, li, blockquote {
            font-size: inherit !important; line-height: ${lineHeight} !important;
            line-break: strict; overflow-wrap: anywhere; orphans: 2; widows: 2;
        }
        p { margin-block: .72em !important; }
        img { max-inline-size: 100%; }
        ${readingMode === 'scroll' ? 'body { padding-block: 2em 4em; }' : ''}
        a { color: inherit !important; text-decoration: underline; text-underline-offset: .2em; }
        @media (prefers-reduced-motion: reduce) { * { animation: none !important; transition: none !important; } }
    `)
}
const updateMotion = () => configureView(preferences)
motion.addEventListener('change', updateMotion)

const navigate = action => {
    if (!active) return
    void action().catch(error => callbacks.onError(error.message))
}
const paged = () => view.isFixedLayout || preferences.readingMode === 'page'
let folding = false
const step = direction => direction === 1 ? view.goRight() : view.goLeft()
const fold = (direction, y) => {
    if (view.isFixedLayout || !paged() || preferences.animation !== 'page' || motion.matches) return null
    const { renderer } = view
    const delta = view.book.dir === 'rtl' ? -direction : direction
    if (folding || (delta === 1 ? renderer.atEnd : renderer.atStart)) return null
    folding = true
    const { doc } = renderer.getContents()[0]
    return paperFold(doc, renderer, delta, y, commit => {
        folding = false
        if (commit && !closed) navigate(() => step(direction))
    })
}
const turn = async direction => {
    if (folding) return
    const paper = fold(direction, .9)
    if (paper) paper.release(true)
    else await step(direction)
}
const onKey = event => {
    if (!active || event.target.closest('input,textarea,select,button,[contenteditable="true"]')) return
    if (event.key === 'Escape') callbacks.onReveal()
    if (event.key === 'ArrowRight' || event.key === 'PageDown' || event.key === ' ') {
        event.preventDefault()
        navigate(() => turn(1))
    } else if (event.key === 'ArrowLeft' || event.key === 'PageUp') {
        event.preventDefault()
        navigate(() => turn(-1))
    }
}
document.addEventListener('keydown', onKey)
view.addEventListener('load', ({ detail: { doc, index } }) => {
    doc.addEventListener('keydown', onKey)
    doc.addEventListener('selectionchange', () => {
        const selection = doc.getSelection()
        const text = selection.toString().trim()
        if (!text || selection.isCollapsed) { callbacks.onSelection(null); return }
        callbacks.onSelection({
            text,
            cfi: view.getCFI(index, selection.getRangeAt(0)),
            chapterTitle: view.lastLocation?.tocItem?.label ?? '',
        })
    })
    // Foliate also listens for touch swipes. Only one handler owns a paginated turn.
    for (const name of ['touchstart', 'touchmove', 'touchend']) {
        doc.addEventListener(name, event => {
            if (paged() && !view.isFixedLayout) event.stopImmediatePropagation()
        }, { capture: true, passive: true })
    }
    callbacks.bindGestures(doc.documentElement, {
        bounds: () => {
            const renderer = view.renderer
            if (view.isFixedLayout || !paged()) return doc.documentElement.getBoundingClientRect()
            const offset = (renderer.page - 1) * renderer.size
            return renderer.sideProp === 'width'
                ? { left: offset, top: 0, width: renderer.size, height: doc.documentElement.clientHeight }
                : { left: 0, top: offset, width: doc.documentElement.clientWidth, height: renderer.size }
        },
        paged,
        toggle: callbacks.onToggle,
        turn: direction => navigate(() => turn(direction)),
        fold,
    })
})
view.addEventListener('relocate', ({ detail }) => {
    callbacks.onLocation({
        format: 'epub', cfi: detail.cfi, fraction: detail.fraction,
        chapterTitle: detail.tocItem?.label ?? '', href: detail.tocItem?.href ?? null,
        excerpt: detail.range?.toString().trim().slice(0, 72) ?? '',
    })
})

window.novaEpub = {
    async open(options) {
        callbacks = options
        active = options.active
        archive = new ZipReader(new BlobReader(new Blob([options.bytes], { type: 'application/epub+zip' })))
        const entries = new Map((await archive.getEntries()).map(entry => [entry.filename, entry]))
        book = await new EPUB({
            loadText: name => entries.get(name)?.getData(new TextWriter()),
            loadBlob: name => entries.get(name)?.getData(new BlobWriter()),
            getSize: name => entries.get(name)?.uncompressedSize,
        }).init()
        if (closed) { book.destroy(); await archive.close(); return }
        await view.open(book)
        configureView(options.preferences)
        await view.init({ lastLocation: options.cfi })
        return { toc: book.toc ?? [], fixedLayout: view.isFixedLayout }
    },
    configure: configureView,
    setActive(value) { active = value },
    seek: fraction => view.goToFraction(fraction),
    goTo: target => view.goTo(target),
    prev: () => turn(-1),
    next: () => turn(1),
    async search(query) {
        const results = []
        for await (const result of view.search({ query })) {
            if (result.subitems) for (const item of result.subitems) {
                results.push({ cfi: item.cfi, label: result.label,
                    excerpt: item.excerpt.pre + item.excerpt.match + item.excerpt.post })
            }
        }
        return results
    },
    clearSelection: () => view.deselect(),
    close() {
        closed = true
        motion.removeEventListener('change', updateMotion)
        if (view.renderer?.getContents().length) view.close()
        book?.destroy()
        void archive?.close()
    },
}
