import { createMemo, createSignal, type Accessor } from "solid-js"

import { isImageUrl } from "@/lib/character-images"
import { isHttpsUrl } from "@/lib/url-utils"
import { DISPLAY_NAME_MAX_LENGTH, normalizeProfileText } from "@/lib/user-profile-types"

export interface ValidationIssue {
  fieldId: string
  message: string
}

/** `whitespaceIsText` is for a field such as a password, where spaces are characters like any other. */
export function requiredText(
  fieldId: string,
  label: string,
  value: string | undefined,
  options: { whitespaceIsText?: boolean } = {},
): ValidationIssue | undefined {
  const filled = options.whitespaceIsText ? !!value : !!value?.trim()
  return filled ? undefined : { fieldId, message: `${label} is required` }
}

export function tooLong(fieldId: string, label: string, value: string, max: number): ValidationIssue | undefined {
  return value.trim().length > max ? { fieldId, message: `${label} must be ${max} characters or fewer` } : undefined
}

/** For an optional link: blank is fine. */
// undefined: the link is missing on data saved before the field existed
export function httpsUrl(fieldId: string, label: string, value: string | undefined): ValidationIssue | undefined {
  if (!value?.trim() || isHttpsUrl(value)) return undefined
  return { fieldId, message: `${label} must be a link starting with https://` }
}

/** For an optional link to an image hosted elsewhere: blank is fine. */
// undefined: the link is missing on a character saved before images existed
export function imageUrl(fieldId: string, label: string, value: string | undefined): ValidationIssue | undefined {
  return isImageUrl(value) ? undefined : httpsUrl(fieldId, label, value)
}

/** Optional: blank is fine. */
export function displayNameIssue(fieldId: string, value: string): ValidationIssue | undefined {
  if ((normalizeProfileText(value)?.length ?? 0) <= DISPLAY_NAME_MAX_LENGTH) return undefined
  return { fieldId, message: `Display Name must be ${DISPLAY_NAME_MAX_LENGTH} characters or fewer` }
}

export interface FormValidation {
  /** In field order. Empty until the first submit attempt, then live as the user edits. */
  issues: Accessor<ValidationIssue[]>
  error: (fieldId: string) => string | undefined
  errorId: (fieldId: string) => string
  /** Spread onto the control. Pass the control's own aria-describedby, if any, so that it is kept. */
  controlProps: (fieldId: string, describedBy?: string) => { "aria-invalid"?: "true"; "aria-describedby"?: string }
  attempts: Accessor<number>
  /** Whether the fields pass, whether or not their errors are showing yet. */
  valid: Accessor<boolean>
  /** Call on submit, and save only when it returns true. */
  validate: () => boolean
  /** For a form that is reloaded with new data. */
  reset: () => void
}

/**
 * Implements ACCESSIBILITY.md §11; pair it with FormErrorSummary and FieldError. `check` returns every issue
 * in the order the fields appear, and falsy entries are skipped.
 */
export function useFormValidation(check: () => (ValidationIssue | undefined | false | null)[]): FormValidation {
  const [attempts, setAttempts] = createSignal(0)
  const all = createMemo(() => check().filter((issue): issue is ValidationIssue => !!issue))
  const issues = createMemo(() => (attempts() > 0 ? all() : []))
  const errorId = (fieldId: string) => `${fieldId}-error`
  const error = (fieldId: string) => issues().find((issue) => issue.fieldId === fieldId)?.message

  return {
    issues,
    error,
    errorId,
    controlProps: (fieldId, describedBy) => {
      if (!error(fieldId)) return describedBy ? { "aria-describedby": describedBy } : {}
      return { "aria-invalid": "true", "aria-describedby": [describedBy, errorId(fieldId)].filter(Boolean).join(" ") }
    },
    attempts,
    valid: () => all().length === 0,
    validate: () => {
      setAttempts((n) => n + 1)
      return all().length === 0
    },
    reset: () => setAttempts(0),
  }
}
