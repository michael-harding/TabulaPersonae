import { ExternalLink } from "@/components/ui/external-link"
import { REPOSITORY_URL } from "@/lib/utils"

import { LegalSection, type LegalContext } from "./legal-section"

export function TermsOfUseContent(props: { context: LegalContext }) {
  return (
    <>
      <p class="text-muted-foreground">Effective date: December 11, 2026</p>

      <p>
        Welcome to TabulaPersonae ("the App"), operated by Michael Harding. By creating an account
        or using the App, you agree to these Terms of Use. If you do not agree, do not use the App.
      </p>

      <LegalSection context={props.context} title="1. Use of the App">
        <p>
          TabulaPersonae is a personal character management tool for tabletop roleplaying games. You
          may use the App for personal, non-commercial purposes. You are responsible for all activity
          under your account.
        </p>
      </LegalSection>

      <LegalSection context={props.context} title="2. Accounts">
        <p>
          You must provide a valid email address to register. You are responsible for maintaining the
          confidentiality of your password. We reserve the right to suspend or delete accounts that
          violate these terms.
        </p>
      </LegalSection>

      <LegalSection context={props.context} title="3. User Content">
        <p>
          You retain ownership of any character data you create. By using the App you grant us a
          limited license to store and display that data solely to provide the service to you and to
          the people you choose to share it with.
        </p>
        <p>
          "Your content" means everything you add to the App or share through it, including text,
          campaign entries, and images you link to. You are responsible for your content and for who
          you share it with.
        </p>
        <p>
          You may only use and share content that you own or have the right to use and share, such as
          artwork, images, and text from published games. Do not add or share content that infringes
          anyone's copyright, trademark, or other rights.
        </p>
      </LegalSection>

      <LegalSection context={props.context} title="4. Content Standards">
        <p>You may not create, link to, or share content that:</p>
        <ul class="list-disc list-inside space-y-1 text-muted-foreground">
          <li>Is illegal, or depicts or facilitates illegal activity in the real world</li>
          <li>Promotes, threatens, or incites real-world violence against any person or group</li>
          <li>
            Promotes hatred of, or harassment against, people based on race, ethnicity, national
            origin, religion, disability, sex, gender identity, sexual orientation, or similar
            characteristics
          </li>
          <li>Promotes, encourages, or instructs self-harm or suicide</li>
          <li>Is Explicit, as defined in section 5</li>
        </ul>
        <p>
          Violence, conflict, and villainy within a fictional game setting are a normal part of
          tabletop roleplaying and are not prohibited by this section, as long as the content stays
          within the limits for Mature content in section 5.
        </p>
      </LegalSection>

      <LegalSection context={props.context} title="5. Mature and Explicit Content">
        <p>
          <strong>Mature content is allowed.</strong> Mature content means the kind of themes found in
          R-rated fantasy, horror, and tabletop games, such as gore, horror, dark themes, and artistic
          or stylized nudity, including illustrated pin-up art of the kind common in tabletop games.
        </p>
        <p>
          <strong>Explicit content is not allowed.</strong> Explicit content means pornography, depictions
          or descriptions of sexually explicit acts, and photorealistic nudity, whether photographed,
          rendered, or generated.
        </p>
        <p>
          You must not share Mature content with, or make it available to, anyone under the age of
          majority where they live. Content of any kind that sexualizes minors is illegal and is
          never allowed, and will be reported to appropriate authorities.
        </p>
      </LegalSection>

      <LegalSection context={props.context} title="6. Prohibited Conduct">
        <p>You agree not to:</p>
        <ul class="list-disc list-inside space-y-1 text-muted-foreground">
          <li>Use the App for any unlawful purpose</li>
          <li>Attempt to gain unauthorized access to any part of the App</li>
          <li>Upload malicious code or content</li>
        </ul>
      </LegalSection>

      <LegalSection context={props.context} title="7. Enforcement">
        <p>
          We may remove or stop sharing any content that breaks these Terms, and may suspend or delete
          the accounts responsible, with or without notice. Content or activity that appears to be
          illegal may be reported to law enforcement or other appropriate authorities.
        </p>
      </LegalSection>

      <LegalSection context={props.context} title="8. Disclaimer of Warranties">
        <p>
          The App is provided "as is" without warranties of any kind. We do not guarantee
          uninterrupted access or that data will never be lost.
        </p>
      </LegalSection>

      <LegalSection context={props.context} title="9. Limitation of Liability">
        <p>
          To the maximum extent permitted by law, we are not liable for any indirect, incidental, or
          consequential damages arising from your use of the App.
        </p>
      </LegalSection>

      <LegalSection context={props.context} title="10. Changes to These Terms">
        <p>
          We may update these Terms from time to time. Continued use of the App after changes
          constitutes acceptance of the revised Terms.
        </p>
      </LegalSection>

      <LegalSection context={props.context} title="11. Contact">
        <p>
          Questions about these Terms can be sent by{" "}
          <ExternalLink href={`${REPOSITORY_URL}/issues`} data-test={`${props.context}-terms-of-use-contact-link`}>
            opening an issue on GitHub
          </ExternalLink>
          . Issues are public, so do not include your email address or other personal information in
          one.
        </p>
      </LegalSection>
    </>
  )
}
