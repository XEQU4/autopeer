import { Check, Clock3, FileText, GitCompareArrows, UserRoundCheck } from 'lucide-react'
import { useTranslation } from 'react-i18next'

/** Authored illustration only: each row is a separate, explicitly labeled state. */
export function HeroExample() {
  const { t } = useTranslation('landing')
  return <div className="hero-example" aria-label={t('sequence.label')}>
    <div className="example-masthead"><span>{t('example.label')}</span><span aria-hidden="true">AP / 01—04</span></div>
    <div className="example-sequence">
      <svg className="sequence-route" viewBox="0 0 24 100" preserveAspectRatio="none" fill="none" aria-hidden="true"><path className="sequence-track" d="M12 0V100" /><path className="sequence-ink" pathLength="1" d="M12 0V100" /></svg>
      <div className="sequence-row" data-motion-stage>
        <span className="sequence-number" aria-hidden="true">01</span>
        <p className="sequence-label"><FileText aria-hidden="true" />{t('example.contributionLabel')}</p>
        <blockquote>{t('example.personalContribution')}</blockquote>
      </div>
      <div className="sequence-row" data-motion-stage>
        <span className="sequence-number" aria-hidden="true">02</span>
        <div className="sequence-skill"><strong>Python</strong><span><Clock3 aria-hidden="true" />{t('example.awaitingReview')}</span></div>
        <p className="sequence-caption">{t('sequence.sourceLink')}</p>
      </div>
      <div className="sequence-row sequence-review" data-motion-stage>
        <span className="sequence-number" aria-hidden="true">03</span>
        <p className="sequence-label"><UserRoundCheck aria-hidden="true" />{t('sequence.reviewTitle')}</p>
        <p>{t('sequence.reviewBody')}</p>
      </div>
      <div className="sequence-row sequence-comparison" data-motion-stage>
        <span className="sequence-number" aria-hidden="true">04</span>
        <p className="sequence-label"><GitCompareArrows aria-hidden="true" />{t('sequence.comparisonTitle')}</p>
        <p className="sequence-caption">{t('match.testVacancy')}</p>
        <div className="sequence-match"><span>{t('match.jobTitle')}</span><span><Check aria-hidden="true" />{t('match.matchedTitle')}: Python</span></div>
      </div>
    </div>
    <p className="sequence-disclosure">{t('sequence.disclosure')}</p>
  </div>
}
