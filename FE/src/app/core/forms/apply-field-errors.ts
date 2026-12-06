import { FormGroup } from '@angular/forms';

/**
 * Puts the API's validation messages (`400 { fields: { name: ["..."] } }`) onto the matching form controls
 * as a `server` error, and marks them touched so they show. Returns the messages that matched no control,
 * for the page to show in its general error box.
 */
export function applyFieldErrors(form: FormGroup, fields: Record<string, string[]> | undefined): string[] {
  const unmatched: string[] = [];

  for (const [field, messages] of Object.entries(fields ?? {})) {
    const control = form.get(field);
    if (control && messages.length > 0) {
      control.setErrors({ server: messages[0] });
      control.markAsTouched();
    } else {
      unmatched.push(...messages);
    }
  }

  return unmatched;
}
