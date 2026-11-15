import { ArrowDown, ArrowUpRight } from 'lucide-react'
import { useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Button } from '@/components/ui/button'
import { useLandingEntry } from '@/app/auth-context'
import { ContributionExample } from './components/ContributionExample'
import { useLandingMotion } from './useLandingMotion'
import { HeroExample } from './components/HeroExample'
import './landing.css'

function LandingEntryAction() {
  const { t } = useTranslation('landing')
  const entry = useLandingEntry()
  const content = <>
    <span className="landing-entry-label">
      <span>{t(`entry.${entry.kind}.action`)}</span>
      {['guest', 'setup', 'ready', 'loading', 'error'].map(kind => <span className="entry-reserve" aria-hidden="true" key={kind}>{t(`entry.${kind}.action`)}</span>)}
    </span>
    <span className="cta-arrow"><ArrowUpRight aria-hidden="true" /></span>
  </>
  return <>
    {entry.kind === 'loading' || entry.kind === 'error'
      ? <Button className="landing-cta" disabled={entry.kind === 'loading'} onClick={() => void entry.refresh()}>{content}</Button>
      : <Button asChild><Link className="landing-cta" to={entry.destination}>{content}</Link></Button>}
    <p className="preview-notice landing-entry-note" role="status">
      <span>{t(`entry.${entry.kind}.note`)}</span>
      {['guest', 'setup', 'ready', 'loading', 'error'].map(kind => <span className="entry-reserve" aria-hidden="true" key={kind}>{t(`entry.${kind}.note`)}</span>)}
    </p>
  </>
}

export function LandingPage() {
  const { t } = useTranslation('landing')
  const root = useRef<HTMLDivElement>(null)
  useLandingMotion(root)
  return (
    <div className="landing" ref={root}>
      <section className="landing-hero" aria-labelledby="landing-title">
        <p className="hero-kicker">{t('hero.audience')}</p>
        <div className="hero-composition"><div className="hero-message">
        <h1 id="landing-title"><span data-hero-title>{t('art.heroFirst')}</span><span className="headline-emphasis" data-hero-title>{t('art.heroSecond')}</span></h1>
        <div className="hero-support">
          <p>{t('hero.description')}</p>
          <div className="hero-action" data-hero-action>
            <LandingEntryAction />
          </div>
        </div>
        </div><HeroExample /></div>
        <div className="hero-footnote"><span>{t('example.label')}</span><a href="#how-it-works">{t('art.followStory')}<ArrowDown aria-hidden="true" /></a></div>
      </section>
      <ContributionExample />
      <section className="landing-closing" aria-labelledby="closing-title">
        <div className="closing-statement"><p className="region-label">02 / {t('closing.label')}</p><h2 id="closing-title"><span>{t('art.closingFirst')}</span><span>{t('art.closingSecond')}</span></h2><p className="closing-description">{t('closing.description')}</p></div>
        <div className="closing-action"><p className="region-label">{t('closing.actionLabel')}</p><LandingEntryAction /></div>
      </section>
    </div>
  )
}
