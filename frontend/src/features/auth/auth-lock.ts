import { ApiError } from '@/lib/api'

// Hold the lock until request and response handling finish or fail.
// Browser-managed locks are shared by tabs of the same origin and need no
// passwords, tokens or other state in browser storage.
export async function withAuthLock<T>(operation: () => Promise<T>): Promise<T> {
  let acquired = false
  try {
    if (!navigator.locks || typeof navigator.locks.request !== 'function') {
      throw new ApiError('auth_lock_unavailable')
    }
    return await navigator.locks.request('autopeer-auth-session', { ifAvailable: true }, async lock => {
      if (!lock) throw new ApiError('auth_in_progress')
      acquired = true
      return operation()
    })
  } catch (failure) {
    // Preserve the actual API error after lock acquisition. Only failures to
    // use Web Locks itself become a lock-unavailable error.
    if (acquired || failure instanceof ApiError && failure.code === 'auth_in_progress') throw failure
    throw new ApiError('auth_lock_unavailable')
  }
}
