import { ChangeDetectionStrategy, Component } from '@angular/core';
import { ChristmasTreeComponent } from '../christmas-tree/christmas-tree.component';
import { MusicComponent } from '../music/music.component';

@Component({
  selector: 'app-home',
  imports: [ChristmasTreeComponent, MusicComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="home">
      <app-christmas-tree />
      <h1 class="title" lang="mn">Шинэ оны мэнд</h1>
      <app-music />
    </main>
  `,
  styles: `
    .home {
      position: relative;
      width: 100%;
      height: 100vh;
      height: 100dvh;
      background: #000;
      overflow: hidden;
    }
    .title {
      position: absolute;
      top: 4vh;
      left: 0;
      right: 0;
      margin: 0;
      text-align: center;
      font-family: Georgia, 'Times New Roman', serif;
      font-size: clamp(1.6rem, 5vw, 3.2rem);
      font-weight: 700;
      letter-spacing: 0.12em;
      text-transform: uppercase;
      color: #fff;
      text-shadow: 0 0 12px rgba(255, 220, 120, 0.6);
      pointer-events: none;
    }
  `,
})
export class HomeComponent {}
