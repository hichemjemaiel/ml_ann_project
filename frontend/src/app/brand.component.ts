import { Component, input } from '@angular/core';

/**
 * CancerStalker logo: a targeting lens (the "stalker") around a pink awareness ribbon.
 * `tone="light"` is for dark backgrounds.
 */
@Component({
  selector: 'cs-logo',
  standalone: true,
  template: `
    <span class="inline-flex items-center gap-2.5">
      <svg
        [attr.width]="size()"
        [attr.height]="size()"
        viewBox="0 0 120 120"
        role="img"
        aria-label="CancerStalker logo"
      >
        <defs>
          <linearGradient id="csRibbon" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stop-color="#ff7aa8" />
            <stop offset="1" stop-color="#d6286b" />
          </linearGradient>
        </defs>
        <!-- lens -->
        <circle cx="52" cy="52" r="40" fill="none" [attr.stroke]="ink()" stroke-width="8" />
        <!-- targeting ticks -->
        <g [attr.stroke]="ink()" stroke-width="5" stroke-linecap="round">
          <line x1="52" y1="4" x2="52" y2="14" />
          <line x1="52" y1="90" x2="52" y2="100" />
          <line x1="4" y1="52" x2="14" y2="52" />
          <line x1="90" y1="52" x2="100" y2="52" />
        </g>
        <!-- handle -->
        <line x1="82" y1="82" x2="108" y2="108" [attr.stroke]="ink()" stroke-width="12" stroke-linecap="round" />
        <!-- ribbon -->
        <path
          d="M36 82 L52 56 C64 40 63 24 52 23 C41 24 40 40 52 56 L68 82"
          fill="none"
          stroke="url(#csRibbon)"
          stroke-width="9"
          stroke-linecap="round"
          stroke-linejoin="round"
        />
        <path d="M52 56 L68 82" fill="none" stroke="#b81d5b" stroke-width="9" stroke-linecap="round" />
      </svg>
      @if (wordmark()) {
        <span class="font-display text-[1.35em] font-bold leading-none tracking-tight">
          <span [style.color]="ink()">Cancer</span><span class="text-cs-pink">Stalker</span>
        </span>
      }
    </span>
  `,
})
export class LogoComponent {
  readonly size = input(40);
  readonly wordmark = input(true);
  readonly tone = input<'dark' | 'light'>('dark');
  ink(): string {
    return this.tone() === 'light' ? '#ffffff' : '#0f1b3d';
  }
}

/** MEDAI team mark: a rounded tile with an "M" drawn as a heartbeat line. */
@Component({
  selector: 'medai-logo',
  standalone: true,
  template: `
    <span class="inline-flex items-center gap-2">
      <svg [attr.width]="size()" [attr.height]="size()" viewBox="0 0 64 64" role="img" aria-label="MEDAI logo">
        <defs>
          <linearGradient id="medaiTile" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stop-color="#7c5cff" />
            <stop offset="1" stop-color="#e0457b" />
          </linearGradient>
        </defs>
        <rect x="2" y="2" width="60" height="60" rx="18" fill="url(#medaiTile)" />
        <path
          d="M10 38 H18 L23 20 L32 40 L41 20 L46 38 H54"
          fill="none"
          stroke="#fff"
          stroke-width="5"
          stroke-linecap="round"
          stroke-linejoin="round"
        />
      </svg>
      @if (wordmark()) {
        <span class="font-display font-bold tracking-[0.18em]" [class.text-white]="tone() === 'light'">MEDAI</span>
      }
    </span>
  `,
})
export class MedaiLogoComponent {
  readonly size = input(28);
  readonly wordmark = input(true);
  readonly tone = input<'dark' | 'light'>('dark');
}
