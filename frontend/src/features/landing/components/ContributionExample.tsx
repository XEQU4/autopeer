import { ArrowDown, ArrowUpRight, Clock3, FileText, Quote, UserRound, UsersRound } from 'lucide-react'
import { useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { ExampleMatch } from './ExampleMatch'
import { useEvidenceStory } from '../useEvidenceStory'

export function ContributionExample() {
  const { t } = useTranslation('landing')
  const root = useRef<HTMLDivElement>(null)
  useEvidenceStory(root)
  const stages = ['contribution', 'suggestion', 'example-match']
  return (
    <section id="how-it-works" tabIndex={-1} className="product-story" aria-labelledby="story-title">
      <div className="story-intro"><p className="region-label">01 / {t('process.eyebrow')}<span className="story-example-label">{t('example.label')}</span></p><div><h2 id="story-title">{t('art.storyHeading')}</h2><p>{t('art.storyDescription')}</p></div><ArrowDown className="story-direction" aria-hidden="true" /></div>
      <nav className="story-nav" aria-label={t('art.stageNavigation')}>{stages.map((id, index) => <a key={id} href={`#${id}`}><span aria-hidden="true">0{index + 1}</span>{t(`art.stage${index + 1}`)}<ArrowUpRight aria-hidden="true" /></a>)}</nav>
      <div className="story-layout" ref={root}>
        <div className="story-visual" aria-hidden="true"><div className="evidence-canvas">
          <div className="canvas-caption"><span>{t('example.label')}</span><span>AP / 01—03</span></div>
          <svg className="evidence-route" viewBox="0 0 500 620" preserveAspectRatio="none" fill="none"><path className="route-track" d="M60 190H330Q390 190 390 250V350Q390 400 330 400H170Q110 400 110 460V520H440" /><path className="route-ink" pathLength="1" d="M60 190H330Q390 190 390 250V350Q390 400 330 400H170Q110 400 110 460V520H440" /></svg>
          <div className="evidence-paper"><span><FileText />{t('art.yourWords')}</span><p>“{t('example.evidence')}”</p><div className="paper-lines"><i /><i /></div></div>
          <div className="evidence-token"><Quote /><strong>Python</strong><span>{t('art.sourceAttached')}</span></div>
          <div className="evidence-destination"><span>{t('art.requirements')}</span><ArrowUpRight /><strong>Python</strong></div>
          <div className="canvas-stages"><span>01</span><span>02</span><span>03</span><i /></div>
        </div></div>
        <div className="story-narrative">
          <article id="contribution" tabIndex={-1} className="story-stage" data-story-stage="0" aria-labelledby="contribution-title">
            <p className="stage-label"><span>01</span>{t('art.stage1')}</p><h3 id="contribution-title">{t('art.contributionHeading')}</h3><p className="project-name">{t('example.projectTitle')}</p>
            <div className="personal-source"><p className="source-label"><UserRound aria-hidden="true" />{t('example.contributionLabel')}</p><blockquote>{t('example.personalContribution')}</blockquote></div>
            <div className="team-source"><p className="source-label"><UsersRound aria-hidden="true" />{t('example.teamContributionLabel')}</p><p>“{t('example.teamContribution')}”</p></div>
          </article>
          <article id="suggestion" tabIndex={-1} className="story-stage" data-story-stage="1" aria-labelledby="suggestion-title">
            <p className="stage-label"><span>02</span>{t('art.stage2')}</p><h3 id="suggestion-title">{t('art.suggestionHeading')}</h3>
            <div className="suggestion-card"><div className="suggestion-top"><span className="region-label">{t('example.suggestionLabel')}</span><Quote aria-hidden="true" /></div><p className="skill-name">Python</p><p className="pending-status"><Clock3 aria-hidden="true" />{t('example.awaitingReview')}</p><div className="source-excerpt"><p className="region-label">{t('example.evidenceLabel')}</p><blockquote>{t('example.evidence')}</blockquote></div></div>
            <p className="attribution-note">{t('example.teammateNote')}</p><p className="story-disclosure">{t('art.noApproval')}</p>
          </article>
          <ExampleMatch />
        </div>
      </div>
    </section>
  )
}
