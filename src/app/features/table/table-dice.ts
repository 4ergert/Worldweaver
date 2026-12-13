import {
  ChangeDetectionStrategy,
  Component,
  effect,
  input,
  OnDestroy,
  signal,
  untracked,
} from '@angular/core';
import { DiceRoll } from '../../core/gameplay/dice-roll.service';
import { D20Die } from '../character/dice/d20-die/d20-die';

// Wie lange der Würfel nach der Landung stehen bleibt
export const DICE_HOLD_MS = 5000;

/** Blendet jeden neuen Gruppenwurf mittig ein und fünf Sekunden nach der Landung wieder aus. */
@Component({
  selector: 'app-table-dice',
  imports: [D20Die],
  templateUrl: './table-dice.html',
  styleUrl: './table-dice.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[class.show]': 'visible()',
    '[attr.aria-hidden]': '!visible()',
    '(click)': 'hide()',
  },
})
export class TableDice implements OnDestroy {
  /** undefined, solange der Würfelstatus noch nicht geladen ist. */
  readonly roll = input<DiceRoll | null | undefined>(undefined);

  protected readonly visible = signal(false);
  protected readonly landed = signal(false);
  // undefined: noch kein Wurf gesehen; der Wurf beim Öffnen des Tisches wird nicht eingeblendet
  private lastId: string | null | undefined;
  private timer?: ReturnType<typeof setTimeout>;

  constructor() {
    effect(() => {
      const roll = this.roll();
      if (roll === undefined) return;
      untracked(() => {
        const first = this.lastId === undefined;
        const id = roll?.id ?? null;
        if (!first && id && id !== this.lastId) this.show();
        this.lastId = id;
      });
    });
  }

  private show(): void {
    clearTimeout(this.timer);
    this.landed.set(false);
    this.visible.set(true);
    // Falls die Landung nie gemeldet wird, verschwindet der Würfel trotzdem
    this.timer = setTimeout(() => this.visible.set(false), DICE_HOLD_MS * 3);
  }

  protected onLanded(id: string): void {
    if (id !== this.roll()?.id || !this.visible()) return;
    this.landed.set(true);
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.visible.set(false), DICE_HOLD_MS);
  }

  protected hide(): void {
    clearTimeout(this.timer);
    this.visible.set(false);
  }

  ngOnDestroy(): void {
    clearTimeout(this.timer);
  }
}
