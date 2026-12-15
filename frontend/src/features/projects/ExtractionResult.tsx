import { Link } from 'react-router'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Clock3, MessageCircleQuestion } from 'lucide-react'
import type { ExtractionRun, Suggestion } from './extraction-types'
import { savedDate } from './types'

export function ExtractionResult({ run, renderSuggestion, historical = false, compact = false }: { run: ExtractionRun; renderSuggestion?: (suggestion: Suggestion, run: ExtractionRun) => ReactNode; historical?: boolean; compact?: boolean }) {
  const { t, i18n } = useTranslation(['extraction', 'projects', 'review'])
  return <article className="extraction-run" aria-labelledby={compact ? undefined : `run-${run.id}`} aria-label={compact ? t('runTitle', { version: run.project_version }) : undefined}>
    {!compact && <header className="extraction-run-heading"><h3 id={`run-${run.id}`}>{t('runTitle', { version: run.project_version })}</h3><p className="project-hint">{savedDate(run.created_at, i18n.resolvedLanguage ?? 'en')} · {t(`languages.${run.output_language}`)}</p></header>}
    {!compact && run.provider === 'fixture' && <p className="extraction-disclosure">{t('fixture')}</p>}
    {historical && <p className="project-hint">{t('review:historical')}</p>}
    {run.stale && <div className="extraction-stale"><p>{t('stale')}</p><button type="button" className="project-text-link" onClick={() => window.location.reload()}>{t('refreshProject')}</button></div>}
    {run.status === 'processing' && <p role="status" className="extraction-status"><Clock3 aria-hidden="true" />{t('processing')}</p>}
    {run.status === 'failed' && <p role="alert" className="field-error">{t(`errors.${run.error_code}`, { defaultValue: t('errors.request_failed') })}</p>}
    {run.status === 'succeeded' && <>
      {run.suggestions.length === 0 && <p>{t('empty')}</p>}
      {run.questions.length > 0 && <section className="extraction-questions"><h4><MessageCircleQuestion aria-hidden="true" />{t('questions')}</h4><p className="project-hint">{t('review:optionalQuestions')}</p><ul>{run.questions.map((question, index) => <li key={index}>{question}</li>)}</ul>{!historical && <Link className="project-text-link" to={`/app/projects/${run.project_id}/edit`}>{t('editForDetails')}</Link>}</section>}
      <div className="suggestion-list">{run.suggestions.map(suggestion => renderSuggestion ? renderSuggestion(suggestion, run) : <article className="suggestion-card" key={suggestion.id}>
        <header><h4>{suggestion.canonical_skill}</h4><p className="project-hint">{t(`categories.${suggestion.category}`)}</p></header>
        <p className="extraction-status"><Clock3 aria-hidden="true" />{t(historical ? 'review:historicalSuggestion' : 'pendingReview')}</p>
        <p className="project-authored">{suggestion.usage_context}</p>
        <div><p className="suggestion-source-label">{t('source')}</p><blockquote>{suggestion.source_excerpt}</blockquote></div>
        <p className="project-hint">{suggestion.confidence_note}</p>
      </article>)}</div>
    </>}
    <details className="extraction-snapshot"><summary>{t('review:analysisDetails')}</summary>{compact && <header className="extraction-run-heading"><h3 id={`run-${run.id}`}>{t('runTitle', { version: run.project_version })}</h3><p className="project-hint">{savedDate(run.created_at, i18n.resolvedLanguage ?? 'en')} · {t(`languages.${run.output_language}`)}</p>{run.provider === 'fixture' && <p className="extraction-disclosure">{t('fixture')}</p>}</header>}<p className="project-hint">{run.provider} · {run.model ?? run.requested_model} · {run.prompt_version}</p><p className="project-hint">{t('review:runId')}: {run.id}</p><h4>{t('snapshot', { version: run.project_version })}</h4><dl>{(['title', 'summary', 'personal_role', 'personal_contribution'] as const).map(field => <div key={field}><dt>{t(`projects:fields.${field}`)}</dt><dd className="project-authored">{run.input_snapshot[field] || t('projects:notAdded')}</dd></div>)}</dl></details>
  </article>
}
