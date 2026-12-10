import { TestBed } from '@angular/core/testing';
import { AuthService, GuestRoomConflictError } from './auth.service';
import { SupabaseService } from './supabase.service';

describe('AuthService', () => {
  const guest = { id: 'guest-1', is_anonymous: true, user_metadata: {} };
  const permanent = { id: 'user-1', is_anonymous: false, user_metadata: {} };
  const getSession = vi.fn();
  const getUser = vi.fn();
  const setSession = vi.fn();
  const onAuthStateChange = vi.fn();
  const signInWithPassword = vi.fn();
  const signUp = vi.fn();
  const updateUser = vi.fn();
  const resetPasswordForEmail = vi.fn();
  const signOut = vi.fn();
  const rpc = vi.fn();

  beforeEach(() => {
    vi.resetAllMocks();
    sessionStorage.clear();
    history.replaceState(null, '', '/');
    getSession.mockResolvedValue({ data: { session: null }, error: null });
    rpc.mockResolvedValue({ data: null, error: null });
    TestBed.configureTestingModule({
      providers: [
        {
          provide: SupabaseService,
          useValue: {
            client: {
              auth: {
                getSession,
                getUser,
                setSession,
                onAuthStateChange,
                signInWithPassword,
                signUp,
                updateUser,
                resetPasswordForEmail,
                signOut,
              },
              rpc,
            },
          },
        },
      ],
    });
  });

  afterEach(() => {
    history.replaceState(null, '', '/');
    sessionStorage.clear();
  });

  it('blockiert den Kontowechsel bei einem aktiven Gast-Raum', async () => {
    getSession.mockResolvedValue({ data: { session: { user: guest } }, error: null });
    rpc.mockResolvedValue({ data: { code: 'A1B2C3D4E5', role: 'dm' }, error: null });
    const service = TestBed.inject(AuthService);
    await vi.waitFor(() => expect(service.ready()).toBe(true));
    await expect(service.signIn('person@example.test', 'password')).rejects.toBeInstanceOf(
      GuestRoomConflictError,
    );
    expect(signInWithPassword).not.toHaveBeenCalled();
  });

  it('prüft beide Rollen und erlaubt den Wechsel eines Gasts ohne Räume', async () => {
    getSession.mockResolvedValue({ data: { session: { user: guest } }, error: null });
    signInWithPassword.mockResolvedValue({ error: null });
    const service = TestBed.inject(AuthService);
    await vi.waitFor(() => expect(service.ready()).toBe(true));
    await service.signIn(' person@example.test ', 'password');
    expect(rpc).toHaveBeenCalledWith('get_my_game_room', { requested_role: 'dm' });
    expect(rpc).toHaveBeenCalledWith('get_my_game_room', { requested_role: 'player' });
    expect(signInWithPassword).toHaveBeenCalledWith({
      email: 'person@example.test',
      password: 'password',
    });
  });

  it('verknüpft die Gastidentität und fordert zuerst die E-Mail-Bestätigung an', async () => {
    getSession.mockResolvedValue({ data: { session: { user: guest } }, error: null });
    updateUser.mockResolvedValue({ error: null });
    const service = TestBed.inject(AuthService);
    await vi.waitFor(() => expect(service.ready()).toBe(true));
    await service.linkGuest(' person@example.test ');
    expect(updateUser).toHaveBeenCalledWith(
      { email: 'person@example.test', data: { worldweaver_password_setup: true } },
      { emailRedirectTo: new URL('konto', document.baseURI).href },
    );
    expect(signUp).not.toHaveBeenCalled();
  });

  it('verhindert die Registrierung einer neuen Identität während einer Gast-Sitzung', async () => {
    getSession.mockResolvedValue({ data: { session: { user: guest } }, error: null });
    const service = TestBed.inject(AuthService);
    await vi.waitFor(() => expect(service.ready()).toBe(true));
    await expect(service.signUp('person@example.test', 'password')).rejects.toThrow();
    expect(signUp).not.toHaveBeenCalled();
  });

  it('registriert ohne bestehende Sitzung mit Bestätigungslink zur Kontoansicht', async () => {
    signUp.mockResolvedValue({ data: { session: null }, error: null });
    const service = TestBed.inject(AuthService);
    await vi.waitFor(() => expect(service.ready()).toBe(true));
    await expect(service.signUp(' person@example.test ', 'long-password')).resolves.toBe(false);
    expect(signUp).toHaveBeenCalledWith({
      email: 'person@example.test',
      password: 'long-password',
      options: { emailRedirectTo: new URL('konto', document.baseURI).href },
    });
  });

  it('verhindert, dass ein fremder E-Mail-Link eine Gast-Sitzung mit Raum ersetzt', async () => {
    history.replaceState(
      null,
      '',
      '/konto#access_token=access&refresh_token=refresh&type=recovery',
    );
    getSession.mockResolvedValue({ data: { session: { user: guest } }, error: null });
    getUser.mockResolvedValue({ data: { user: permanent }, error: null });
    rpc.mockResolvedValue({ data: { code: 'A1B2C3D4E5' }, error: null });
    const service = TestBed.inject(AuthService);
    await vi.waitFor(() => expect(service.ready()).toBe(true));
    expect(setSession).not.toHaveBeenCalled();
    expect(service.initializationError()).toContain('Gast-Sitzung');
    expect(location.hash).toBe('');
  });

  it('behält den Wiederherstellungsmodus bei einem Neuladen und beendet ihn nach Passwortänderung', async () => {
    history.replaceState(
      null,
      '',
      '/konto#access_token=access&refresh_token=refresh&type=recovery',
    );
    getUser.mockResolvedValue({ data: { user: permanent }, error: null });
    setSession.mockResolvedValue({ data: { session: { user: permanent } }, error: null });
    updateUser.mockResolvedValue({ data: { user: permanent }, error: null });
    const service = TestBed.inject(AuthService);
    await vi.waitFor(() => expect(service.ready()).toBe(true));
    expect(service.recovery()).toBe(true);
    expect(sessionStorage.getItem('worldweaver-password-recovery')).toBe('user-1');
    await service.setPassword('new-password');
    expect(service.recovery()).toBe(false);
    expect(sessionStorage.getItem('worldweaver-password-recovery')).toBeNull();
    expect(updateUser).toHaveBeenCalledWith({
      password: 'new-password',
      data: { worldweaver_password_setup: false },
    });
  });

  it('stellt die Passwort-Wiederherstellung nach dem Neuladen wieder her', async () => {
    sessionStorage.setItem('worldweaver-password-recovery', 'user-1');
    getSession.mockResolvedValue({ data: { session: { user: permanent } }, error: null });
    const service = TestBed.inject(AuthService);
    await vi.waitFor(() => expect(service.ready()).toBe(true));
    expect(service.recovery()).toBe(true);
  });
});
