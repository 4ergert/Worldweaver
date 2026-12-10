import { Injectable, inject, signal } from '@angular/core';
import { User } from '@supabase/supabase-js';
import { SupabaseService } from './supabase.service';

export class GuestRoomConflictError extends Error {
  constructor() {
    super(
      'Deine Gast-Sitzung enthält einen Spielraum. Verknüpfe sie zuerst mit einem neuen Konto; die Übernahme in ein bestehendes Konto ist noch nicht möglich.',
    );
  }
}

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly client = inject(SupabaseService).client;
  private readonly recoveryKey = 'worldweaver-password-recovery';
  readonly user = signal<User | null>(null);
  readonly ready = signal(false);
  readonly recovery = signal(false);
  readonly initializationError = signal('');

  constructor() {
    this.client.auth.onAuthStateChange((event, session) => {
      this.user.set(session?.user ?? null);
      if (
        event === 'SIGNED_OUT' ||
        (this.recovery() && session?.user.id !== sessionStorage.getItem(this.recoveryKey))
      ) {
        this.recovery.set(false);
        sessionStorage.removeItem(this.recoveryKey);
      }
    });
    void this.initialize();
  }

  private get redirectUrl(): string {
    return new URL('konto', document.baseURI).href;
  }

  private async ensureGuestCanSwitch(targetUserId?: string): Promise<void> {
    const { data, error } = await this.client.auth.getSession();
    if (error) throw error;
    const user = data.session?.user;
    if (!user?.is_anonymous || user.id === targetUserId) return;
    for (const role of ['dm', 'player']) {
      const result = await this.client.rpc('get_my_game_room', { requested_role: role });
      if (result.error) throw result.error;
      if (result.data !== null) throw new GuestRoomConflictError();
    }
  }

  private async initialize(): Promise<void> {
    try {
      const params = new URLSearchParams(window.location.hash.slice(1));
      const accessToken = params.get('access_token');
      const refreshToken = params.get('refresh_token');
      const type = params.get('type');
      const authError = params.has('error') || params.has('error_description');
      if (accessToken || refreshToken || authError) {
        history.replaceState(history.state, '', window.location.pathname + window.location.search);
        if (authError || !accessToken || !refreshToken) {
          throw new Error(
            'Der Bestätigungs- oder Wiederherstellungslink ist ungültig oder abgelaufen.',
          );
        }
        const verified = await this.client.auth.getUser(accessToken);
        if (verified.error) throw verified.error;
        if (!verified.data.user)
          throw new Error('Die Sitzung aus dem Link konnte nicht geprüft werden.');
        await this.ensureGuestCanSwitch(verified.data.user.id);
        const result = await this.client.auth.setSession({
          access_token: accessToken,
          refresh_token: refreshToken,
        });
        if (result.error) throw result.error;
        if (!result.data.session) throw new Error('Keine Sitzung aus dem Link erhalten.');
        this.user.set(result.data.session?.user ?? null);
        if (type === 'recovery') {
          sessionStorage.setItem(this.recoveryKey, result.data.session.user.id);
          this.recovery.set(true);
        } else {
          sessionStorage.removeItem(this.recoveryKey);
          this.recovery.set(false);
        }
      } else {
        const { data, error } = await this.client.auth.getSession();
        if (error) throw error;
        this.user.set(data.session?.user ?? null);
        const recoveryUser = sessionStorage.getItem(this.recoveryKey);
        if (recoveryUser && recoveryUser === data.session?.user.id) this.recovery.set(true);
        else if (recoveryUser) sessionStorage.removeItem(this.recoveryKey);
      }
    } catch (error) {
      console.error('Anmeldesitzung konnte nicht initialisiert werden:', error);
      this.initializationError.set(
        error instanceof GuestRoomConflictError
          ? `${error.message} Fordere den Link anschließend erneut an.`
          : 'Die Anmeldung oder der Bestätigungslink konnte nicht geladen werden. Bitte versuche es erneut.',
      );
    } finally {
      this.ready.set(true);
    }
  }

  async signIn(email: string, password: string): Promise<void> {
    await this.ensureGuestCanSwitch();
    const { error } = await this.client.auth.signInWithPassword({ email: email.trim(), password });
    if (error) throw error;
  }

  async signUp(email: string, password: string): Promise<boolean> {
    const current = await this.client.auth.getSession();
    if (current.error) throw current.error;
    if (current.data.session)
      throw new Error('Bitte verwende die Verknüpfung für die bestehende Sitzung.');
    const { data, error } = await this.client.auth.signUp({
      email: email.trim(),
      password,
      options: { emailRedirectTo: this.redirectUrl },
    });
    if (error) throw error;
    return !!data.session;
  }

  async linkGuest(email: string): Promise<void> {
    const { data, error } = await this.client.auth.getSession();
    if (error) throw error;
    if (!data.session?.user.is_anonymous) throw new Error('Keine Gast-Sitzung vorhanden.');
    const result = await this.client.auth.updateUser(
      { email: email.trim(), data: { worldweaver_password_setup: true } },
      { emailRedirectTo: this.redirectUrl },
    );
    if (result.error) throw result.error;
  }

  async requestPasswordReset(email: string): Promise<void> {
    const { error } = await this.client.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: this.redirectUrl,
    });
    if (error) throw error;
  }

  async setPassword(password: string): Promise<void> {
    const result = await this.client.auth.updateUser({
      password,
      data: { worldweaver_password_setup: false },
    });
    if (result.error) throw result.error;
    this.recovery.set(false);
    sessionStorage.removeItem(this.recoveryKey);
    this.user.set(result.data.user);
  }

  async signOut(): Promise<void> {
    const { data, error } = await this.client.auth.getSession();
    if (error) throw error;
    if (data.session?.user.is_anonymous)
      throw new Error('Eine Gast-Sitzung kann nicht sicher abgemeldet werden.');
    const result = await this.client.auth.signOut();
    if (result.error) throw result.error;
  }
}
