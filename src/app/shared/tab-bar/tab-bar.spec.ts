import { TestBed } from '@angular/core/testing';
import { TabBar, TabItem } from './tab-bar';

describe('Tab-Leiste', () => {
  const tabs: TabItem[] = [
    { id: 'map', label: 'Karte', icon: 'map' },
    { id: 'menu', label: 'Menü', icon: 'menu' },
  ];

  function create() {
    const fixture = TestBed.createComponent(TabBar);
    fixture.componentRef.setInput('tabs', tabs);
    fixture.componentRef.setInput('active', 'map');
    fixture.detectChanges();
    return fixture;
  }

  it('markiert den aktiven Tab und meldet den gewählten', () => {
    const fixture = create();
    const selected: string[] = [];
    fixture.componentInstance.selected.subscribe((id: string) => selected.push(id));
    const buttons = (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>('.tab');
    expect(buttons[0].getAttribute('aria-selected')).toBe('true');
    expect(buttons[1].getAttribute('aria-selected')).toBe('false');
    expect(buttons[1].id).toBe('tab-menu');
    buttons[1].click();
    expect(selected).toEqual(['menu']);
  });

  it('scrollt mit dem Mausrad seitwärts, wenn die Leiste überläuft', () => {
    const fixture = create();
    const bar = (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>('.bar');
    if (!bar) throw new Error('Leiste fehlt');
    Object.defineProperty(bar, 'scrollWidth', { value: 800 });
    Object.defineProperty(bar, 'clientWidth', { value: 400 });
    const event = new WheelEvent('wheel', { deltaY: 120, cancelable: true });
    bar.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
    expect(bar.scrollLeft).toBe(120);
  });

  it('lässt das Mausrad in Ruhe, wenn alles in die Leiste passt', () => {
    const fixture = create();
    const bar = (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>('.bar');
    if (!bar) throw new Error('Leiste fehlt');
    Object.defineProperty(bar, 'scrollWidth', { value: 300 });
    Object.defineProperty(bar, 'clientWidth', { value: 400 });
    const event = new WheelEvent('wheel', { deltaY: 120, cancelable: true });
    bar.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(false);
  });
});
