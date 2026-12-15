import { ArrowDown, Check, Clock3, FileText, UserRoundCheck } from 'lucide-react'
import { useTranslation } from 'react-i18next'

/** Authored illustration only: each row is a separate, explicitly labeled state. */
export function HeroExample() {
  const { t } = useTranslation('landing')
  return <div className="hero-example" aria-label={t('sequence.label')}>
    <div className="example-masthead"><span>{t('example.label')}</span><FileText aria-hidden="true" /></div>
    <div className="example-contribution">
      <p>{t('example.contributionLabel')}</p>
      <blockquote>“{t('example.personalContribution')}”</blockquote>
    </div>
    <div className="example-connection" aria-hidden="true"><ArrowDown /></div>
    <div className="example-suggestion">
      <div><p>{t('example.suggestionLabel')}</p><strong>Python</strong></div>
      <span><Clock3 aria-hidden="true" />{t('example.awaitingReview')}</span>
    </div>
    <div className="example-review"><UserRoundCheck aria-hidden="true" /><p>{t('sequence.reviewBody')}</p></div>
    <div className="example-match"><Check aria-hidden="true" /><div><p>{t('sequence.comparisonTitle')}</p><span>{t('match.testVacancy')} · {t('match.matchedTitle')}: Python</span></div></div>
    <p className="sequence-disclosure">{t('sequence.disclosure')}</p>
  </div>
}
