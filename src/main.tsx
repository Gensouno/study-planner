import { desktop } from './platform/desktop'
import { applyDisplay, loadDisplay } from './lib/display'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { registerSW } from 'virtual:pwa-register'
import App from './App'
import { localTables } from './lib/use-local-plan-api'
import { TableBoundary } from './components/TableBoundary'
import { AppProvider } from './AppContext'
import { AnalyticsObserver } from './components/AnalyticsObserver'
import { AnalyticsExtensions } from './components/AnalyticsExtensions'
import { DataResetCompatibilityGuard } from './components/DataResetCompatibilityGuard'
import { EmailVerificationBanner } from './components/EmailVerificationBanner'
import { FeedbackNotificationObserver } from './components/FeedbackNotificationObserver'
import { PwaInstallPrompt } from './components/PwaInstallGuide'
import { TutorialRuntimeGuard } from './components/TutorialRuntimeGuard'
import { initializeAnalytics, installVisitLogRetry, recordPageVisit } from './lib/analytics'
import { announcePwaUpdate, configurePwaUpdater } from './lib/pwa-update'
import { AppErrorBoundary } from './components/AppErrorBoundary'
import './analytics.css'
import './feedback-admin.css'

applyDisplay(loadDisplay())
if (desktop) document.documentElement.classList.add('mac-window')

if (!localTables) {
  const updateServiceWorker = registerSW({ immediate: true, onNeedRefresh: announcePwaUpdate })
  configurePwaUpdater(updateServiceWorker)
  initializeAnalytics()
  installVisitLogRetry()
}

const app = <>
  <TutorialRuntimeGuard />
  {!localTables && <AnalyticsObserver />}
  {!localTables && <AnalyticsExtensions />}
  <DataResetCompatibilityGuard />
  <EmailVerificationBanner />
  <FeedbackNotificationObserver />
  <App />
</>

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AppErrorBoundary>
      {!localTables && <PwaInstallPrompt />}
      <AppProvider>
        {localTables ? <TableBoundary>{app}</TableBoundary> : app}
      </AppProvider>
    </AppErrorBoundary>
  </StrictMode>
)

if (!localTables) globalThis.setTimeout(() => { void recordPageVisit() }, 700)
