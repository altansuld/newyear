import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  DestroyRef,
  ElementRef,
  NgZone,
  afterNextRender,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { ChristmasTreeScene, GIFTS_READY, GiftBox, STILL_TIME } from './christmas-tree.scene';
import { GREETINGS } from './greetings';

@Component({
  selector: 'app-christmas-tree',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<canvas
    #canvas
    aria-label="A firework over a city at night that turns into a sparkling Christmas tree"
    role="img"
  ></canvas>

    @if (giftsReady()) {
      @for (box of giftBoxes(); track $index) {
        <button
          type="button"
          class="gift"
          aria-haspopup="dialog"
          [attr.aria-label]="'Бэлэг ' + ($index + 1)"
          [style.left.px]="box.left"
          [style.top.px]="box.top"
          [style.width.px]="box.width"
          [style.height.px]="box.height"
          (click)="open(box.id)"
        ></button>
      }
    }

    <dialog #dialog lang="mn" aria-label="Мэндчилгээ" (click)="closeOnBackdrop($event)">
      <div class="card">
        <p>{{ greeting() }}</p>
        <button type="button" class="close" (click)="dialog.close()">Хаах</button>
      </div>
    </dialog>`,
  styles: `
    :host {
      display: block;
      position: absolute;
      inset: 0;
      overflow: hidden;
    }
    canvas {
      display: block;
      width: 100%;
      height: 100%;
    }
    .gift {
      position: absolute;
      padding: 0;
      border: 0;
      border-radius: 6px;
      background: transparent;
      cursor: pointer;
      touch-action: manipulation;
      -webkit-tap-highlight-color: transparent;
      transition: box-shadow 0.2s, background 0.2s;
    }
    .gift:hover,
    .gift:focus-visible {
      background: rgba(255, 236, 170, 0.18);
      box-shadow: 0 0 22px 6px rgba(255, 214, 110, 0.6);
    }
    .gift:focus-visible {
      outline: 2px solid #fff;
    }
    dialog {
      box-sizing: border-box;
      width: min(34rem, calc(100vw - 2rem));
      max-height: calc(100dvh - 2rem);
      padding: 0;
      border: 1px solid rgba(255, 214, 110, 0.7);
      border-radius: 18px;
      background: linear-gradient(160deg, #7d1226, #4a0a1c);
      color: #fff8e8;
      box-shadow: 0 0 60px rgba(255, 200, 90, 0.45);
    }
    dialog::backdrop {
      background: rgba(2, 4, 12, 0.6);
    }
    dialog[open] {
      animation: unwrap 0.35s cubic-bezier(0.2, 1.4, 0.4, 1);
    }
    .card {
      padding: clamp(1.5rem, 6vw, 2.5rem);
      text-align: center;
      font-family: system-ui, 'Segoe UI', Roboto, 'Noto Sans', sans-serif;
    }
    .card p {
      margin: 0 0 1.75rem;
      font-size: clamp(1.05rem, 4vw, 1.25rem);
      line-height: 1.65;
    }
    .close {
      padding: 0.7rem 2rem;
      border: 0;
      border-radius: 999px;
      background: #ffd66e;
      color: #4a0a1c;
      font: inherit;
      font-weight: 700;
      cursor: pointer;
    }
    .close:hover {
      background: #ffe49a;
    }
    .close:focus-visible {
      outline: 2px solid #fff;
      outline-offset: 3px;
    }
    @keyframes unwrap {
      from {
        opacity: 0;
        transform: translateY(40px) scale(0.7);
      }
    }
    @media (prefers-reduced-motion: reduce) {
      dialog[open] {
        animation: none;
      }
    }
  `,
})
export class ChristmasTreeComponent {
  private readonly canvasRef = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  private readonly dialogRef = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  private readonly changeDetector = inject(ChangeDetectorRef);
  private readonly zone = inject(NgZone);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly giftBoxes = signal<GiftBox[]>([]);
  protected readonly giftsReady = signal(false);
  protected readonly greeting = signal('');

  private scene!: ChristmasTreeScene;
  private frameId = 0;
  private lastTime = 0;
  private elapsed = 0;

  constructor() {
    afterNextRender(() => this.zone.runOutsideAngular(() => this.start()));
  }

  protected open(index: number): void {
    this.greeting.set(GREETINGS[index]);
    // Event coalescing would update the text a frame late, flashing the previous greeting
    this.changeDetector.detectChanges();
    this.dialogRef().nativeElement.showModal();
  }

  protected closeOnBackdrop(event: MouseEvent): void {
    // The card fills the dialog, so only backdrop clicks hit the dialog itself
    const dialog = this.dialogRef().nativeElement;
    if (event.target === dialog) dialog.close();
  }

  private start(): void {
    const canvas = this.canvasRef().nativeElement;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reducedMotion) {
      this.elapsed = STILL_TIME;
      this.giftsReady.set(true);
    }

    this.scene = new ChristmasTreeScene(ctx, canvas.clientWidth < 700 ? 5500 : 9000);

    // Also fires once right after observe(), which does the initial sizing
    const observer = new ResizeObserver(() => {
      this.scene.resize(canvas.clientWidth, canvas.clientHeight, Math.min(window.devicePixelRatio || 1, 2));
      this.giftBoxes.set(this.scene.giftBoxes());
      this.scene.draw(this.elapsed);
    });
    observer.observe(canvas);

    if (!reducedMotion) this.frameId = requestAnimationFrame(this.loop);

    this.destroyRef.onDestroy(() => {
      cancelAnimationFrame(this.frameId);
      observer.disconnect();
    });
  }

  private readonly loop = (time: number): void => {
    // Capped, so the show pauses instead of jumping while the tab is hidden
    if (this.lastTime) this.elapsed += Math.min((time - this.lastTime) / 1000, 0.05);
    this.lastTime = time;
    if (this.elapsed >= GIFTS_READY) this.giftsReady.set(true);
    this.scene.draw(this.elapsed);
    this.frameId = requestAnimationFrame(this.loop);
  };
}
