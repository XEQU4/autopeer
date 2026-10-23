import { useEffect, type RefObject } from 'react'

const clamp = (value: number) => Math.max(0, Math.min(1, value))

/** Scroll changes decorative emphasis only; it never approves a skill or hides text. */
export function useEvidenceStory(root: RefObject<HTMLElement | null>, scene: 'hero' | 'story' = 'story') {
  useEffect(() => {
    const layout = root.current
    if (!layout) return
    const media = window.matchMedia('(min-width: 1100px) and (prefers-reduced-motion: no-preference)')
    const visual = scene === 'story' ? layout.querySelector<HTMLElement>('.story-visual') : null
    const stages = Array.from(layout.querySelectorAll<HTMLElement>(scene === 'hero' ? '[data-motion-stage]' : '[data-story-stage]'))
    const marks = Array.from(layout.querySelectorAll<HTMLElement>(scene === 'hero' ? '[data-motion-stage]' : '.story-trace-row'))
    const navigation = scene === 'story' ? layout.parentElement?.querySelectorAll<HTMLAnchorElement>('.story-nav a') : undefined
    let frame = 0
    let observer: ResizeObserver | undefined
    let available = true
    const reset = () => {
      layout.removeAttribute('data-scroll-scene')
      layout.removeAttribute('data-story-sticky')
      layout.style.removeProperty('--scene-progress')
      layout.style.removeProperty('--scene-line')
      marks.forEach(mark => mark.style.removeProperty('--stage-focus'))
      navigation?.forEach(link => link.removeAttribute('aria-current'))
    }
    const update = () => {
      frame = 0
      if (!available) return
      if (!media.matches) { reset(); return }
      if (document.hidden) return
      // Establish the desktop columns before measuring the translated rail.
      // Decoration is available at every desktop height; only sticky needs to fit.
      layout.setAttribute('data-scroll-scene', 'ready')
      if (visual) {
        const inset = parseFloat(getComputedStyle(visual).getPropertyValue('--story-sticky-inset'))
        const height = visual.getBoundingClientRect().height
        layout.toggleAttribute('data-story-sticky', height > 0 && height + 2 * inset <= innerHeight)
      }
      const bounds = layout.getBoundingClientRect()
      let progress = clamp(-bounds.top / Math.max(1, bounds.height * .7))
      if (scene === 'story') {
        const position = innerHeight * .4
        const tops = stages.map(stage => stage.getBoundingClientRect().top)
        let point = 0
        for (let i = 0; i < tops.length - 1; i++) {
          if (position >= tops[i]) point = i + clamp((position - tops[i]) / Math.max(1, tops[i + 1] - tops[i]))
        }
        progress = point / Math.max(1, stages.length - 1)
      }
      layout.style.setProperty('--scene-progress', String(progress))
      layout.style.setProperty('--scene-line', String(1 - progress))
      marks.forEach((mark, index) => mark.style.setProperty('--stage-focus', String(Math.max(.12, 1 - Math.abs(progress * (marks.length - 1) - index)))))
      navigation?.forEach((link, index) => {
        if (index === Math.floor(progress * (stages.length - 1) + .001)) link.setAttribute('aria-current', 'step')
        else link.removeAttribute('aria-current')
      })
    }
    const schedule = () => {
      if (!available) return
      if (!media.matches) { cancelAnimationFrame(frame); frame = 0; reset(); return }
      if (frame || document.hidden) return
      try { frame = requestAnimationFrame(update) } catch { available = false; reset() }
    }
    const configure = () => {
      cancelAnimationFrame(frame); frame = 0
      reset()
      schedule()
    }
    const visibility = () => {
      if (document.hidden) { cancelAnimationFrame(frame); frame = 0 }
      else schedule()
    }
    try {
      observer = new ResizeObserver(schedule)
      observer.observe(layout)
      if (visual) observer.observe(visual)
      stages.forEach(stage => observer?.observe(stage))
      window.addEventListener('scroll', schedule, { passive: true })
      window.addEventListener('resize', schedule)
      window.addEventListener('hashchange', schedule)
      document.addEventListener('visibilitychange', visibility)
      media.addEventListener('change', configure)
      configure()
    } catch { available = false; observer?.disconnect(); reset() }
    return () => {
      available = false
      cancelAnimationFrame(frame)
      observer?.disconnect()
      reset()
      window.removeEventListener('scroll', schedule)
      window.removeEventListener('resize', schedule)
      window.removeEventListener('hashchange', schedule)
      document.removeEventListener('visibilitychange', visibility)
      media.removeEventListener('change', configure)
    }
  }, [root, scene])
}
