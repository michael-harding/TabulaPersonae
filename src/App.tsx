import { lazy } from 'solid-js'
import { Router, Route } from '@solidjs/router'

import { AuthProvider } from './lib/auth-context'
import { EMAIL_ACTION_PATH } from './lib/email-actions'
import { TabConfigProvider } from './lib/tab-config-context'
import { UserProfileProvider } from './lib/user-profile-context'
import './lib/theme' // activate module-level createEffect for dark mode
import { Toaster } from './components/ui/toaster'
import Layout from './components/layout'

const Home = lazy(() => import('./routes/Home'))
const Auth = lazy(() => import('./routes/Auth'))
const AuthConfirm = lazy(() => import('./routes/AuthConfirm'))
const CharacterSheet = lazy(() => import('./routes/CharacterSheet'))
const TabSettings = lazy(() => import('./routes/TabSettings'))
const UserSettings = lazy(() => import('./routes/UserSettings'))
const SheetSettings = lazy(() => import('./routes/SheetSettings'))
const NotFound = lazy(() => import('./routes/NotFound'))
const Teapot = lazy(() => import('./routes/Teapot'))
const PublicCharacterSheet = lazy(() => import('./routes/PublicCharacterSheet'))
const PublicCampaignSheet = lazy(() => import('./routes/PublicCampaignSheet'))
const CampaignSheet = lazy(() => import('./routes/CampaignSheet'))
const CampaignSettings = lazy(() => import('./routes/CampaignSettings'))
const TermsOfUse = lazy(() => import('./routes/TermsOfUse'))
const PrivacyPolicy = lazy(() => import('./routes/PrivacyPolicy'))

export default function App() {
  return (
    <AuthProvider>
      <UserProfileProvider>
        <TabConfigProvider>
          <Router root={Layout}>
            <Route path="/" component={Home} />
            <Route path="/auth" component={Auth} />
            <Route path={EMAIL_ACTION_PATH} component={AuthConfirm} />
            <Route path="/character/:id" component={CharacterSheet} />
            <Route path="/character/:id/settings" component={SheetSettings} />
            <Route path="/settings/user" component={UserSettings} />
            <Route path="/settings/tabs" component={TabSettings} />
            <Route path="/share/:id" component={PublicCharacterSheet} />
            <Route path="/share/campaign/:id" component={PublicCampaignSheet} />
            <Route path="/campaign/:id" component={CampaignSheet} />
            <Route path="/campaign/:id/settings" component={CampaignSettings} />
            <Route path="/418" component={Teapot} />
            <Route path="/terms" component={TermsOfUse} />
            <Route path="/privacy" component={PrivacyPolicy} />
            <Route path="*" component={NotFound} />
          </Router>
          <Toaster />
        </TabConfigProvider>
      </UserProfileProvider>
    </AuthProvider>
  )
}
