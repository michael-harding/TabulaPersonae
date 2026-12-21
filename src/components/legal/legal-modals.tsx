import { Modal, ModalContent, ModalHeader, ModalTitle, ModalTrigger } from "@/components/ui/modal"
import { MUTED_TEXT_LINK } from "@/lib/utils"

import { PrivacyPolicyContent } from "./privacy-policy-content"
import { TermsOfUseContent } from "./terms-of-use-content"

const TRIGGER_CLASS = MUTED_TEXT_LINK
const BODY_CLASS = "space-y-6 text-sm text-foreground"

export function TermsOfUseModal() {
  return (
    <Modal>
      <ModalTrigger data-test="terms-link" class={TRIGGER_CLASS}>Terms of Use</ModalTrigger>
      <ModalContent data-test="terms-dialog" class="max-w-2xl">
        <ModalHeader>
          <ModalTitle>Terms of Use</ModalTitle>
        </ModalHeader>
        <div class={BODY_CLASS}>
          <TermsOfUseContent context="modal" />
        </div>
      </ModalContent>
    </Modal>
  )
}

export function PrivacyPolicyModal() {
  return (
    <Modal>
      <ModalTrigger data-test="privacy-link" class={TRIGGER_CLASS}>Privacy Policy</ModalTrigger>
      <ModalContent data-test="privacy-dialog" class="max-w-2xl">
        <ModalHeader>
          <ModalTitle>Privacy Policy</ModalTitle>
        </ModalHeader>
        <div class={BODY_CLASS}>
          <PrivacyPolicyContent context="modal" />
        </div>
      </ModalContent>
    </Modal>
  )
}
