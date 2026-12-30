import { ExternalLink } from "@/components/ui/external-link"
import { REPOSITORY_URL } from "@/lib/utils"

import { LegalSection, type LegalContext } from "./legal-section"

export function PrivacyPolicyContent(props: { context: LegalContext }) {
  return (
    <>
      <p class="text-muted-foreground">Effective date: December 28, 2026</p>

      <p>
        This Privacy Policy explains how Michael Harding ("I", "me"), operating TabulaPersonae ("the
        App"), collects, uses, and protects information when you use the service.
      </p>

      <LegalSection context={props.context} title="1. Using Without an Account">
        <p>
          If you choose "Continue without account," no personal information is transmitted to our
          servers. All character data is stored exclusively in your browser's local storage and never
          leaves your device. However, standard server-side infrastructure logs (such as IP addresses
          and request timestamps) may still be recorded by the hosting provider as part of normal
          network operations.
        </p>
      </LegalSection>

      <LegalSection context={props.context} title="2. Information Collected for Account Holders">
        <ul class="list-disc list-inside space-y-1 text-muted-foreground">
          <li>
            <strong>Account information:</strong> your email address, used for authentication via
            Firebase Authentication. If you sign in with Google, Firebase Authentication also keeps
            the name and profile picture that Google provides with your Google account. The App
            doesn't show them to anyone or copy them into your profile.
          </li>
          <li>
            <strong>Personal information:</strong> any other information about yourself that you
            choose to provide, stored in Firebase Firestore. Some of it may be visible to other users
            of the App, as the App indicates where you provide it.
          </li>
          <li>
            <strong>User content:</strong> the content you create or add in the App, stored in
            Firebase Firestore. Content you share is visible to the users you share it with.
          </li>
          <li>
            <strong>Server logs:</strong> standard logs such as request timestamps and IP addresses,
            collected automatically by Firebase and Netlify infrastructures.
          </li>
        </ul>
      </LegalSection>

      <LegalSection context={props.context} title="3. Analytics">
        <p>
          The App may use third-party analytics software (such as Google Analytics or Cloudflare
          Analytics) to collect anonymous, aggregated usage data — for example, page views and
          general traffic patterns. Any such data does not identify you personally. If analytics are
          added or changed, this policy will be updated with details of what is collected and by
          whom.
        </p>
      </LegalSection>

      <LegalSection context={props.context} title="4. Content Moderation">
        <p>
          The App may use automated tools, including AI-based moderation services, to check content
          that is stored or shared through the App for material that breaks the Terms of Use. Such
          tools may be run by a third-party provider, which would process the content it checks for
          that purpose only. Content flagged by these tools may also be reviewed by a person. If
          moderation tools are added or changed, this policy will be updated with details of what is
          checked and by whom.
        </p>
      </LegalSection>

      <LegalSection context={props.context} title="5. How Your Information Is Used">
        <p>Information is used solely to:</p>
        <ul class="list-disc list-inside space-y-1 text-muted-foreground">
          <li>Provide, maintain, and improve the App</li>
          <li>Authenticate you and sync your data across devices</li>
          <li>Send emails to verify your email address, and to reset your password when requested</li>
          <li>Understand aggregate usage patterns to improve the service</li>
          <li>Enforce the Terms of Use</li>
        </ul>
        <p>Personal information is not sold, rented, or shared with third parties for marketing purposes.</p>
        <p>
          If content or activity appears to be illegal, the content and related account information
          may be shared with law enforcement or other appropriate authorities, and information may
          also be disclosed when required by law.
        </p>
      </LegalSection>

      <LegalSection context={props.context} title="6. Data Storage">
        <p>
          Account data is stored using Google Firebase services, governed by Google's privacy
          practices. Users who choose "Continue without account" store data locally on their device
          only.
        </p>
      </LegalSection>

      <LegalSection context={props.context} title="7. Data Retention">
        <p>
          We retain your data for as long as your account exists. You can delete your account at any
          time from within the App. Doing so permanently deletes your personal information and the
          content you created, including content you shared that you own, and removes you and your
          content from what others have shared with you. It cannot be undone.
        </p>
      </LegalSection>

      <LegalSection context={props.context} title="8. Security">
        <p>
          We implement reasonable technical measures to protect your data. However, no transmission
          over the internet is completely secure, and we cannot guarantee absolute security.
        </p>
      </LegalSection>

      <LegalSection context={props.context} title="9. Children's Privacy">
        <p>
          The App is not directed to children under 13. We do not knowingly collect personal
          information from children under 13.
        </p>
      </LegalSection>

      <LegalSection context={props.context} title="10. Changes to This Policy">
        <p>
          We may update this Privacy Policy from time to time. We will notify you of significant
          changes by updating the effective date above.
        </p>
      </LegalSection>

      <LegalSection context={props.context} title="11. Contact">
        <p>
          If you have questions about this Privacy Policy, please contact Michael Harding by{" "}
          <ExternalLink href={`${REPOSITORY_URL}/issues`} data-test={`${props.context}-privacy-policy-contact-link`}>
            opening an issue on GitHub
          </ExternalLink>
          . Issues are public, so do not include your email address or other personal information in
          one.
        </p>
      </LegalSection>
    </>
  )
}
