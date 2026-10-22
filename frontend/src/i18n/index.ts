import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import en from '@/locales/en/common.json'
import ru from '@/locales/ru/common.json'
import enLanding from '@/locales/en/landing.json'
import ruLanding from '@/locales/ru/landing.json'
import enAccount from '@/locales/en/account.json'
import ruAccount from '@/locales/ru/account.json'
import enProjects from '@/locales/en/projects.json'
import ruProjects from '@/locales/ru/projects.json'
import enExtraction from '@/locales/en/extraction.json'
import ruExtraction from '@/locales/ru/extraction.json'
import enReview from '@/locales/en/review.json'
import ruReview from '@/locales/ru/review.json'
import enJobs from '@/locales/en/jobs.json'
import ruJobs from '@/locales/ru/jobs.json'

const storageKey = 'autopeer.locale'

function savedLanguage(): 'en' | 'ru' {
  try {
    return localStorage.getItem(storageKey) === 'ru' ? 'ru' : 'en'
  } catch {
    return 'en'
  }
}

await i18n.use(initReactI18next).init({
  resources: {
    en: { common: en, landing: enLanding, account: enAccount, projects: enProjects, extraction: enExtraction, review: enReview, jobs: enJobs },
    ru: { common: ru, landing: ruLanding, account: ruAccount, projects: ruProjects, extraction: ruExtraction, review: ruReview, jobs: ruJobs },
  },
  lng: savedLanguage(),
  fallbackLng: 'en',
  supportedLngs: ['en', 'ru'],
  defaultNS: 'common',
  interpolation: { escapeValue: false },
})

export function selectLanguage(language: 'en' | 'ru') {
  void i18n.changeLanguage(language)
  try {
    localStorage.setItem(storageKey, language)
  } catch {
    // The UI remains usable when the browser disallows persistence.
  }
}

export default i18n
