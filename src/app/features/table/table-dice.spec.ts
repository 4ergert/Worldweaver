import { TestBed } from '@angular/core/testing';
import { DiceRoll } from '../../core/gameplay/dice-roll.service';
import { DICE_HOLD_MS, TableDice } from './table-dice';

describe('TableDice', () => {
  const roll = (id: string): DiceRoll => ({
    id,
    playerName: 'Mira',
    sides: 20,
    value: 17,
  });

  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  function create() {
    const fixture = TestBed.createComponent(TableDice);
    fixture.componentRef.setInput('roll', undefined);
    fixture.detectChanges();
    return fixture;
  }

  it('blendet nur neue Würfe ein und fünf Sekunden nach der Landung wieder aus', () => {
    const fixture = create();
    const host = fixture.nativeElement as HTMLElement;
    fixture.componentRef.setInput('roll', roll('00000000-0000-4000-8000-000000000001'));
    fixture.detectChanges();
    expect(host.classList.contains('show')).toBe(false);

    fixture.componentRef.setInput('roll', roll('00000000-0000-4000-8000-000000000002'));
    fixture.detectChanges();
    expect(host.classList.contains('show')).toBe(true);

    // Der Würfel landet nach etwa zwei Sekunden und bleibt danach fünf Sekunden stehen
    vi.advanceTimersByTime(2500);
    fixture.detectChanges();
    expect(host.classList.contains('show')).toBe(true);
    vi.advanceTimersByTime(DICE_HOLD_MS + 500);
    fixture.detectChanges();
    expect(host.classList.contains('show')).toBe(false);
  });
});
