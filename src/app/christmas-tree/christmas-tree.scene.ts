/**
 * "Firework that turns into a Christmas tree" scene.
 *
 * Everything is a pure function of the time `t` in seconds, so any moment can be
 * drawn on its own. The tree forms once and stays; the fireworks keep repeating. World units are tree heights: x to the right
 * of the trunk, y up from the horizon, z towards the viewer.
 */

type Rgb = readonly [number, number, number];

// Timeline (seconds)
const BREAK = 2.25; // rocket bursts
const GATHER = 3.4; // sparks start forming the tree
const STAR = 4.5; // star ignites
const LIGHTS = 4.9;
const ORNAMENTS = 5.5;
const GIFTS = 7;
const GIFT_ASPECT = 1.35; // height / width
const GIFT_INTERVAL = 0.2;
const GIFT_DROP = 0.8;
const SHOW = 8.3; // fireworks, fountain and shimmer repeat from here...
const SHOW_PERIOD = 8; // ...this often
/** From this time on all presents have landed. */
export const GIFTS_READY = GIFTS + 11 * GIFT_INTERVAL + GIFT_DROP;
/** A calm moment with the finished tree, for prefers-reduced-motion. */
export const STILL_TIME = SHOW + SHOW_PERIOD + 0.05;

const TAU = Math.PI * 2;
const ROTATION_SPEED = 0.3;
const TILT = 0.1; // how far we look down on the tree
const BURST_Y = 0.69;
const BURST_R = 0.45;

const TIERS = [
  { tip: 0.86, r: 0.08 },
  { tip: 0.72, r: 0.145 },
  { tip: 0.585, r: 0.21 },
  { tip: 0.45, r: 0.275 },
  { tip: 0.31, r: 0.335 },
  { tip: 0.17, r: 0.395 },
  { tip: 0.02, r: 0.45 },
].map((tier, i, all) => ({ ...tier, top: i ? all[i - 1].tip + 0.035 : 0.98 }));

const GREEN: Rgb = [26, 158, 78];
const GOLD: Rgb = [255, 214, 110];
const WHITE: Rgb = [255, 250, 238];
const RED: Rgb = [255, 52, 82];
const LIME: Rgb = [50, 235, 120];
const BLUE: Rgb = [95, 150, 255];
const VIOLET: Rgb = [185, 100, 255];
const BROWN: Rgb = [190, 118, 70];

// Line colours: green -> gold in GOLD_STEP steps, then the fixed ones.
const GOLD_STEP = 6;
const C_WHITE = 7;
const C_RED = 8;
const C_LIME = 9;
const C_BLUE = 10;
const C_BROWN = 11;
const LINE_COLORS: Rgb[] = [
  ...Array.from({ length: GOLD_STEP + 1 }, (_, i) => mixRgb(GREEN, GOLD, i / GOLD_STEP)),
  WHITE,
  RED,
  LIME,
  BLUE,
  BROWN,
];
const ALPHA_LEVELS = 8;

// All within SHOW .. SHOW + SHOW_PERIOD, including the time they take to fade
const FIREWORKS: { t: number; side: -1 | 1; y: number; color: number }[] = [
  { t: 9, side: -1, y: 0.93, color: C_RED },
  { t: 9.9, side: 1, y: 0.97, color: GOLD_STEP },
  { t: 10.4, side: -1, y: 0.72, color: C_LIME },
  { t: 10.9, side: 1, y: 0.75, color: C_RED },
  { t: 11.4, side: -1, y: 0.98, color: GOLD_STEP },
  { t: 11.4, side: 1, y: 0.98, color: GOLD_STEP },
  { t: 12.4, side: -1, y: 0.78, color: C_LIME },
  { t: 12.9, side: 1, y: 0.8, color: C_RED },
];
const FOUNTAIN = 11.4;
/** Golden shimmer running down the branches. */
const SHIMMERS = [4.8, 11.5, 15];

interface Needle {
  y: number;
  r: number; // distance from the trunk
  a: number; // angle around the trunk
  len: number;
  color: number; // -1 = branch, otherwise a fixed line colour
  // Direction and relative radius inside the firework
  dx: number;
  dy: number;
  dz: number;
  rho: number;
  sparkColor: number;
  base: number;
  phase: number;
  speed: number;
}

interface Bulb {
  tier: number;
  a: number;
  sprite: HTMLCanvasElement;
  phase: number;
}

interface Ornament {
  y: number;
  r: number;
  a: number;
  size: number;
  sprite: HTMLCanvasElement;
  at: number;
}

interface Gift {
  id: number;
  x: number;
  y: number;
  size: number;
  sprite: HTMLCanvasElement;
  at: number;
}

/** Position of a present in CSS pixels. */
export interface GiftBox {
  /** Which present this is (0-11), wherever it happens to lie. */
  id: number;
  left: number;
  top: number;
  width: number;
  height: number;
}

export class ChristmasTreeScene {
  private w = 0;
  private h = 0;
  private cx = 0;
  private horizon = 0;
  /** Tree height in CSS pixels. */
  private S = 0;

  private readonly rnd = seededRandom(24);
  private readonly backdrop = document.createElement('canvas');
  private readonly bloomA = document.createElement('canvas');
  private readonly bloomB = document.createElement('canvas');

  private readonly glow = {
    gold: glowSprite(GOLD),
    white: glowSprite(WHITE),
    red: glowSprite(RED),
    green: glowSprite(LIME),
    blue: glowSprite(BLUE),
  };
  private readonly needles: Needle[] = [];
  private readonly bulbs: Bulb[] = [];
  private readonly ornaments: Ornament[] = [];
  private readonly gifts: Gift[] = [];
  private readonly stars = this.times(170, () => ({
    x: this.rnd(),
    y: this.rnd(),
    size: 0.6 + this.rnd() * 1.1,
    phase: this.rnd() * TAU,
    speed: 0.5 + this.rnd() * 2,
  }));
  private readonly ripples = this.times(900, () => ({
    x: (this.rnd() + this.rnd() + this.rnd() - 1.5) / 1.5,
    y: Math.pow(this.rnd(), 0.8),
    len: 2 + this.rnd() * 5,
    phase: this.rnd() * TAU,
    color: this.rnd() < 0.7 ? GOLD_STEP : this.rnd() < 0.5 ? 1 : C_RED,
  }));
  private readonly spray = this.times(230, () => ({
    delay: this.rnd() * 1.9,
    a: this.rnd() * TAU,
    v: 0.25 + this.rnd() * 0.4,
    up: 0.1 + this.rnd() * 0.2,
  }));
  private readonly shell = fibonacciSphere(170);

  // One list of line segments per colour and brightness: thousands of needles
  // then cost only a few dozen stroke() calls.
  private readonly lines: number[][] = this.times(LINE_COLORS.length * ALPHA_LEVELS, () => []);

  constructor(
    private readonly ctx: CanvasRenderingContext2D,
    needleCount: number,
  ) {
    this.buildTree(needleCount);
  }

  resize(w: number, h: number, dpr: number): void {
    this.w = w;
    this.h = h;
    this.cx = w / 2;
    this.S = Math.min(h * 0.62, w * 0.98);
    // Low on the screen when wide, nearer to the middle on tall phones
    this.horizon = Math.min(h * 0.85, h * 0.52 + this.S * 0.62);

    const { canvas } = this.ctx;
    canvas.width = this.backdrop.width = Math.max(1, Math.round(w * dpr));
    canvas.height = this.backdrop.height = Math.max(1, Math.round(h * dpr));
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    for (const [c, div] of [[this.bloomA, 4], [this.bloomB, 14]] as const) {
      c.width = Math.max(1, Math.round(w / div));
      c.height = Math.max(1, Math.round(h / div));
    }
    if (w && h) this.paintBackdrop(dpr);
  }

  /** Where the landed presents are, back row first. */
  giftBoxes(): GiftBox[] {
    return this.gifts.map((g) => {
      const width = g.size * this.S;
      const height = width * GIFT_ASPECT;
      return { id: g.id, left: this.cx + g.x * this.S - width / 2, top: this.horizon - g.y * this.S - height, width, height };
    });
  }

  draw(t: number): void {
    const { ctx, w, h } = this;
    if (!w || !h) return;
    const show = t < SHOW ? t : SHOW + ((t - SHOW) % SHOW_PERIOD);

    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(this.backdrop, 0, 0, w, h);
    ctx.globalCompositeOperation = 'lighter';

    this.drawSky(t);
    this.drawWheel(t);
    this.drawWater(t);
    this.drawRocket(t);
    this.drawNeedles(t, show);
    this.drawFireworks(show);
    this.drawFountain(show);
    this.flushLines();
    this.drawGifts(t);
    this.drawBulbs(t);
    this.drawOrnaments(t);
    this.drawRibbons(t);
    this.drawStar(t);
    this.drawBloom();
  }

  // --- Scene construction -------------------------------------------------

  private buildTree(count: number): void {
    const rnd = this.rnd;
    const totalWeight = TIERS.reduce((sum, tier) => sum + tier.r + 0.05, 0);

    TIERS.forEach((tier, i) => {
      const n = Math.round((count * (tier.r + 0.05)) / totalWeight);
      const spokes = Math.round(30 + tier.r * 190);
      for (let k = 0; k < n; k++) {
        const u = 0.05 + 0.95 * Math.pow(rnd(), 0.62);
        // Most needles sit on regular spokes, which gives the combed look
        const a = rnd() < 0.75 ? (Math.floor(rnd() * spokes) / spokes) * TAU : rnd() * TAU;
        this.addNeedle(tier.r * u, tierY(i, u) - rnd() * 0.012, a, 0.01 + rnd() * 0.012, -1);
      }
    });
    for (let k = 0; k < 170; k++) {
      this.addNeedle(0.024, rnd() * 0.17, rnd() * TAU, 0.03, C_BROWN);
    }

    const bulbSprites = [this.glow.red, this.glow.gold, this.glow.green, this.glow.white];
    TIERS.forEach((tier, i) => {
      const n = Math.round(6 + tier.r * 50);
      for (let k = 0; k < n; k++) {
        this.bulbs.push({
          tier: i,
          a: (k / n) * TAU + i * 0.4,
          sprite: bulbSprites[(k + i) % bulbSprites.length],
          phase: rnd() * TAU,
        });
      }
    });

    const red = baubleSprite(RED);
    const gold = baubleSprite(GOLD);
    const flake = snowflakeSprite();
    const total = 48;
    for (let k = 0; k < total; k++) {
      const tier = 1 + Math.floor(Math.pow(rnd(), 0.65) * 6);
      const u = 0.55 + rnd() * 0.35;
      const isFlake = k % 5 === 0;
      this.ornaments.push({
        y: tierY(tier, u) - 0.005,
        r: TIERS[tier].r * u + 0.012,
        a: k * 2.39996, // golden angle: evenly spread around the tree
        size: isFlake ? 0.078 : 0.056,
        sprite: isFlake ? flake : k % 3 === 0 ? gold : red,
        at: ORNAMENTS + (k / total) * 3,
      });
    }

    // Two staggered rows of six, back row first so that the front one overlaps it.
    // Math.random, not the seeded one: the presents lie differently on every visit.
    const wraps: [box: Rgb, bow: Rgb, size: number][] = [
      [LIME, RED, 0.108],
      [RED, GOLD, 0.112],
      [BLUE, WHITE, 0.106],
      [GOLD, RED, 0.114],
      [VIOLET, GOLD, 0.108],
      [RED, WHITE, 0.106],
      [GOLD, RED, 0.106],
      [BLUE, GOLD, 0.114],
      [RED, WHITE, 0.108],
      [LIME, GOLD, 0.112],
      [RED, GOLD, 0.106],
      [BLUE, WHITE, 0.11],
    ];
    shuffle(wraps.map((_, id) => id)).forEach((id, i) => {
      const [box, bow, size] = wraps[id];
      const isBack = i < 6;
      this.gifts.push({
        id,
        x: (isBack ? -0.2825 : -0.3425) + (i % 6) * 0.125 + (Math.random() - 0.5) * 0.024,
        y: (isBack ? 0.06 : -0.035) + (Math.random() - 0.5) * 0.016,
        size,
        sprite: giftSprite(box, bow),
        at: GIFTS + i * GIFT_INTERVAL,
      });
    });
  }

  private addNeedle(r: number, y: number, a: number, len: number, color: number): void {
    const rnd = this.rnd;
    const dy = rnd() * 2 - 1;
    const angle = rnd() * TAU;
    const flat = Math.sqrt(1 - dy * dy);
    const isShell = rnd() < 0.14;
    const rho = isShell ? 0.97 + rnd() * 0.05 : 0.95 * Math.pow(rnd(), 0.5);
    // Coloured patches in the core, white sparks on the outside, gold between
    let sparkColor = GOLD_STEP;
    if (isShell) sparkColor = C_WHITE;
    else if (rho < 0.45) sparkColor = [C_RED, C_LIME, C_RED, C_BLUE, C_LIME][Math.floor((angle / TAU) * 5)];

    this.needles.push({
      y,
      r,
      a,
      len,
      color,
      dx: Math.cos(angle) * flat,
      dy,
      dz: Math.sin(angle) * flat,
      rho,
      sparkColor,
      base: 0.55 + rnd() * 0.45,
      phase: rnd() * TAU,
      speed: 1 + rnd() * 3,
    });
  }

  /** Night sky, skyline and bridge: static, so painted once per resize. */
  private paintBackdrop(dpr: number): void {
    const { w, h, S, horizon, cx } = this;
    const g = this.backdrop.getContext('2d')!;
    const rnd = seededRandom(7);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);

    const sky = g.createLinearGradient(0, 0, 0, horizon);
    sky.addColorStop(0, '#04050a');
    sky.addColorStop(0.55, '#05070f');
    sky.addColorStop(1, '#0a1124');
    g.fillStyle = sky;
    g.fillRect(0, 0, w, horizon);
    const water = g.createLinearGradient(0, horizon, 0, h);
    water.addColorStop(0, '#0b142b');
    water.addColorStop(1, '#020308');
    g.fillStyle = water;
    g.fillRect(0, horizon, w, h - horizon);

    // Buildings: dotted outlines with a few lit windows
    const dot = Math.max(1, S * 0.0022);
    for (let x = -S * 0.02; x < w; ) {
      const bw = S * (0.045 + rnd() * 0.05);
      const bh = S * (0.06 + Math.pow(rnd(), 2) * 0.12);
      const top = horizon - bh;
      g.fillStyle = 'rgba(8, 13, 30, 0.9)';
      g.fillRect(x, top, bw, bh);
      g.fillStyle = 'rgba(80, 120, 215, 0.55)';
      const gap = dot * 2.6;
      for (let d = 0; d < bw; d += gap) g.fillRect(x + d, top, dot, dot);
      for (let d = 0; d < bh; d += gap) {
        g.fillRect(x, top + d, dot, dot);
        g.fillRect(x + bw, top + d, dot, dot);
      }
      const step = S * 0.013;
      for (let wy = top + step; wy < horizon - step; wy += step) {
        for (let wx = x + step; wx < x + bw - step * 0.6; wx += step) {
          if (rnd() > 0.38) continue;
          g.fillStyle = rnd() < 0.65 ? 'rgba(255, 200, 110, 0.5)' : 'rgba(130, 170, 255, 0.45)';
          g.fillRect(wx, wy, dot * 1.2, dot * 1.6);
        }
      }
      if (bh > S * 0.13) {
        g.fillStyle = 'rgba(255, 60, 80, 0.95)';
        g.fillRect(x + bw / 2, top - S * 0.02, dot * 1.6, dot * 1.6);
      }
      x += bw + S * rnd() * 0.02;
    }

    // Bridge arches, then the shoreline with its little lights
    const span = S * 0.26;
    const first = cx - span / 2 - Math.ceil(cx / span) * span;
    g.fillStyle = 'rgba(120, 155, 255, 0.75)';
    for (let x0 = first; x0 < w; x0 += span) {
      for (let k = 0; k <= 44; k++) {
        const u = k / 44;
        g.fillRect(x0 + u * span, horizon - 4 * u * (1 - u) * S * 0.047, dot, dot);
      }
    }
    g.fillStyle = 'rgba(150, 175, 255, 0.5)';
    g.fillRect(0, horizon, w, Math.max(0.7, dot * 0.6));
    const shore = ['#ff3e5c', '#ffd66e', '#32eb78'];
    for (let x = 0, k = 0; x < w; x += S * 0.032, k++) {
      g.fillStyle = shore[k % shore.length];
      g.fillRect(x, horizon - dot * 1.5, dot * 1.5, dot * 1.5);
    }
  }

  // --- Frame parts --------------------------------------------------------

  private drawSky(time: number): void {
    const { ctx } = this;
    ctx.fillStyle = '#dfe6ff';
    for (const s of this.stars) {
      ctx.globalAlpha = 0.2 + 0.5 * (0.5 + 0.5 * Math.sin(time * s.speed + s.phase));
      ctx.fillRect(s.x * this.w, s.y * this.horizon * 0.86, s.size, s.size);
    }
  }

  private drawWheel(time: number): void {
    const { ctx, S } = this;
    const x = this.cx + S * Math.min(0.51, this.edge() - 0.13);
    const y = this.horizon - S * 0.155;
    const r = S * 0.112;
    ctx.globalAlpha = 0.45;
    ctx.strokeStyle = 'rgb(90, 130, 230)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x - r * 0.45, this.horizon);
    ctx.lineTo(x, y);
    ctx.lineTo(x + r * 0.45, this.horizon);
    ctx.stroke();
    ctx.globalAlpha = 0.16;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    const cabins = 12;
    for (let i = 0; i < cabins; i++) {
      const a = (i / cabins) * TAU + time * 0.12;
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
    }
    ctx.stroke();
    const colors = [this.glow.red, this.glow.green, this.glow.gold];
    for (let i = 0; i < cabins; i++) {
      const a = (i / cabins) * TAU + time * 0.12;
      this.sprite(colors[i % 3], x + Math.cos(a) * r, y + Math.sin(a) * r, S * 0.026, 0.85);
    }
  }

  /** Glittering reflection of whatever is currently shining above the water. */
  private drawWater(t: number): void {
    const { S, horizon } = this;
    const burst = t > BREAK ? 1.1 * Math.exp(-(t - BREAK) * 0.9) : 0.12;
    const tree = smooth((t - GATHER) / 1.5);
    const sparkle = clamp(burst + tree * 0.75, 0, 1);
    const spread = S * (0.3 + 0.35 * burst + 0.1 * tree);
    const depth = Math.min(this.h - horizon, S * 0.3);
    for (const r of this.ripples) {
      const y = horizon + 4 + r.y * depth;
      const x = this.cx + r.x * spread + Math.sin(t * 1.3 + r.phase) * 2;
      const flicker = 0.5 + 0.5 * Math.sin(t * 3.2 + r.phase * 3);
      const alpha = sparkle * flicker * (1 - r.y * 0.8) * (1 - Math.abs(r.x) * 0.7) * 0.75;
      this.line(r.color, alpha, x, y, x + r.len, y);
    }
  }

  private drawRocket(t: number): void {
    if (t >= BREAK) return;
    const { S } = this;
    const height = (at: number) => BURST_Y * (1 - Math.pow(1 - clamp(at / BREAK, 0, 1), 2.2));
    const y = this.horizon - height(t) * S;
    for (let k = 0; k < 60; k++) {
      const age = (k / 60) * 0.32;
      if (t - age < 0) break;
      const noise = Math.sin(k * 127.1 + Math.floor(t * 30) * 3.7) * 43758.5;
      const spread = (noise - Math.floor(noise) - 0.5) * S * 0.03 * (k / 60);
      const ty = this.horizon - height(t - age) * S + age * S * 0.1;
      this.line(GOLD_STEP, 0.9 * (1 - k / 60), this.cx + spread, ty, this.cx + spread, ty + 2.5);
    }
    this.sprite(this.glow.gold, this.cx, y, S * 0.36, 0.3);
    this.sprite(this.glow.white, this.cx, y, S * 0.07, 1);
  }

  private drawNeedles(t: number, show: number): void {
    if (t < BREAK) return;
    const { S, cx, horizon } = this;
    const age = t - BREAK;
    const grow = BURST_R * (1 - Math.exp(-age * 3.2));
    const fall = 0.035 * age * age;
    const rot = t * ROTATION_SPEED;
    const flash = Math.exp(-age * 5);

    if (age < 1.2) {
      this.sprite(this.glow.gold, cx, horizon - BURST_Y * S, S * 2.2, 0.5 * Math.exp(-age * 2.5));
      this.sprite(this.glow.white, cx, horizon - BURST_Y * S, S * 0.4, flash);
    }

    for (const n of this.needles) {
      const formed = smooth((t - GATHER - (1 - n.y) * 0.85) / 0.75);

      const a = n.a + rot + (1 - formed) * 1.6;
      const cos = Math.cos(a);
      let x = cos * n.r;
      let y = n.y;
      let z = Math.sin(a) * n.r;
      if (formed < 1) {
        const d = grow * n.rho;
        x = lerp(n.dx * d, x, formed);
        y = lerp(BURST_Y + n.dy * d - fall, y, formed);
        z = lerp(n.dz * d, z, formed);
      }

      const p = 1 / (1 - z * 0.14);
      const sx = cx + x * S * p;
      const sy = horizon - (y - z * TILT * formed) * S;
      const twinkle = 0.7 + 0.3 * Math.sin(t * n.speed + n.phase);

      // Sparks are dots, needles hang down and slightly outwards
      const len = lerp(1.8, n.len * S, formed);
      const ex = sx + (n.color < 0 ? cos * len * 0.35 * formed : 0);
      const ey = sy + len;

      let color = n.sparkColor;
      let alpha = n.base * twinkle * (age < 0.9 ? 1 : 0.85);
      if (color !== C_WHITE && color !== GOLD_STEP && age > 0.95) color = GOLD_STEP;
      if (formed > 0.25) {
        const lit = clamp(0.5 + z / (n.r * 1.7 + 0.01), 0.12, 1);
        alpha *= lerp(1, 0.25 + 0.6 * lit, formed);
        if (n.color >= 0) {
          color = n.color;
        } else {
          let gold = 1 - smooth((formed - 0.25) / 0.75);
          for (const at of SHIMMERS) {
            const band = 1 - Math.abs((show - at) * 1.5 - (1 - n.y)) / 0.17;
            if (band > 0) gold = Math.max(gold, band * 0.9);
          }
          // Fairy lights and the star warm up some of the front needles
          if (t > ORNAMENTS && n.base > 0.86) gold = Math.max(gold, 0.45 * lit);
          color = Math.round(gold * GOLD_STEP);
          alpha *= 1 + gold * 0.35;
        }
      }
      this.line(color, alpha, sx, sy, ex, ey);
    }
  }

  private drawFireworks(t: number): void {
    const { S } = this;
    const reach = Math.min(0.72, this.edge() - 0.14);
    for (const f of FIREWORKS) {
      const age = t - f.t;
      if (age < -0.6 || age > 2.2) continue;
      const x = this.cx + f.side * reach * S;
      const y = this.horizon - f.y * S;
      if (age < 0) {
        const ry = y - age * S * 0.7;
        this.line(GOLD_STEP, 0.5, x, ry, x, ry + S * 0.035);
        continue;
      }
      const fade = 1 - smooth((age - 0.7) / 1.5);
      const at = (when: number) => 0.2 * S * (1 - Math.exp(-when * 3.4));
      const r = at(age);
      const tail = at(Math.max(0, age - 0.07));
      const drop = S * 0.03 * age * age;
      for (const [dx, dy] of this.shell) {
        const px = x + dx * r;
        const py = y + dy * r + drop;
        this.line(f.color, fade * 0.95, px, py, x + dx * tail, y + dy * tail + drop - 1 - age * S * 0.008);
      }
      const glow = f.color === C_RED ? this.glow.red : f.color === C_LIME ? this.glow.green : this.glow.gold;
      this.sprite(glow, x, y, S * 0.9, 0.35 * Math.exp(-age * 4));
      this.sprite(this.glow.white, x, y, S * 0.16, Math.exp(-age * 7));
    }
  }

  private drawFountain(t: number): void {
    if (t < FOUNTAIN) return;
    const { S } = this;
    const y0 = this.horizon - S;
    for (const p of this.spray) {
      const age = t - FOUNTAIN - p.delay;
      if (age < 0 || age > 2.6) continue;
      const fade = Math.min(1, age * 6) * (1 - smooth((age - 1.5) / 1.1));
      let px = 0;
      let py = 0;
      for (let k = 0; k < 6; k++) {
        const s = Math.max(0, age - k * 0.055);
        const x = this.cx + Math.cos(p.a) * p.v * S * 1.25 * (1 - Math.exp(-s * 1.4));
        const y = y0 - (p.up * s * 1.5 - 0.2 * s * s) * S;
        if (k) this.line(C_WHITE, fade * (1 - k * 0.16), px, py, x, y);
        px = x;
        py = y;
      }
    }
  }

  private drawGifts(t: number): void {
    if (t < GIFTS) return;
    const { ctx, S } = this;
    ctx.globalCompositeOperation = 'source-over';
    this.giftBoxes().forEach((box, i) => {
      const p = clamp((t - this.gifts[i].at) / GIFT_DROP, 0, 1);
      if (p <= 0) return;
      let lift = (1 - bounce(p)) * 0.35;
      // Now and then a present hops, to show that it can be opened
      const hop = (t - GIFTS_READY - ((i * 5) % 12) * 0.5) % 6;
      if (hop > 0 && hop < 0.45) lift = 0.022 * Math.sin((hop / 0.45) * Math.PI);
      ctx.globalAlpha = Math.min(1, p * 4);
      ctx.drawImage(this.gifts[i].sprite, box.left, box.top - lift * S, box.width, box.height);
    });
    ctx.globalCompositeOperation = 'lighter';
  }

  private drawBulbs(t: number): void {
    if (t < LIGHTS) return;
    const { S } = this;
    const rot = t * ROTATION_SPEED;
    for (const b of this.bulbs) {
      const pop = popIn((t - LIGHTS - b.tier * 0.13) / 0.4);
      if (pop <= 0) continue;
      const tier = TIERS[b.tier];
      const z = Math.sin(b.a + rot) * tier.r;
      const [x, y] = this.project(Math.cos(b.a + rot) * tier.r, tier.tip - 0.018, z);
      const front = clamp(0.5 + z / (tier.r * 1.4), 0.15, 1);
      const blink = 0.72 + 0.28 * Math.sin(t * 3 + b.phase);
      this.sprite(b.sprite, x, y, S * 0.056 * pop, front * blink);
    }
  }

  private drawOrnaments(t: number): void {
    if (t < ORNAMENTS) return;
    const rot = t * ROTATION_SPEED;
    for (const o of this.ornaments) {
      const pop = popIn((t - o.at) / 0.45);
      if (pop <= 0) continue;
      const side = Math.sin(o.a + rot);
      const front = smooth((side + 0.15) / 0.5); // hidden by the branches at the back
      if (front <= 0) continue;
      const [x, y] = this.project(Math.cos(o.a + rot) * o.r, o.y, side * o.r);
      this.sprite(o.sprite, x, y, o.size * this.S * pop, front * 0.8);
    }
  }

  /** Two comets, silver and gold, spiralling up around the tree. */
  private drawRibbons(t: number): void {
    const { S } = this;
    const period = 3.8;
    const samples = 90;
    for (let i = 0; i < 2; i++) {
      const since = t - STAR - 0.2 - i * 0.25;
      if (since < 0) continue;
      const sprite = i ? this.glow.gold : this.glow.white;
      for (let k = 0; k < samples; k++) {
        const s = since - (k / samples) * 1.25;
        if (s < 0) break;
        const u = (s % period) / period;
        const y = 0.05 + u * 0.88;
        const a = u * TAU * 3.4 + i * Math.PI;
        const r = 0.5 * (1 - u) + 0.05;
        const z = Math.sin(a) * r;
        const [x, sy] = this.project(Math.cos(a) * r, y, z);
        const front = z < 0 ? 0.22 : 1;
        const ends = smooth(u / 0.06) * (1 - smooth((u - 0.93) / 0.07));
        const tail = 1 - k / samples;
        const jitter = Math.sin(k * 7.3) * S * 0.005 * (1 - tail);
        const size = k === 0 ? 0.075 : 0.009 + 0.018 * tail;
        this.sprite(sprite, x, sy + jitter, S * size, front * ends * tail);
      }
    }
  }

  private drawStar(t: number): void {
    if (t < STAR - 0.4) return;
    const { ctx, S, cx } = this;
    const y = this.horizon - S;
    const age = t - STAR;
    const size = popIn((age + 0.4) / 0.6);
    if (size <= 0) return;
    const pulse = 1 + 0.06 * Math.sin(t * 2.4);

    // Ignition flash and its ring of sparks
    if (age > 0) this.sprite(this.glow.gold, cx, y, S * 2.4, 0.6 * Math.exp(-age * 2.2));
    if (age > 0 && age < 1.2) {
      const fade = 1 - smooth(age / 1.2);
      for (let i = 0; i < 44; i++) {
        const a = (i / 44) * TAU;
        for (let k = 0; k < 7; k++) {
          const r = 0.4 * S * (1 - Math.exp(-Math.max(0, age - k * 0.045) * 3.5));
          this.sprite(this.glow.white, cx + Math.cos(a) * r, y + Math.sin(a) * r, S * 0.012, fade * (1 - k / 7));
        }
      }
    }

    this.sprite(this.glow.gold, cx, y, S * 0.55 * pulse, 0.38 * size);
    this.sprite(this.glow.white, cx, y, S * 0.13 * pulse, 0.55 * size);

    // Dotted cross flare
    for (let k = 1; k < 34; k++) {
      const d = k * S * 0.0078;
      const fade = (1 - k / 34) * size;
      const dot = S * (0.009 + 0.012 * (1 - k / 34));
      this.sprite(this.glow.gold, cx - d, y, dot, fade);
      this.sprite(this.glow.gold, cx + d, y, dot, fade);
      this.sprite(this.glow.gold, cx, y - d, dot, fade);
      if (k < 16) this.sprite(this.glow.gold, cx, y + d, dot, fade);
    }

    // Eight-pointed star
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#fffdf0';
    ctx.beginPath();
    for (let i = 0; i < 16; i++) {
      const r = S * 0.06 * pulse * size * (i % 2 ? 0.3 : i % 4 ? 0.72 : 1);
      const a = (i / 16) * TAU - Math.PI / 2;
      ctx.lineTo(cx + Math.cos(a) * r, y + Math.sin(a) * r);
    }
    ctx.closePath();
    ctx.fill();
  }

  /** Cheap glow: shrink the frame twice and add it back, smoothed by scaling. */
  private drawBloom(): void {
    const { ctx, bloomA, bloomB, w, h } = this;
    const a = bloomA.getContext('2d')!;
    const b = bloomB.getContext('2d')!;
    a.globalCompositeOperation = b.globalCompositeOperation = 'copy';
    a.drawImage(ctx.canvas, 0, 0, bloomA.width, bloomA.height);
    b.drawImage(bloomA, 0, 0, bloomB.width, bloomB.height);
    ctx.globalAlpha = 0.4;
    ctx.drawImage(bloomA, 0, 0, w, h);
    ctx.globalAlpha = 0.3;
    ctx.drawImage(bloomB, 0, 0, w, h);
    ctx.globalAlpha = 1;
  }

  // --- Helpers --------------------------------------------------------------

  /** Half the screen width in tree heights. */
  private edge(): number {
    return this.w / 2 / this.S;
  }

  private project(x: number, y: number, z: number): [number, number] {
    return [this.cx + (x * this.S) / (1 - z * 0.14), this.horizon - (y - z * TILT) * this.S];
  }

  private sprite(img: HTMLCanvasElement, x: number, y: number, size: number, alpha: number): void {
    if (alpha <= 0.01 || size <= 0) return;
    this.ctx.globalAlpha = Math.min(1, alpha);
    this.ctx.drawImage(img, x - size / 2, y - size / 2, size, size);
  }

  private line(color: number, alpha: number, x1: number, y1: number, x2: number, y2: number): void {
    const level = Math.min(ALPHA_LEVELS, Math.round(alpha * ALPHA_LEVELS));
    if (level > 0) this.lines[color * ALPHA_LEVELS + level - 1].push(x1, y1, x2, y2);
  }

  private flushLines(): void {
    const { ctx } = this;
    ctx.lineWidth = clamp(this.S * 0.002, 0.9, 2);
    this.lines.forEach((segments, i) => {
      if (!segments.length) return;
      ctx.globalAlpha = ((i % ALPHA_LEVELS) + 1) / ALPHA_LEVELS;
      ctx.strokeStyle = rgba(LINE_COLORS[Math.floor(i / ALPHA_LEVELS)], 1);
      ctx.beginPath();
      for (let k = 0; k < segments.length; k += 4) {
        // Very long paths get disproportionately slow to rasterise
        if (k && k % 400 === 0) {
          ctx.stroke();
          ctx.beginPath();
        }
        ctx.moveTo(segments[k], segments[k + 1]);
        ctx.lineTo(segments[k + 2], segments[k + 3]);
      }
      ctx.stroke();
      segments.length = 0;
    });
  }

  private times<T>(n: number, make: () => T): T[] {
    return Array.from({ length: n }, make);
  }
}

// --- Sprites ----------------------------------------------------------------

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return [canvas, canvas.getContext('2d')!];
}

function glowSprite(color: Rgb): HTMLCanvasElement {
  const [canvas, g] = makeCanvas(128, 128);
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
  grad.addColorStop(0.1, rgba(mixRgb(color, WHITE, 0.15), 0.95));
  grad.addColorStop(0.3, rgba(color, 0.55));
  grad.addColorStop(0.6, rgba(color, 0.1));
  grad.addColorStop(1, rgba(color, 0));
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  return canvas;
}

/** Glass ball made of dots, with a soft body and a highlight. */
function baubleSprite(color: Rgb): HTMLCanvasElement {
  const [canvas, g] = makeCanvas(96, 96);
  const body = g.createRadialGradient(40, 38, 2, 48, 48, 46);
  body.addColorStop(0, rgba(mixRgb(color, WHITE, 0.4), 0.9));
  body.addColorStop(0.35, rgba(color, 0.6));
  body.addColorStop(0.75, rgba(color, 0.35));
  body.addColorStop(1, rgba(color, 0));
  g.fillStyle = body;
  g.fillRect(0, 0, 96, 96);
  g.fillStyle = rgba(mixRgb(color, WHITE, 0.12), 0.9);
  for (const [x, y, z] of fibonacciSphere(110)) {
    if (z > 0) g.fillRect(48 + x * 34, 48 + y * 34, 2.4, 2.4);
  }
  return canvas;
}

function snowflakeSprite(): HTMLCanvasElement {
  const [canvas, g] = makeCanvas(128, 128);
  g.translate(64, 64);
  g.strokeStyle = 'rgba(215, 235, 255, 0.95)';
  g.lineWidth = 3.4;
  g.lineCap = 'round';
  g.shadowColor = 'rgba(150, 200, 255, 0.9)';
  g.shadowBlur = 8;
  for (let i = 0; i < 6; i++) {
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(0, -52);
    for (const [at, len] of [[20, 11], [34, 13]]) {
      g.moveTo(-len, -at - len);
      g.lineTo(0, -at);
      g.lineTo(len, -at - len);
    }
    g.stroke();
    g.rotate(TAU / 6);
  }
  return canvas;
}

/** Box with a wire-grid texture and a bow, GIFT_ASPECT times as high as wide. */
function giftSprite(box: Rgb, bow: Rgb): HTMLCanvasElement {
  const [canvas, g] = makeCanvas(128, Math.round(128 * GIFT_ASPECT));
  const top = 55;
  g.fillStyle = rgba(mixRgb(box, [10, 10, 20], 0.55), 1);
  g.fillRect(8, top, 112, 116);
  g.strokeStyle = rgba(box, 0.75);
  g.lineWidth = 2;
  g.beginPath();
  for (let d = 0; d <= 112; d += 14) {
    g.moveTo(8 + d, top);
    g.lineTo(8 + d, 171);
    g.moveTo(8, top + d);
    g.lineTo(120, top + d);
  }
  g.stroke();
  g.fillStyle = rgba(box, 0.9);
  g.fillRect(3, top - 4, 122, 22);
  g.fillStyle = rgba(bow, 0.95);
  g.fillRect(56, top - 4, 16, 175);
  g.strokeStyle = rgba(bow, 1);
  g.lineWidth = 7;
  for (const side of [-1, 1]) {
    g.beginPath();
    g.ellipse(64 + side * 21, 34, 21, 12, side * -0.5, 0, TAU);
    g.stroke();
  }
  return canvas;
}

// --- Maths --------------------------------------------------------------------

/** Height of a tier's branch at `u` (0 = trunk, 1 = tip): steep, then flaring out. */
function tierY(i: number, u: number): number {
  const { top, tip } = TIERS[i];
  return tip + (top - tip) * Math.pow(1 - u, 1.7);
}

function fibonacciSphere(n: number): [number, number, number][] {
  return Array.from({ length: n }, (_, i) => {
    const y = 1 - (2 * (i + 0.5)) / n;
    const r = Math.sqrt(1 - y * y);
    const a = i * 2.39996;
    return [Math.cos(a) * r, y, Math.sin(a) * r];
  });
}

function seededRandom(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let x = Math.imul(s ^ (s >>> 15), 1 | s);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

/** Fisher-Yates, in place. */
function shuffle<T>(items: T[]): T[] {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function smooth(v: number): number {
  const x = clamp(v, 0, 1);
  return x * x * (3 - 2 * x);
}

/** 0 -> 1 with a small overshoot. */
function popIn(v: number): number {
  const x = clamp(v, 0, 1) - 1;
  return v <= 0 ? 0 : 1 + 2.7 * x * x * x + 1.7 * x * x;
}

function bounce(x: number): number {
  if (x < 0.55) return (x / 0.55) ** 2;
  if (x < 0.85) return 1 - 0.18 * (1 - ((x - 0.7) / 0.15) ** 2);
  return 1 - 0.04 * (1 - ((x - 0.925) / 0.075) ** 2);
}

function mixRgb(a: Rgb, b: Rgb, t: number): Rgb {
  return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
}

function rgba([r, g, b]: Rgb, alpha: number): string {
  return `rgba(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)}, ${alpha})`;
}
