import { TestBed } from '@angular/core/testing';
import { MusicComponent } from './music.component';

describe('MusicComponent', () => {
  it('is on by default and can be switched off and on', async () => {
    let paused = true;
    spyOnProperty(HTMLMediaElement.prototype, 'paused').and.callFake(() => paused);
    spyOn(HTMLMediaElement.prototype, 'play').and.callFake(async () => void (paused = false));
    spyOn(HTMLMediaElement.prototype, 'pause').and.callFake(() => void (paused = true));

    const fixture = TestBed.createComponent(MusicComponent);
    fixture.autoDetectChanges();
    await fixture.whenStable();
    const button: HTMLButtonElement = fixture.nativeElement.querySelector('button');
    expect(button.getAttribute('aria-pressed')).toBe('true');
    expect(paused).toBeFalse();

    button.click();
    fixture.detectChanges();
    expect(button.getAttribute('aria-pressed')).toBe('false');
    expect(paused).toBeTrue();

    button.click();
    fixture.detectChanges();
    expect(button.getAttribute('aria-pressed')).toBe('true');
    expect(paused).toBeFalse();
  });
});
