import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { AuthService, GuestRoomConflictError } from '../../core/auth/auth.service';
import { AccountView } from './account-view';

describe('Kontoansicht', () => {
  const auth = {
    ready: signal(true),
    initializationError: signal(''),
    user: signal<{
      id: string;
      is_anonymous: boolean;
      user_metadata: Record<string, unknown>;
    } | null>(null),
    recovery: signal(false),
    signIn: vi.fn(),
    signUp: vi.fn(),
    linkGuest: vi.fn(),
    requestPasswordReset: vi.fn(),
    setPassword: vi.fn(),
    signOut: vi.fn(),
  };

  beforeEach(() => {
    vi.resetAllMocks();
    auth.ready.set(true);
    auth.initializationError.set('');
    auth.user.set(null);
    auth.recovery.set(false);
    TestBed.configureTestingModule({
      imports: [AccountView],
      providers: [{ provide: AuthService, useValue: auth }],
    });
  });

  function setInput(element: HTMLElement, id: string, value: string): void {
    const input = element.querySelector<HTMLInputElement>(id);
    if (!input) throw new Error('Eingabefeld fehlt');
    input.value = value;
    input.dispatchEvent(new Event('input'));
  }

  it('bietet Gästen eine Verknüpfung ohne neues Passwort vor der Bestätigung an', async () => {
    auth.user.set({ id: 'guest', is_anonymous: true, user_metadata: {} });
    auth.linkGuest.mockResolvedValue(undefined);
    const fixture = TestBed.createComponent(AccountView);
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    Array.from(element.querySelectorAll('button'))
      .find((b) => b.textContent?.includes('Konto erstellen'))
      ?.click();
    fixture.detectChanges();
    expect(element.querySelector('#account-password')).toBeNull();
    setInput(element, '#account-email', 'person@example.test');
    element
      .querySelector('form')
      ?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await fixture.whenStable();
    fixture.detectChanges();
    expect(auth.linkGuest).toHaveBeenCalledWith('person@example.test');
    expect(element.textContent).toContain('E-Mail-Postfach');
  });

  it('zeigt die Schutzmeldung bei einem blockierten Gast-Kontowechsel', async () => {
    auth.user.set({ id: 'guest', is_anonymous: true, user_metadata: {} });
    auth.signIn.mockRejectedValue(new GuestRoomConflictError());
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const fixture = TestBed.createComponent(AccountView);
      fixture.detectChanges();
      const element = fixture.nativeElement as HTMLElement;
      setInput(element, '#account-email', 'person@example.test');
      setInput(element, '#account-password', 'password');
      element
        .querySelector('form')
        ?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
      await fixture.whenStable();
      fixture.detectChanges();
      expect(element.querySelector('[role=\"alert\"]')?.textContent).toContain('Gast-Sitzung');
    } finally {
      log.mockRestore();
    }
  });

  it('fordert ein bestätigtes Mindestpasswort nach E-Mail-Verknüpfung', async () => {
    auth.user.set({
      id: 'user',
      is_anonymous: false,
      user_metadata: { worldweaver_password_setup: true },
    });
    const fixture = TestBed.createComponent(AccountView);
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    setInput(element, '#account-password', 'short');
    setInput(element, '#account-confirmation', 'short');
    element
      .querySelector('form')
      ?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    fixture.detectChanges();
    expect(auth.setPassword).not.toHaveBeenCalled();
    expect(element.querySelector('[role=\"alert\"]')?.textContent).toContain('mindestens 8');
  });
});
