import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Bookmark, BookmarkCheck } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/app/auth-context'
import { api, ApiError } from '@/lib/api'
import { SessionRecovery } from '@/features/projects/SessionRecovery'

export function SaveJobButton({ jobId, title, saved, expired = false, explicitRemove = false, onChange }: {
  jobId: string; title: string; saved: boolean; expired?: boolean; explicitRemove?: boolean; onChange: (saved: boolean, restoreFocus: boolean) => void
}) {
  const { t } = useTranslation('jobs')
  const { user } = useAuth()
  const [pending, setPending] = useState<boolean | null>(null)
  const [failure, setFailure] = useState<{ code: string; target: boolean } | null>(null)
  const [message, setMessage] = useState<boolean | null>(null)
  const [recovery, setRecovery] = useState(false)
  const busy = useRef(false)
  const control = useRef<HTMLDivElement>(null)
  async function change(target: boolean) {
    if (busy.current || !user || failure?.code === 'account_changed') return
    const hadFocus = control.current?.contains(document.activeElement) ?? false
    busy.current = true; setPending(target); setFailure(null); setMessage(null)
    try {
      await api(`/me/saved-jobs/${encodeURIComponent(jobId)}`, { method: target ? 'PUT' : 'DELETE', redirectOnUnauthorized: false, expectedOwnerId: user.id })
      // Disabling a focused button can move focus to body before the response arrives.
      // Keep that intent, but don't steal focus if the user moved to another control.
      const restoreFocus = hadFocus && (document.activeElement === document.body || !!control.current?.contains(document.activeElement))
      onChange(target, restoreFocus)
      setMessage(target)
    } catch (error) {
      const code = error instanceof ApiError ? error.code : 'service_unavailable'
      setFailure({ code, target })
      if (code === 'unauthenticated') setRecovery(true)
    } finally { busy.current = false; setPending(null) }
  }
  const Icon = saved ? BookmarkCheck : Bookmark
  return <div className="job-bookmark" ref={control}>
    <Button type="button" variant="outline" data-bookmark-control aria-pressed={saved}
      aria-label={t(pending !== null ? pending ? 'bookmarks.saving' : 'bookmarks.removing' : saved ? 'bookmarks.removeLabel' : 'bookmarks.saveLabel', { title })}
      disabled={pending !== null || !user || failure?.code === 'account_changed' || (!saved && expired)} onClick={() => void change(!saved)}>
      <Icon aria-hidden="true" />{t(pending !== null ? pending ? 'bookmarks.saving' : 'bookmarks.removing' : saved ? explicitRemove ? 'bookmarks.remove' : 'bookmarks.saved' : 'bookmarks.save')}
    </Button>
    {!saved && expired && <p className="jobs-muted">{t('bookmarks.expired')}</p>}
    {message !== null && <p className="sr-only" role="status">{t(message ? 'bookmarks.added' : 'bookmarks.removed', { title })}</p>}
    {failure && <div className="job-bookmark-error"><p role="alert">{t(`bookmarks.errors.${failure.code}`, { defaultValue: t('bookmarks.errors.request_failed') })}</p>
      <Button type="button" variant="outline" disabled={pending !== null} onClick={() => {
        if (failure.code === 'account_changed') window.location.reload()
        else if (failure.code === 'unauthenticated') setRecovery(true)
        else void change(failure.target)
      }}>{t(failure.code === 'account_changed' ? 'bookmarks.reload' : failure.code === 'unauthenticated' ? 'bookmarks.signIn' : 'retry')}</Button>
    </div>}
    {recovery && <SessionRecovery onClose={() => setRecovery(false)} onRecovered={() => setFailure(null)} />}
  </div>
}
