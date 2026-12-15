import { useEffect, type RefObject } from 'react'

const reducedQuery = '(prefers-reduced-motion: reduce)'

export function useLandingMotion(root: RefObject<HTMLDivElement | null>) {
  useEffect(() => {
    const landing = root.current
    if (!landing) return
    const media = window.matchMedia(reducedQuery)
    const running = new Set<Animation>()
    const styles = getComputedStyle(landing)
    const ease = styles.getPropertyValue('--landing-ease').trim()
    const introDuration = parseFloat(styles.getPropertyValue('--landing-intro')) || 480
    let introFrame = 0
    let leftHero = false
    const cancel = () => {
      cancelAnimationFrame(introFrame)
      running.forEach(animation => animation.cancel())
      running.clear()
    }
    const animate = (element: Element, frames: Keyframe[], duration: number, delay = 0) => {
      if (media.matches || document.hidden || !element.animate) return
      try {
        const animation = element.animate(frames, { duration, delay, easing: ease, fill: 'backwards' })
        running.add(animation)
        animation.onfinish = animation.oncancel = () => running.delete(animation)
      } catch { /* Default CSS is the fully readable final state. */ }
    }
    // Defer to one frame: Strict Mode's discarded setup never starts an introduction.
    try { introFrame = requestAnimationFrame(() => {
      if (window.location.hash || media.matches) return
      landing.querySelectorAll('[data-hero-title]').forEach((element, index) => animate(element, [
        { transform: 'translateY(16px)' }, { transform: 'translateY(0)' },
      ], introDuration, index * 60))
    }) } catch { /* No animation scheduler: keep the normal, visible layout. */ }
    const onVisibility = () => { if (document.hidden) cancel() }
    const onPreference = () => {
      if (!media.matches) return
      cancel()
      const anchor = document.getElementById(window.location.hash.slice(1))
      if (anchor && landing.contains(anchor) && document.activeElement === anchor) anchor.scrollIntoView({ behavior: 'instant' })
      else window.scrollTo({ top: window.scrollY, behavior: 'instant' })
    }
    const onFocus = () => cancel()
    const onScroll = () => {
      if (!leftHero && landing.querySelector('.landing-hero')!.getBoundingClientRect().bottom < 0) {
        leftHero = true
        cancel()
      }
    }
    landing.addEventListener('focusin', onFocus)
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('hashchange', cancel)
    document.addEventListener('visibilitychange', onVisibility)
    media.addEventListener('change', onPreference)
    return () => {
      cancel()
      landing.removeEventListener('focusin', onFocus)
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('hashchange', cancel)
      document.removeEventListener('visibilitychange', onVisibility)
      media.removeEventListener('change', onPreference)
    }
  }, [root])
}
