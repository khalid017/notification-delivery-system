import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

/** "1–10 of 248" with Previous and Next. The parent owns the page number; this only reports clicks. */
@Component({
  selector: 'app-pager',
  template: `
    <nav aria-label="Pagination">
      <span class="range muted" aria-live="polite">{{ rangeText() }}</span>
      <button type="button" class="btn btn-secondary" [disabled]="!hasPrevious()" (click)="pageChange.emit(page() - 1)">
        Previous
      </button>
      <button type="button" class="btn btn-secondary" [disabled]="!hasNext()" (click)="pageChange.emit(page() + 1)">
        Next
      </button>
    </nav>
  `,
  styles: `
    nav {
      display: flex;
      align-items: center;
      gap: 8px;
    }

    .range {
      margin-right: 8px;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Pager {
  /** 1-based. */
  readonly page = input.required<number>();
  readonly pageSize = input.required<number>();
  readonly total = input.required<number>();
  readonly pageChange = output<number>();

  protected readonly rangeText = computed(() => {
    const total = this.total();
    if (total === 0) return '0 of 0';

    const first = (this.page() - 1) * this.pageSize() + 1;
    const last = Math.min(this.page() * this.pageSize(), total);
    return `${first}–${last} of ${total.toLocaleString('en-US')}`;
  });

  protected readonly hasPrevious = computed(() => this.page() > 1);
  protected readonly hasNext = computed(() => this.page() * this.pageSize() < this.total());
}
