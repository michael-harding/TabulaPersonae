import { A } from "@solidjs/router"

import { ExternalLink } from "@/components/ui/external-link"
import { INLINE_LINK_TARGET, REPOSITORY_URL } from "@/lib/utils"

export default function TermsOfUse() {
  return (
    <div data-sem="terms-of-use-route" class="max-w-2xl mx-auto px-4 py-8 space-y-6 text-sm text-foreground">
      <div>
        <A href="/auth" class={`${INLINE_LINK_TARGET} text-primary hover:underline text-xs`} data-test="back-to-auth-link">&larr; Back</A>
      </div>
      <h1 class="text-2xl font-bold">Terms of Use</h1>
      <p class="text-muted-foreground">Effective date: December 11, 2026</p>

      <p>
        Welcome to TabulaPersonae ("the App"), operated by Michael Harding. By creating an account
        or using the App, you agree to these Terms of Use. If you do not agree, do not use the App.
      </p>

      <section class="space-y-2">
        <h2 class="font-semibold text-base">1. Use of the App</h2>
        <p>
          TabulaPersonae is a personal character management tool for tabletop roleplaying games. You
          may use the App for personal, non-commercial purposes. You are responsible for all activity
          under your account.
        </p>
      </section>

      <section class="space-y-2">
        <h2 class="font-semibold text-base">2. Accounts</h2>
        <p>
          You must provide a valid email address to register. You are responsible for maintaining the
          confidentiality of your password. We reserve the right to suspend or delete accounts that
          violate these terms.
        </p>
      </section>

      <section class="space-y-2">
        <h2 class="font-semibold text-base">3. User Content</h2>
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
      </section>

      <section class="space-y-2">
        <h2 class="font-semibold text-base">4. Content Standards</h2>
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
      </section>

      <section class="space-y-2">
        <h2 class="font-semibold text-base">5. Mature and Explicit Content</h2>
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
      </section>

      <section class="space-y-2">
        <h2 class="font-semibold text-base">6. Prohibited Conduct</h2>
        <p>You agree not to:</p>
        <ul class="list-disc list-inside space-y-1 text-muted-foreground">
          <li>Use the App for any unlawful purpose</li>
          <li>Attempt to gain unauthorized access to any part of the App</li>
          <li>Upload malicious code or content</li>
        </ul>
      </section>

      <section class="space-y-2">
        <h2 class="font-semibold text-base">7. Enforcement</h2>
        <p>
          We may remove or stop sharing any content that breaks these Terms, and may suspend or delete
          the accounts responsible, with or without notice. Content or activity that appears to be
          illegal may be reported to law enforcement or other appropriate authorities.
        </p>
      </section>

      <section class="space-y-2">
        <h2 class="font-semibold text-base">8. Disclaimer of Warranties</h2>
        <p>
          The App is provided "as is" without warranties of any kind. We do not guarantee
          uninterrupted access or that data will never be lost.
        </p>
      </section>

      <section class="space-y-2">
        <h2 class="font-semibold text-base">9. Limitation of Liability</h2>
        <p>
          To the maximum extent permitted by law, we are not liable for any indirect, incidental, or
          consequential damages arising from your use of the App.
        </p>
      </section>

      <section class="space-y-2">
        <h2 class="font-semibold text-base">10. Changes to These Terms</h2>
        <p>
          We may update these Terms from time to time. Continued use of the App after changes
          constitutes acceptance of the revised Terms.
        </p>
      </section>

      <section class="space-y-2">
        <h2 class="font-semibold text-base">11. Contact</h2>
        <p>
          Questions about these Terms can be sent by{" "}
          <ExternalLink href={`${REPOSITORY_URL}/issues`} data-test="contact-issues-link">
            opening an issue on GitHub
          </ExternalLink>
          . Issues are public, so do not include your email address or other personal information in
          one.
        </p>
      </section>
    </div>
  )
}
