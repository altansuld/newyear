import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, NgZone, afterNextRender, inject, signal } from '@angular/core';

/** Looping background music with an on/off button. */
@Component({
  selector: 'app-music',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button
      type="button"
      lang="mn"
      aria-label="Хөгжим"
      title="Хөгжим"
      [attr.aria-pressed]="on()"
      (click)="toggle()"
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M9 18V6l11-2v12" />
        <circle cx="6.5" cy="18" r="2.5" />
        <circle cx="17.5" cy="16" r="2.5" />
        @if (!on()) {
          <path d="M3 3l18 18" />
        }
      </svg>
    </button>
  `,
  styles: `
    button {
      position: absolute;
      right: max(1rem, env(safe-area-inset-right));
      bottom: max(1rem, env(safe-area-inset-bottom));
      width: 44px;
      height: 44px;
      padding: 10px;
      border: 1px solid rgba(255, 214, 110, 0.6);
      border-radius: 50%;
      background: rgba(8, 13, 30, 0.7);
      color: #ffd66e;
      cursor: pointer;
    }
    button:hover {
      background: rgba(40, 50, 90, 0.8);
    }
    button:focus-visible {
      outline: 2px solid #fff;
      outline-offset: 2px;
    }
    svg {
      display: block;
      fill: none;
      stroke: currentColor;
      stroke-width: 2;
      stroke-linecap: round;
      stroke-linejoin: round;
    }
  `,
})
export class MusicComponent {
  private readonly zone = inject(NgZone);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly destroyRef = inject(DestroyRef);

  /** On by default; false only once the visitor has switched the music off. */
  protected readonly on = signal(true);

  private audio?: HTMLAudioElement;

  constructor() {
    afterNextRender(() => this.zone.runOutsideAngular(() => this.start()));
  }

  protected toggle(): void {
    // While the browser still blocks sound, the first press starts it instead of switching it off
    this.on.set(!this.on() || !!this.audio?.paused);
    if (this.on()) this.play();
    else this.audio?.pause();
  }

  private start(): void {
    const audio = (this.audio = new Audio('sound/sound1.mp3'));
    audio.loop = true;
    audio.volume = 0.5;

    // Browsers usually refuse sound until the visitor interacts with the page,
    // so if this first attempt fails, any click or key press starts the music.
    this.play();
    const resume = (event: Event) => {
      // The button handles itself; starting here too would make its click switch the music off
      if (!this.host.nativeElement.contains(event.target as Node)) this.play();
    };
    const onVisibility = () => (document.hidden ? audio.pause() : this.play());
    document.addEventListener('click', resume);
    document.addEventListener('keydown', resume);
    document.addEventListener('visibilitychange', onVisibility);

    this.destroyRef.onDestroy(() => {
      document.removeEventListener('click', resume);
      document.removeEventListener('keydown', resume);
      document.removeEventListener('visibilitychange', onVisibility);
      audio.pause();
    });
  }

  private play(): void {
    if (!this.on() || !this.audio?.paused) return;
    // Rejected while the browser still blocks sound; the next interaction retries
    this.audio.play().catch(() => {});
  }
}
