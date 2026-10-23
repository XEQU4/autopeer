import { FilePenLine, ListChecks, TextSearch } from 'lucide-react'
import { useTranslation } from 'react-i18next'

const steps = [
  { key: 'describe', number: '01', Icon: FilePenLine },
  { key: 'review', number: '02', Icon: ListChecks },
  { key: 'compare', number: '03', Icon: TextSearch },
] as const

export function ProcessSteps() {
  const { t } = useTranslation('landing')

  return (
    <section id="how-it-works" tabIndex={-1} className="landing-section process-section" aria-labelledby="process-title">
      <div className="section-heading-row">
        <p className="section-rail region-label">{t('process.eyebrow')}</p>
        <div className="section-heading-content"><h2 id="process-title" data-landing-enter>{t('process.heading')}</h2></div>
      </div>
      <ol className="process-steps">
        {steps.map(({ key, number, Icon }, index) => (
          <li key={key} className={`process-${key}`}>
            <div data-landing-enter data-landing-stagger={index}>
              <div className="step-marker" aria-hidden="true">
                <span>{number}</span>
                <Icon />
              </div>
              <h3>{t(`process.steps.${key}.title`)}</h3>
              <p>{t(`process.steps.${key}.body`)}</p>
            </div>
          </li>
        ))}
      </ol>
    </section>
  )
}
