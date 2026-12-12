import { ValidationErrors } from '@angular/forms';

/**
 * The one message to show under a field, the first that applies. A `server` error wins: it is the API's own
 * wording (set by applyFieldErrors). `requiredText` is per field, e.g. "Enter your email.".
 */
export function fieldErrorMessage(errors: ValidationErrors | null, requiredText: string): string {
  if (!errors) return '';
  if (errors['server']) return errors['server'] as string;
  if (errors['required']) return requiredText;
  if (errors['email']) return 'Enter a valid email address.';
  if (errors['minlength']) {
    return `Use at least ${(errors['minlength'] as { requiredLength: number }).requiredLength} characters.`;
  }
  if (errors['maxlength']) {
    return `Use at most ${(errors['maxlength'] as { requiredLength: number }).requiredLength.toLocaleString('en-US')} characters.`;
  }
  return '';
}
