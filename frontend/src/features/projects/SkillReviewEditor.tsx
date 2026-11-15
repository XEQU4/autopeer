import { useCallback, useRef, useState, type FormEvent, type ReactNode, type RefObject } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { selectLanguage } from '@/i18n'
import { ProjectDialog } from './ProjectDialog'
import type { Project } from './types'
import type { ReviewAction, ReviewTarget, ReviewValues } from './review-types'

export function SkillReviewEditor({ project, target, action, busy, blocked = false, error, onCancel, onSave, onSaved, saveStatus }: {
  project: Project; target: ReviewTarget; action: ReviewAction; busy: boolean; blocked?: boolean; error: ReactNode
  onCancel: () => void; onSaved: () => void; onSave: (values: ReviewValues) => Promise<boolean>
  saveStatus: RefObject<HTMLParagraphElement | null>
}) {
  const { t, i18n } = useTranslation(['review', 'extraction', 'projects', 'common'])
  const original = target.review ?? target.suggestion
  const focusReturn = useRef<HTMLElement | null>(null)
  const getFocusReturn = useCallback(() => focusReturn.current, [])
  const [values, setValues] = useState<ReviewValues>({
    canonical_skill: original?.canonical_skill ?? '', category: original?.category ?? '',
    usage_context: original?.usage_context ?? '', personal_use: target.review?.personal_use ?? '',
  })
  const categories = Object.keys(t('extraction:categories', { returnObjects: true }))
  const field = (name: keyof ReviewValues, value: string) => setValues(current => ({ ...current, [name]: value }))
  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!blocked && await onSave(action === 'manual' ? { ...values, usage_context: values.personal_use } : values)) {
      focusReturn.current = saveStatus.current
      onSaved()
    }
  }
  return <ProjectDialog title={t(action === 'manual' ? 'add' : action === 'revalidate' ? 'reviewSource' : 'edit')} onCancel={onCancel} busy={busy} focusReturn={getFocusReturn}>
    <div className="language-switcher" role="group" aria-label={t('common:language')}>
      {(['en', 'ru'] as const).map(language => <button key={language} type="button" lang={language} aria-pressed={i18n.resolvedLanguage === language} onClick={() => selectLanguage(language)}>{t(`common:languageNames.${language}`)}</button>)}
    </div>
    <p className="project-authored">{t('project', { title: project.title, version: project.version })}</p>
    {action === 'revalidate' && <section className="review-current-source"><h3>{t('currentSource')}</h3>
      <p className="project-authored">{project.summary}</p><p className="project-authored">{project.personal_role}</p>
      <p className="project-authored">{project.personal_contribution || t('projects:notAdded')}</p><p>{t('revalidateHelp')}</p>
    </section>}
    <form className="project-form project-dialog-form" onSubmit={event => void submit(event)}>
      <div className="account-field"><label htmlFor="review-name">{t('fields.name')}</label><input id="review-name" required maxLength={120} value={values.canonical_skill} disabled={busy} onChange={event => field('canonical_skill', event.target.value)} /></div>
      <div className="account-field"><label htmlFor="review-category">{t('fields.category')}</label><select id="review-category" required value={values.category} disabled={busy} onChange={event => field('category', event.target.value)}><option value="">{t('selectCategory')}</option>{categories.map(category => <option key={category} value={category}>{t(`extraction:categories.${category}`)}</option>)}</select></div>
      {action !== 'manual' && <div className="account-field"><label htmlFor="review-context">{t('fields.context')}</label><textarea id="review-context" required maxLength={600} value={values.usage_context} disabled={busy} onChange={event => field('usage_context', event.target.value)} /></div>}
      <div className="account-field"><label htmlFor="review-personal">{t('fields.personal')}</label><textarea id="review-personal" required maxLength={600} aria-describedby="review-personal-help" value={values.personal_use} disabled={busy} onChange={event => field('personal_use', event.target.value)} /><p id="review-personal-help" className="project-hint">{t(action === 'manual' || target.review?.origin === 'manual' ? 'manualHelp' : 'correctionHelp')}</p></div>
      {original && target.run && <div className="review-original"><p>{t('originalQuote')}</p><blockquote>{target.suggestion?.source_excerpt ?? target.review?.original_suggestion?.source_excerpt}</blockquote></div>}
      {error}
      <div className="form-actions"><Button type="button" variant="outline" data-dialog-cancel disabled={busy} onClick={onCancel}>{t('cancel')}</Button><Button disabled={busy || blocked}>{t(busy ? 'saving' : action === 'manual' ? 'addConfirm' : 'saveConfirm')}</Button></div>
    </form>
  </ProjectDialog>
}
