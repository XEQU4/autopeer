import { ArrowLeft } from 'lucide-react'
import { Link } from 'react-router'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'

export function NotFoundPage() {
  const { t } = useTranslation()
  return (
    <section className="page-intro" aria-labelledby="page-title">
      <p className="eyebrow">{t('notFound.eyebrow')}</p>
      <h1 id="page-title">{t('notFound.heading')}</h1>
      <p className="lead">{t('notFound.description')}</p>
      <Button asChild><Link to="/"><ArrowLeft aria-hidden="true" />{t('notFound.action')}</Link></Button>
    </section>
  )
}
