import { ChangeDetectionStrategy, Component, input, output, signal } from '@angular/core';

import { Banner } from '../banner/banner';
import { CopyButton } from '../copy-button/copy-button';

/**
 * Shows a newly issued API key once: warning, the key with a copy button, and an action that stays
 * disabled until the user confirms they saved it. Used after registering and after regenerating a key.
 */
@Component({
  selector: 'app-api-key-reveal',
  imports: [Banner, CopyButton],
  templateUrl: './api-key-reveal.html',
  styleUrl: './api-key-reveal.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ApiKeyReveal {
  readonly apiKey = input.required<string>();
  readonly actionLabel = input('Done');
  readonly done = output<void>();

  protected readonly saved = signal(false);
}
