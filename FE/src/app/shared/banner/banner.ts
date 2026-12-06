import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

export type BannerKind = 'success' | 'warning' | 'danger';

/** A coloured message box. The message is projected: `<app-banner kind="danger">Text</app-banner>`. */
@Component({
  selector: 'app-banner',
  templateUrl: './banner.html',
  styleUrl: './banner.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[class]': 'kind()',
    // Warnings and errors are announced at once by screen readers; success politely.
    '[attr.role]': 'role()',
  },
})
export class Banner {
  readonly kind = input<BannerKind>('success');
  readonly dismissible = input(false);
  readonly dismissed = output<void>();

  protected readonly role = computed(() => (this.kind() === 'success' ? 'status' : 'alert'));
}
