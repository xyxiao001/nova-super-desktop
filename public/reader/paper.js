// The open chapter already occupies a strip of CSS columns in Foliate's frame.
// Expose a clipped copy of the neighbouring columns without moving its CFI.
export function paperFold(doc, renderer, direction, origin, navigate) {
    const { size, page, pages, sideProp } = renderer
    const horizontal = sideProp === 'width'
    const offset = (page - 1) * size
    const root = doc.documentElement
    const width = horizontal ? size : root.clientWidth
    const height = horizontal ? root.clientHeight : size
    const paper = doc.defaultView.getComputedStyle(root).backgroundColor
    const layer = doc.createElement('div')
    layer.inert = true
    layer.setAttribute('aria-hidden', 'true')
    layer.style.cssText = `position:absolute;pointer-events:none;overflow:hidden;z-index:2147483647;
        left:${horizontal ? offset : 0}px;top:${horizontal ? 0 : offset}px;width:${width}px;height:${height}px`
    const preview = doc.createElement('div')
    preview.style.cssText = `position:absolute;inset:0;overflow:hidden;background:${paper}`
    const target = page + direction
    if (target > 0 && target < pages - 1) {
        const columns = doc.createElement('div')
        columns.style.cssText = root.style.cssText
        columns.style.setProperty('overflow', 'visible', 'important')
        columns.style.transform = `translate${horizontal ? 'X' : 'Y'}(${-(target - 1) * size}px)`
        columns.append(doc.body.cloneNode(true))
        preview.append(columns)
    }
    const shade = doc.createElement('div')
    const back = doc.createElement('div')
    shade.style.cssText = 'position:absolute;inset:0'
    back.style.cssText = `position:absolute;inset:0;background:${paper}`
    layer.append(preview, shade, back)
    root.append(layer)

    let progress = 0, finger = origin
    const move = (p, y) => {
        progress = p
        finger = y
        const curve = Math.sin(Math.PI * p)
        // The crease bisects the lifted sheet and its reflection. Its slope
        // follows the grip and straightens as the leaf lands.
        const skew = curve * Math.min(width * .56, height * .35) * (y - .5)
        const edge = direction > 0 ? width : 0
        const crease = edge - direction * p * width
        const a = crease + direction * skew
        const b = crease - direction * skew
        const slope = (b - a) / height
        const reflect = (x, y) => {
            const dx = 2 * (a + slope * y - x) / (1 + slope * slope)
            return `${x + dx}px ${y - dx * slope}px`
        }
        preview.style.clipPath = `polygon(${a}px 0,${edge}px 0,${edge}px 100%,${b}px 100%)`
        back.style.clipPath = `polygon(${a}px 0,${reflect(edge, 0)},${reflect(edge, height)},${b}px 100%)`
        const angle = 90 - Math.atan2(b - a, height) * 180 / Math.PI
        const axis = direction === 1 ? angle : angle + 180
        const stop = `calc(50% + ${direction * (crease - width / 2) * Math.cos((angle - 90) * Math.PI / 180)}px)`
        shade.style.background = `linear-gradient(${axis}deg, transparent calc(${stop} - 46px), #160e064d ${stop}, transparent calc(${stop} + 36px))`
        shade.style.opacity = curve
        const span = Math.min(140, p * width)
        back.style.backgroundImage = `linear-gradient(${axis}deg,#160e0614 calc(${stop} - ${span}px),
            #ffffff36 calc(${stop} - ${span * .7}px),#160e062b calc(${stop} - 3px),#ffffff4d ${stop})`
    }
    move(0, origin)
    return {
        move,
        release(commit) {
            const from = progress, startY = finger
            const to = commit ? 1 : 0
            const duration = 125 + Math.abs(to - from) * 235
            const start = performance.now()
            const tick = now => {
                const t = Math.min(1, (now - start) / duration)
                const ease = 1 - (1 - t) ** 3
                move(from + (to - from) * ease, startY + (.5 - startY) * ease)
                if (t < 1) requestAnimationFrame(tick)
                else {
                    layer.remove()
                    navigate(commit)
                }
            }
            requestAnimationFrame(tick)
        },
    }
}
