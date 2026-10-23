import { BriefcaseBusiness, Check, CircleHelp, Minus } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { landingSample } from '../sample'

export function ExampleMatch() {
  const { t, i18n } = useTranslation('landing')
  const sampleDate = new Intl.DateTimeFormat(i18n.resolvedLanguage, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${landingSample.createdOn}T00:00:00Z`))
  return (
    <article id="example-match" tabIndex={-1} className="story-stage match-stage" data-story-stage="2" aria-labelledby="match-title">
      <p className="stage-label"><span>03</span>{t('art.stage3')}</p><h3 id="match-title">{t('art.matchHeading')}</h3><p className="confirmation-context">{t('art.afterConfirmation')}</p>
      <div className="sample-job">
        <header className="sample-job-header"><p className="sample-label">{t('match.testVacancy')}</p><div className="job-title-row"><h4>{t('match.jobTitle')}</h4><BriefcaseBusiness aria-hidden="true" /></div><p>{t('match.employer')} · {t('match.location')}</p><time dateTime={landingSample.createdOn}>{t('match.sampleCreated', { date: sampleDate })}</time></header>
        <div className="comparison-row"><Check aria-hidden="true" /><div><p className="comparison-label">{t('match.matchedTitle')}</p><strong>Python</strong><p>{t('match.projectSource')}</p></div></div>
        <div className="comparison-row"><Minus aria-hidden="true" /><div><p className="comparison-label">{t('match.missingTitle')}</p><strong>SQL</strong></div></div>
        <div className="comparison-row"><CircleHelp aria-hidden="true" /><div><p className="comparison-label">{t('match.separateTitle')}</p><p>{t('match.englishRequirement')} · {t('match.officeRequirement')}</p></div></div>
      </div><p className="missing-evidence-note">{t('match.notFoundExplanation')}</p>
    </article>
  )
}

