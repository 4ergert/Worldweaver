import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { GameRoom, GameRoomService } from '../../core/game-room.service';

@Component({
  selector: 'app-character-view',
  imports: [ReactiveFormsModule],
  templateUrl: './character-view.html',
  styleUrl: './character-view.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CharacterView implements OnInit {
  private readonly rooms = inject(GameRoomService);
  protected readonly room = signal<GameRoom | null>(null);
  protected readonly busy = signal(true);
  protected readonly error = signal('');
  protected readonly restoreFailed = signal(false);
  protected readonly form = new FormGroup({
    code: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.pattern(/^[0-9a-fA-F]{10}$/)] }),
    name: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(40)] }),
  });

  async ngOnInit(): Promise<void> {
    try {
      this.room.set(await this.rooms.restoreRoom('player'));
    } catch (error) {
      console.error('Spielraum konnte nicht geladen werden:', error);
      this.restoreFailed.set(true);
      this.error.set('Der Spielraum konnte nicht geladen werden. Bitte lade die Seite erneut.');
    } finally {
      this.busy.set(false);
    }
  }

  protected async joinRoom(): Promise<void> {
    if (this.form.invalid || !this.form.controls.name.value.trim()) {
      this.error.set('Bitte gib einen gültigen Raumcode und einen Anzeigenamen ein.');
      return;
    }
    this.busy.set(true);
    this.error.set('');
    try {
      this.room.set(await this.rooms.joinRoom(this.form.controls.code.value, this.form.controls.name.value));
    } catch (error) {
      console.error('Beitritt fehlgeschlagen:', error);
      this.error.set('Der Beitritt ist fehlgeschlagen. Bitte prüfe den Raumcode und die Verbindung.');
    } finally {
      this.busy.set(false);
    }
  }
}
