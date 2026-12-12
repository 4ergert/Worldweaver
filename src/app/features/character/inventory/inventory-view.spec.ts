import { TestBed } from '@angular/core/testing';
import { InventoryItem, InventoryService } from '../../../core/characters/inventory.service';
import { InventoryView } from './inventory-view';

describe('Charakterinventar', () => {
  const service = { load: vi.fn(), watch: vi.fn(), save: vi.fn(), remove: vi.fn() };
  const roomId = 'room-1';
  const rope: InventoryItem = { id: 'rope', name: 'Seil', quantity: 2, mushroomId: null };
  const mushroom: InventoryItem = { id: 'mushroom', name: 'Glühpilz', quantity: 1, mushroomId: 1 };
  let update: (() => void) | undefined;

  beforeEach(() => {
    vi.resetAllMocks();
    update = undefined;
    service.load.mockResolvedValue({ roomId, items: [] });
    service.save.mockResolvedValue(undefined);
    service.remove.mockResolvedValue(undefined);
    service.watch.mockImplementation(
      async (
        _id: string,
        observer: {
          onChange(): void;
          onConnection(status: string): void;
        },
      ) => {
        update = observer.onChange;
        observer.onConnection('connected');
        return () => {};
      },
    );
    TestBed.configureTestingModule({
      imports: [InventoryView],
      providers: [{ provide: InventoryService, useValue: service }],
    });
  });

  function create() {
    const fixture = TestBed.createComponent(InventoryView);
    fixture.componentRef.setInput('roomCode', 'A1B2C3D4E5');
    fixture.detectChanges();
    return fixture;
  }

  it('fügt einen Gegenstand hinzu und bearbeitet und entfernt ihn', async () => {
    const fixture = create();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('Inventar ist leer');
    });
    fixture.nativeElement.querySelector('button').click();
    fixture.detectChanges();
    const name = fixture.nativeElement.querySelector('#item-name') as HTMLInputElement;
    const quantity = fixture.nativeElement.querySelector('#item-quantity') as HTMLInputElement;
    name.value = 'Seil';
    name.dispatchEvent(new Event('input'));
    quantity.value = '2';
    quantity.dispatchEvent(new Event('input'));
    service.load.mockResolvedValue({ roomId, items: [rope] });
    name.closest('form')?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('[aria-label="Seil × 2"]')).not.toBeNull();
    });
    expect(service.save).toHaveBeenCalledWith('A1B2C3D4E5', null, 'Seil', 2);
    fixture.nativeElement.querySelector('[aria-label="Seil bearbeiten"]').click();
    fixture.detectChanges();
    const edit = fixture.nativeElement.querySelector('#item-quantity') as HTMLInputElement;
    edit.value = '3';
    edit.dispatchEvent(new Event('input'));
    service.load.mockResolvedValue({ roomId, items: [{ ...rope, quantity: 3 }] });
    edit.closest('form')?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await vi.waitFor(() =>
      expect(service.save).toHaveBeenLastCalledWith('A1B2C3D4E5', 'rope', 'Seil', 3),
    );
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('[aria-label="Seil × 3"]')).not.toBeNull();
    });
    service.load.mockResolvedValue({ roomId, items: [] });
    fixture.nativeElement.querySelector('[aria-label="Seil entfernen"]').click();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('Inventar ist leer');
    });
    expect(service.remove).toHaveBeenCalledWith('A1B2C3D4E5', 'rope');
  });

  it('synchronisiert gesammelte und zurückgelegte Pilze ohne sie editierbar zu machen', async () => {
    const fixture = create();
    await vi.waitFor(() => expect(update).toBeDefined());
    service.load.mockResolvedValue({ roomId, items: [mushroom] });
    update?.();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('[aria-label="Glühpilz × 1"]')).not.toBeNull();
    });
    expect(fixture.nativeElement.textContent).toContain('gesammelt');
    expect(fixture.nativeElement.querySelector('[aria-label="Glühpilz bearbeiten"]')).toBeNull();
    expect(fixture.nativeElement.querySelector('[aria-label="Glühpilz entfernen"]')).not.toBeNull();
    service.load.mockResolvedValue({ roomId, items: [] });
    update?.();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).not.toContain('Glühpilz');
    });
  });

  it('zeigt mindestens 16 Plätze, wächst zeilenweise und wählt Gegenstände aus', async () => {
    const torch: InventoryItem = { id: 'torch', name: 'Fackel', quantity: 5, mushroomId: null };
    service.load.mockResolvedValue({ roomId, items: [rope, torch] });
    const fixture = create();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelectorAll('.slot').length).toBe(16);
    });
    expect(fixture.nativeElement.querySelector('.detail .name').textContent).toContain('Seil');
    fixture.nativeElement.querySelector('[aria-label="Fackel × 5"]').click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.detail .name').textContent).toContain('Fackel');
    expect(fixture.nativeElement.querySelector('[aria-label="Fackel × 5"]').getAttribute('aria-pressed')).toBe('true');

    const many = Array.from({ length: 17 }, (_, index) => ({
      id: `item-${index}`, name: `Ding ${index}`, quantity: 1, mushroomId: null,
    }));
    service.load.mockResolvedValue({ roomId, items: many });
    update?.();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelectorAll('.slot').length).toBe(20);
    });
  });

  it('meldet Speicherfehler und bewahrt die Eingaben', async () => {
    service.save.mockRejectedValue(new Error('access denied'));
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const fixture = create();
      await vi.waitFor(() => {
        fixture.detectChanges();
        expect(fixture.nativeElement.textContent).toContain('Gegenstand hinzufügen');
      });
      fixture.nativeElement.querySelector('button').click();
      fixture.detectChanges();
      const name = fixture.nativeElement.querySelector('#item-name') as HTMLInputElement;
      name.value = 'Seil';
      name.dispatchEvent(new Event('input'));
      name.closest('form')?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
      await vi.waitFor(() => {
        fixture.detectChanges();
        expect(fixture.nativeElement.textContent).toContain('Gegenstand konnte nicht gespeichert');
      });
      expect(name.value).toBe('Seil');
    } finally {
      log.mockRestore();
    }
  });

  it('verwirft verspätete Daten nach einem Gruppenwechsel', async () => {
    let resolveOld: ((value: { roomId: string; items: InventoryItem[] }) => void) | undefined;
    service.load.mockImplementation((code: string) =>
      code === 'A1B2C3D4E5'
        ? new Promise((resolve) => {
            resolveOld = resolve;
          })
        : Promise.resolve({ roomId: 'room-2', items: [rope] }),
    );
    const fixture = create();
    await vi.waitFor(() => expect(resolveOld).toBeDefined());
    fixture.componentRef.setInput('roomCode', 'F1E2D3C4B5');
    fixture.detectChanges();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('Seil');
    });
    resolveOld?.({ roomId, items: [mushroom] });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).not.toContain('Glühpilz');
  });
});
