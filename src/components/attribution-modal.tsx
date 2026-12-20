import {
  Modal,
  ModalContent,
  ModalDescription,
  ModalHeader,
  ModalTitle,
  ModalTrigger,
} from "@/components/ui/modal"
import { MUTED_TEXT_LINK } from "@/lib/utils"

const CC_BY_4_LEGAL_CODE = "https://creativecommons.org/licenses/by/4.0/legalcode"

/**
 * The URLs are longer than a phone-width line, so unlike INLINE_LINK_TARGET this may break anywhere. Being
 * one inline-block box, it pushes the text beside it aside rather than covering it. `trailing` punctuation
 * goes inside the box, or it would drop onto a line of its own.
 */
function ExternalLink(props: { href: string; trailing?: string }) {
  return (
    <a
      href={props.href}
      target="_blank"
      rel="noopener noreferrer"
      class="group inline-block min-h-11 py-3 text-primary [overflow-wrap:anywhere]"
    >
      <span class="underline underline-offset-4 group-hover:no-underline">{props.href}</span>{props.trailing}
    </a>
  )
}

/**
 * The app follows both editions of the rules, so it credits both System Reference Documents. CC BY 4.0
 * requires each statement word for word, and Wizards of the Coast asks for no other attribution beside them.
 * The font credit is a courtesy: the SIL Open Font License asks only that the licence go with the font, as
 * public/fonts/EagleLake-OFL.txt does.
 */
export function AttributionModal() {
  return (
    <Modal>
      <ModalTrigger data-test="attribution-link" class={MUTED_TEXT_LINK}>
        Attribution
      </ModalTrigger>
      <ModalContent data-test="attribution-dialog">
        <ModalHeader>
          <ModalTitle>Attribution</ModalTitle>
          <ModalDescription>
            TabulaPersonae uses material from these sources.
          </ModalDescription>
        </ModalHeader>

        <section class="space-y-1 text-sm">
          <h3 class="font-semibold">System Reference Document 5.2.1 <span class="font-normal text-muted-foreground">(2024 rules)</span></h3>
          <p data-test="attribution-srd-5-2-1">
            This work includes material from the System Reference Document 5.2.1 (“SRD 5.2.1”) by
            Wizards of the Coast LLC, available at{" "}
            <ExternalLink href="https://www.dndbeyond.com/srd" trailing="." /> The SRD 5.2.1 is
            licensed under the Creative Commons Attribution 4.0 International License, available
            at <ExternalLink href={CC_BY_4_LEGAL_CODE} trailing="." />
          </p>
        </section>

        <section class="space-y-1 text-sm">
          <h3 class="font-semibold">System Reference Document 5.1 <span class="font-normal text-muted-foreground">(2014 rules)</span></h3>
          <p data-test="attribution-srd-5-1">
            This work includes material taken from the System Reference Document 5.1 (“SRD 5.1”) by
            Wizards of the Coast LLC and available at{" "}
            <ExternalLink href="https://dnd.wizards.com/resources/systems-reference-document" trailing="." />{" "}
            The SRD 5.1 is licensed under the Creative Commons Attribution 4.0 International License
            available at <ExternalLink href={CC_BY_4_LEGAL_CODE} trailing="." />
          </p>
        </section>

        <section class="space-y-1 text-sm">
          <h3 class="font-semibold">Eagle Lake <span class="font-normal text-muted-foreground">(typeface)</span></h3>
          <p data-test="attribution-eagle-lake">
            The app’s name is set in Eagle Lake, designed by Brian J. Bonislawsky of Astigmatic. It
            is licensed under the SIL Open Font License, Version 1.1, available at{" "}
            <ExternalLink href="https://openfontlicense.org" trailing="." />
          </p>
        </section>

        <p class="text-sm text-muted-foreground">
          TabulaPersonae is an independent project, not affiliated with or endorsed by Wizards of the
          Coast.
        </p>
      </ModalContent>
    </Modal>
  )
}
