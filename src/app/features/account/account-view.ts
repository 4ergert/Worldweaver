import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService, GuestRoomConflictError } from '../../core/auth/auth.service';
import { FullscreenService } from '../../core/fullscreen.service';

type AccountMode = 'signin' | 'register' | 'forgot';

@Component({
  selector: 'app-account-view',
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './account-view.html',
  styleUrl: './account-view.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AccountView {
  protected readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly fullscreen = inject(FullscreenService);
  protected readonly mode = signal<AccountMode>('signin');
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  protected readonly message = signal('');
  protected readonly form = new FormGroup({
    email: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.email],
    }),
    password: new FormControl('', { nonNullable: true }),
    confirmation: new FormControl('', { nonNullable: true }),
  });

  protected changeMode(mode: AccountMode): void {
    this.mode.set(mode);
    this.error.set('');
    this.message.set('');
    this.clearPasswords();
  }

  protected async submit(): Promise<void> {
    if (this.busy()) return;
    this.error.set('');
    this.message.set('');
    const { email, password, confirmation } = this.form.getRawValue();
    const user = this.auth.user();
    const passwordSetup =
      this.auth.recovery() ||
      (!!user && !user.is_anonymous && user.user_metadata['worldweaver_password_setup'] === true);
    const guestRegistration = !!user?.is_anonymous && this.mode() === 'register';
    const needsEmail = !passwordSetup;
    const needsNewPassword = passwordSetup || (this.mode() === 'register' && !guestRegistration);

    if (needsEmail && this.form.controls.email.invalid) {
      this.error.set('Bitte gib eine gültige E-Mail-Adresse ein.');
      return;
    }
    if (needsNewPassword && (password.length < 8 || password !== confirmation)) {
      this.error.set(
        'Das Passwort muss mindestens 8 Zeichen haben und beide Eingaben müssen übereinstimmen.',
      );
      return;
    }
    if (!passwordSetup && this.mode() === 'signin' && !password) {
      this.error.set('Bitte gib dein Passwort ein.');
      return;
    }

    this.busy.set(true);
    try {
      if (passwordSetup) {
        await this.auth.setPassword(password);
        this.message.set('Dein Passwort wurde gespeichert.');
      } else if (this.mode() === 'forgot') {
        await this.auth.requestPasswordReset(email);
        this.message.set(
          'Falls ein Konto für diese Adresse existiert, erhältst du einen Link zum Zurücksetzen.',
        );
      } else if (guestRegistration) {
        await this.auth.linkGuest(email);
        this.message.set(
          'Prüfe dein E-Mail-Postfach und bestätige die Adresse. Anschließend legst du dein Passwort fest.',
        );
      } else if (this.mode() === 'register') {
        const signedIn = await this.auth.signUp(email, password);
        this.message.set(
          signedIn
            ? 'Dein Konto wurde erstellt.'
            : 'Falls die Registrierung möglich ist, erhältst du eine E-Mail zur Bestätigung.',
        );
      } else {
        await this.auth.signIn(email, password);
        void this.fullscreen.enter();
        this.message.set('Du bist angemeldet.');
        await this.router.navigateByUrl('/start');
      }
      this.clearPasswords();
    } catch (error) {
      console.error('Kontoaktion fehlgeschlagen:', error);
      this.error.set(
        error instanceof GuestRoomConflictError
          ? error.message
          : 'Die Kontoaktion ist fehlgeschlagen. Prüfe deine Angaben und versuche es erneut.',
      );
    } finally {
      this.busy.set(false);
    }
  }

  protected async signOut(): Promise<void> {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    this.message.set('');
    try {
      await this.auth.signOut();
      this.message.set('Du bist abgemeldet.');
      this.changeMode('signin');
      this.message.set('Du bist abgemeldet.');
    } catch (error) {
      console.error('Abmeldung fehlgeschlagen:', error);
      this.error.set('Die Abmeldung ist fehlgeschlagen. Bitte versuche es erneut.');
    } finally {
      this.busy.set(false);
    }
  }

  private clearPasswords(): void {
    this.form.controls.password.reset();
    this.form.controls.confirmation.reset();
  }
}
