import { ArrowDown, ArrowRight, ArrowUpRight, FileText, Quote } from 'lucide-react'
import { useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Button } from '@/components/ui/button'
import { useLandingEntry } from '@/app/auth-context'
import { ContributionExample } from './components/ContributionExample'
import { useLandingMotion } from './useLandingMotion'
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
        <p className="hero-kicker"><span className="accent-rule" aria-hidden="true" />{t('hero.audience')}<span className="hero-index" aria-hidden="true">AP / 01</span></p>
        <h1 id="landing-title"><span data-hero-title>{t('art.heroFirst')}</span><span className="headline-emphasis" data-hero-title>{t('art.heroSecond')}</span></h1>
        <div className="hero-support">
          <p>{t('hero.description')}</p>
          <div className="hero-action" data-hero-action>
            <LandingEntryAction />
          </div>
        </div>
        <div className="hero-journey" aria-label={t('art.journeyLabel')}>
          <svg className="journey-line" viewBox="0 0 1200 260" preserveAspectRatio="none" fill="none" aria-hidden="true"><path data-hero-line pathLength="1" d="M0 130H420Q460 130 460 90V70Q460 30 510 30H640Q690 30 690 80V170Q690 220 740 220H1000Q1040 220 1040 180V130H1200" /></svg>
          <div className="journey-source" data-hero-object><div className="graphic-caption"><span>01 / {t('art.project')}</span><FileText aria-hidden="true" /></div><p>{t('example.projectTitle')}</p><div className="paper-lines" aria-hidden="true"><i /><i /><i /></div><span className="source-signature">{t('art.yourWords')}</span></div>
          <div className="journey-skill" data-hero-object><span className="graphic-caption">02 / {t('art.skill')}</span><span className="hero-python">Python<span aria-hidden="true">↗</span></span><span>{t('example.awaitingReview')}</span></div>
          <div className="journey-opportunity" data-hero-object><span className="graphic-caption">03 / {t('art.opportunity')}</span><ArrowUpRight className="opportunity-arrow" aria-hidden="true" /><span>{t('art.requirements')}</span></div>
        </div>
        <div className="hero-footnote"><span>{t('example.label')}</span><a href="#how-it-works">{t('art.followStory')}<ArrowDown aria-hidden="true" /></a></div>
      </section>
      <ContributionExample />
      <section className="landing-closing" aria-labelledby="closing-title">
        <div className="closing-statement"><p className="region-label">02 / {t('closing.label')}</p><h2 id="closing-title"><span>{t('art.closingFirst')}</span><span>{t('art.closingSecond')}</span></h2><p className="closing-description">{t('closing.description')}</p><div className="closing-signature"><Quote aria-hidden="true" /><span>{t('art.yourWords')}<ArrowRight aria-hidden="true" />{t('art.yourDecision')}</span></div></div>
        <div className="closing-action"><p className="region-label">{t('closing.actionLabel')}</p><svg className="closing-ribbon" viewBox="0 0 400 320" fill="none" aria-hidden="true"><path className="ribbon-outline" d="M24 272H120V80H260V272H120" /><path data-closing-line pathLength="1" d="M24 272H112Q160 272 160 224V144Q160 96 208 96H344M264 16L344 96L264 176" /></svg><LandingEntryAction /></div>
      </section>
    </div>
  )
}
