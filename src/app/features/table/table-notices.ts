import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

export interface TableNotice {
  key: string;
  title: string;
  text: string;
}

/** Einblendungen über dem Spielfeld: Hinweise der Spielleitung, Rätsel und Abschlusstext. */
@Component({
  selector: 'app-table-notices',
  templateUrl: './table-notices.html',
  styleUrl: './table-notices.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TableNotices {
  readonly notices = input.required<readonly TableNotice[]>();
  readonly dismissed = output<string>();
}
