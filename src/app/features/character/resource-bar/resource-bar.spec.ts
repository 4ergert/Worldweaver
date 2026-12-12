import { TestBed } from '@angular/core/testing';
import { ResourceBar } from './resource-bar';

describe('ResourceBar', () => {
  function create(inputs: Record<string, unknown>) {
    const fixture = TestBed.createComponent(ResourceBar);
    for (const [name, value] of Object.entries(inputs)) fixture.componentRef.setInput(name, value);
    fixture.detectChanges();
    const bar: HTMLElement = fixture.nativeElement.querySelector('.bar');
    return { text: fixture.nativeElement.textContent as string, bar };
  }

  it('füllt den Balken anteilig und begrenzt ihn auf 0 bis 100 %', () => {
    expect(create({ label: 'Lebenspunkte', current: 14, max: 20 }).bar.style.getPropertyValue('--p')).toBe('0.7');
    expect(create({ label: 'Lebenspunkte', current: 30, max: 20 }).bar.style.getPropertyValue('--p')).toBe('1');
    expect(create({ label: 'Lebenspunkte', current: 0, max: 20 }).bar.style.getPropertyValue('--p')).toBe('0');
  });

  it('zeigt fehlende Werte als Strich und lässt den Balken leer', () => {
    const { text, bar } = create({ label: 'Lebenspunkte', current: null, max: null });
    expect(text).toContain('– / –');
    expect(bar.style.getPropertyValue('--p')).toBe('0');
    expect(bar.getAttribute('aria-valuetext')).toBe('nicht festgelegt');
  });

  it('verwendet die blaue Füllung nur für Energie und Mana', () => {
    expect(create({ label: 'Energie / Mana', color: 'blue', current: 5, max: 10 }).bar.classList).toContain('blue');
    expect(create({ label: 'Lebenspunkte', current: 5, max: 10 }).bar.classList).not.toContain('blue');
  });
});
