import { useEffect, type RefObject } from 'react'

/** A decorative, reversible source-to-requirement diagram. Never changes claims. */
export function useEvidenceStory(root: RefObject<HTMLDivElement | null>) {
  useEffect(() => {
    const layout = root.current
    if (!layout) return
    const media = window.matchMedia('(min-width: 1100px) and (min-height: 760px) and (prefers-reduced-motion: no-preference)')
    const stages = Array.from(layout.querySelectorAll<HTMLElement>('[data-story-stage]'))
    const canvas = layout.querySelector<HTMLElement>('.evidence-canvas')
    const navigation = layout.parentElement?.querySelectorAll<HTMLAnchorElement>('.story-nav a')
    if (!canvas || stages.length !== 3) return
    let frame = 0
    let observer: ResizeObserver | undefined
    const update = () => {
      frame = 0
      if (!media.matches || document.hidden) return
      const bounds = layout.getBoundingClientRect()
      if (bounds.bottom < 0 || bounds.top > innerHeight) return
      const start = stages[0].getBoundingClientRect().top
      const middle = stages[1].getBoundingClientRect().top
      const end = stages[2].getBoundingClientRect().top
      const position = 24
      const p = Math.max(0, Math.min(2, position < middle ? (position - start) / (middle - start) : 1 + (position - middle) / (end - middle)))
      canvas.style.setProperty('--story-progress', String(p))
      canvas.style.setProperty('--story-line', String(1 - p / 2))
      canvas.style.setProperty('--token-x', `${-36 + p * 32}px`)
      canvas.style.setProperty('--token-y', `${p * 40}px`)
      canvas.style.setProperty('--token-angle', `${-8 + p * 4}deg`)
      canvas.style.setProperty('--paper-angle', `${-3 + p * 1.5}deg`)
      canvas.style.setProperty('--destination-x', `${24 - p * 12}px`)
      canvas.style.setProperty('--stage-marker', `${p * 100}%`)
      navigation?.forEach((link, index) => {
        if (index === Math.floor(p + .001)) link.setAttribute('aria-current', 'step')
        else link.removeAttribute('aria-current')
      })
    }
    const schedule = () => { if (!frame && media.matches && !document.hidden) frame = requestAnimationFrame(update) }
    const configure = () => {
      cancelAnimationFrame(frame)
      frame = 0
      if (media.matches) {
        layout.setAttribute('data-scroll-scene', 'ready')
        schedule()
      } else {
        layout.removeAttribute('data-scroll-scene')
        canvas.removeAttribute('style')
        navigation?.forEach(link => link.removeAttribute('aria-current'))
      }
    }
    const visibility = () => {
      if (document.hidden) { cancelAnimationFrame(frame); frame = 0 }
      else schedule()
    }
    try {
      observer = new ResizeObserver(schedule)
      observer.observe(layout)
      configure()
      window.addEventListener('scroll', schedule, { passive: true })
      window.addEventListener('resize', schedule)
      window.addEventListener('hashchange', schedule)
      document.addEventListener('visibilitychange', visibility)
      media.addEventListener('change', configure)
    } catch {
      layout.removeAttribute('data-scroll-scene')
      canvas.removeAttribute('style')
    }
    return () => {
      cancelAnimationFrame(frame)
      observer?.disconnect()
      layout.removeAttribute('data-scroll-scene')
      canvas.removeAttribute('style')
      navigation?.forEach(link => link.removeAttribute('aria-current'))
      window.removeEventListener('scroll', schedule)
      window.removeEventListener('resize', schedule)
      window.removeEventListener('hashchange', schedule)
      document.removeEventListener('visibilitychange', visibility)
      media.removeEventListener('change', configure)
    }
  }, [root])
}
