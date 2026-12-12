import { TestBed } from '@angular/core/testing';
import { ProfileAvatar } from './profile-avatar';

describe('ProfileAvatar', () => {
  it('legt den Rahmen über das Profilbild und nutzt standardmäßig den Hexenmeister', () => {
    const fixture = TestBed.createComponent(ProfileAvatar);
    fixture.detectChanges();
    const images = fixture.nativeElement.querySelectorAll('img');
    expect(images[0].classList).toContain('photo');
    expect(images[0].getAttribute('src')).toBe('img/warlock.webp');
    expect(images[1].classList).toContain('ring');
  });

  it('übernimmt ein anderes Bild', () => {
    const fixture = TestBed.createComponent(ProfileAvatar);
    fixture.componentRef.setInput('src', 'img/other.webp');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.photo').getAttribute('src')).toBe('img/other.webp');
  });
});
