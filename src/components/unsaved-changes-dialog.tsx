import { Button } from "@/components/ui/button"
import { Modal, ModalContent, ModalDescription, ModalFooter, ModalHeader, ModalTitle } from "@/components/ui/modal"
import { useUnsavedChanges } from "@/lib/unsaved-changes-context"

/**
 * Asks what to do with the unsaved changes in the tab's modules before the player leaves the tab
 * or starts something that changes the character (a rest, a level up). Closing it any other way
 * (Escape, the close button, clicking outside) is Cancel: nothing is lost, and the player stays put.
 */
export function UnsavedChangesDialog() {
  const guard = useUnsavedChanges()

  return (
    <Modal open={guard.isAsking()} onOpenChange={(open) => { if (!open) guard.answer("cancel") }}>
      <ModalContent
        data-sem="unsaved-changes-dialog"
        data-test="unsaved-changes-dialog"
        class="max-w-md"
        onCloseAutoFocus={guard.finish}
      >
        <ModalHeader>
          <ModalTitle>Unsaved Changes</ModalTitle>
          <ModalDescription>
            You have changes on this tab that haven't been saved. Save them, or discard them, before you go on?
          </ModalDescription>
        </ModalHeader>
        <ModalFooter>
          <Button data-test="unsaved-changes-cancel" variant="outline" onClick={() => guard.answer("cancel")}>Cancel</Button>
          <Button data-test="unsaved-changes-discard" variant="outline" onClick={() => guard.answer("discard")}>Discard Changes</Button>
          <Button data-test="unsaved-changes-save" onClick={() => guard.answer("save")}>Save Changes</Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  )
}
