import { ArrowRight, ArrowLeft, PanelTop } from 'lucide-react'
import { Link } from 'react-router'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'

export function PlaceholderPage({ page }: { page: 'public' | 'preview' }) {
  const { t } = useTranslation()
  const Icon = page === 'public' ? ArrowRight : ArrowLeft
  return (
    <>
      <section className="page-intro" aria-labelledby="page-title">
        <p className="eyebrow"><span className="accent-rule" aria-hidden="true" />{t('step')}</p>
        <h1 id="page-title">{t(`${page}.heading`)}</h1>
        <p className="lead">{t(`${page}.description`)}</p>
        <Button asChild>
          <Link to={page === 'public' ? '/app' : '/'}>
            {t(`${page}.action`)}<Icon aria-hidden="true" />
          </Link>
        </Button>
      </section>
      <section className="foundation-section" aria-labelledby="foundation-title">
        <div className="section-heading">
          <span className="section-number" aria-hidden="true">01</span>
          <div>
            <h2 id="foundation-title">{t(`${page}.sectionTitle`)}</h2>
            <p>{t(`${page}.sectionDescription`)}</p>
          </div>
        </div>
        <div className="placeholder-card">
          <PanelTop size={32} strokeWidth={1.5} aria-hidden="true" />
          <h3>{t(`${page}.cardTitle`)}</h3>
          <p>{t(`${page}.cardDescription`)}</p>
          <p className="card-note">{t(`${page}.note`)}</p>
        </div>
      </section>
    </>
  )
}
