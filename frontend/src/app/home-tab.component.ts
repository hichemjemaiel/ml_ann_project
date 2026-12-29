import { Component, output } from '@angular/core';
import { CellSceneComponent } from './cell-scene.component';
import { LogoComponent, MedaiLogoComponent } from './brand.component';

@Component({
  selector: 'app-home-tab',
  standalone: true,
  imports: [CellSceneComponent, LogoComponent, MedaiLogoComponent],
  template: `
    <div class="space-y-6">
      <!-- HERO -->
      <section class="cs-hero-bg relative overflow-hidden rounded-[32px] text-white">
        <cs-cell-scene mode="hero" class="absolute inset-0" />
        <div
          class="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#0b1330] via-[#0b1330]/70 to-transparent"
        ></div>

        <div class="relative z-10 flex min-h-[520px] flex-col justify-between gap-10 p-7 sm:p-10 lg:p-12">
          <div class="flex items-center justify-between">
            <cs-logo tone="light" [size]="38" />
            <span class="cs-pill cs-glass text-white/90"><span class="cs-live-dot"></span> Model online</span>
          </div>

          <div class="max-w-xl">
            <span class="cs-xai-badge cs-rise">★ Explainable AI</span>
            <h1 class="cs-rise cs-delay-1 mt-4 text-4xl font-bold leading-[1.08] sm:text-6xl">
              See the cancer.<br />
              <span class="cs-gradient-text">Understand the decision.</span>
            </h1>
            <p class="cs-rise cs-delay-2 mt-5 max-w-lg text-base text-white/75 sm:text-lg">
              CancerStalker is a second-opinion assistant for breast tumour analysis. It says whether a tumour looks
              <strong class="text-white">malignant or benign</strong> and, above all, <strong class="text-white">why</strong>.
            </p>
            <div class="cs-rise cs-delay-3 mt-8 flex flex-wrap gap-3">
              <button type="button" class="cs-btn-primary" (click)="go.emit('live')">
                Start a live analysis <span aria-hidden="true">→</span>
              </button>
              <button type="button" class="cs-btn-ghost" (click)="go.emit('compare')">See the evidence</button>
            </div>
          </div>

          <div class="cs-rise cs-delay-4 flex flex-wrap items-end justify-between gap-4">
            <div class="cs-glass cs-float hidden max-w-xs p-4 sm:block">
              <div class="text-[11px] font-semibold uppercase tracking-wider text-white/60">Why this prediction?</div>
              <div class="mt-2 space-y-2 text-xs">
                @for (d of demoDrivers; track d.name) {
                  <div class="flex items-center gap-2">
                    <span class="w-28 truncate text-white/80">{{ d.name }}</span>
                    <span class="h-2 rounded-full" [style.width.px]="d.w" [style.background]="d.c"></span>
                  </div>
                }
              </div>
            </div>
            <div class="flex items-center gap-2 text-xs text-white/60">
              Designed &amp; built by <medai-logo tone="light" [size]="22" />
            </div>
          </div>
        </div>
      </section>

      <!-- KPIs -->
      <section class="grid grid-cols-2 gap-4 lg:grid-cols-4">
        @for (k of kpis; track k.label; let i = $index) {
          <div class="cs-card cs-lift cs-rise p-5" [class]="'cs-delay-' + (i + 1)">
            <div class="text-xs font-medium text-slate-500">{{ k.label }}</div>
            <div class="font-display mt-2 text-3xl font-bold text-cs-navy sm:text-4xl">{{ k.value }}</div>
            <div class="mt-1 text-xs text-slate-500">{{ k.note }}</div>
          </div>
        }
      </section>

      <!-- PILLARS -->
      <section class="grid grid-cols-1 gap-4 md:grid-cols-3">
        @for (p of pillars; track p.title) {
          <div class="cs-card cs-lift p-6" [class.ring-2]="p.star" [class.ring-cs-pink]="p.star">
            <div class="flex items-center justify-between">
              <div
                class="grid h-12 w-12 place-items-center rounded-2xl text-2xl"
                [style.background]="p.bg"
                aria-hidden="true"
              >
                {{ p.icon }}
              </div>
              @if (p.star) {
                <span class="cs-xai-badge">Our innovation</span>
              }
            </div>
            <h3 class="mt-4 text-xl font-semibold text-cs-navy">{{ p.title }}</h3>
            <p class="mt-2 text-sm leading-relaxed text-slate-600">{{ p.text }}</p>
          </div>
        }
      </section>

      <!-- HOW IT WORKS + PAPER VS US -->
      <section class="grid grid-cols-1 gap-4 lg:grid-cols-5">
        <div class="cs-card p-6 lg:col-span-2">
          <h2 class="text-lg font-semibold text-cs-navy">How it works</h2>
          <ol class="mt-4 space-y-4">
            @for (s of steps; track s.title; let i = $index) {
              <li class="flex gap-4">
                <span
                  class="font-display grid h-9 w-9 shrink-0 place-items-center rounded-full bg-cs-navy text-sm font-bold text-white"
                  >{{ i + 1 }}</span
                >
                <div>
                  <div class="font-semibold text-cs-navy">{{ s.title }}</div>
                  <div class="text-sm text-slate-600">{{ s.text }}</div>
                </div>
              </li>
            }
          </ol>
          <button type="button" class="cs-btn-primary mt-6" (click)="go.emit('live')">Try it now →</button>
        </div>

        <div class="cs-card p-6 lg:col-span-3">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <h2 class="text-lg font-semibold text-cs-navy">Original paper vs CancerStalker</h2>
            <span class="text-xs text-slate-500">Rahman et al., PeerJ CS 2021</span>
          </div>
          <div class="mt-4 overflow-hidden rounded-2xl border border-slate-100">
            <table class="w-full text-left text-sm">
              <thead class="bg-cs-mist text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th class="px-4 py-3 font-semibold"></th>
                  <th class="px-4 py-3 font-semibold">Paper</th>
                  <th class="px-4 py-3 font-semibold text-cs-pink">CancerStalker</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-100">
                @for (r of versus; track r.what) {
                  <tr>
                    <td class="px-4 py-3 font-medium text-cs-navy">{{ r.what }}</td>
                    <td class="px-4 py-3 text-slate-500">{{ r.paper }}</td>
                    <td class="px-4 py-3 font-medium text-cs-ink">{{ r.us }}</td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <p class="pb-2 text-center text-xs text-slate-500">
        Educational project, not for clinical use. CancerStalker is a decision-support demo, not a diagnosis.
      </p>
    </div>
  `,
})
export class HomeTabComponent {
  readonly go = output<'live' | 'compare' | 'about'>();

  readonly demoDrivers = [
    { name: 'worst texture', w: 120, c: '#e0457b' },
    { name: 'mean concavity', w: 92, c: '#e0457b' },
    { name: 'worst symmetry', w: 88, c: '#e0457b' },
    { name: 'compactness error', w: 46, c: '#2dd4bf' },
  ];

  readonly kpis = [
    { label: 'Test accuracy', value: '98.2%', note: '114 unseen patients' },
    { label: 'Cancers detected', value: '40 / 42', note: 'Safety threshold 0.20' },
    { label: 'False alarms', value: '0', note: 'Precision 100%' },
    { label: 'Faster tuning', value: '8×', note: 'Taguchi: 50 vs 405 trainings' },
  ];

  readonly pillars = [
    {
      icon: '🔍',
      bg: '#ffe4ee',
      title: 'Detect',
      text: 'A neural network trained on 30 cell-nucleus measurements flags tumours that look malignant.',
      star: false,
    },
    {
      icon: '💡',
      bg: '#ece6ff',
      title: 'Explain',
      text: 'For every patient, SHAP shows which measurements pushed toward cancer and which toward benign. The doctor stays in control.',
      star: true,
    },
    {
      icon: '🛡️',
      bg: '#dcfce7',
      title: 'Secure',
      text: 'A safety threshold, chosen on training data only, catches more cancers without adding false alarms.',
      star: false,
    },
  ];

  readonly steps = [
    { title: 'Enter the measurements', text: 'Load a patient or adjust the 30 nucleus features.' },
    { title: 'The ANN predicts', text: 'Probability of malignancy, compared with the 0.20 safety threshold.' },
    { title: 'SHAP explains', text: 'See the top features behind the decision, patient by patient.' },
  ];

  readonly versus = [
    { what: 'Accuracy', paper: '98.8% on one split', us: '98.2% on test, checked by 5-fold CV' },
    { what: 'Proven reliability', paper: 'No std, no stats test', us: '5-fold CV + McNemar test' },
    { what: 'Tuning method', paper: 'Trial and error', us: 'Real Taguchi L9, 8× cheaper' },
    { what: 'Explanation', paper: '✗ None', us: '✓ SHAP for every patient' },
    { what: 'Safety mode', paper: '✗', us: '✓ Fewer missed cancers' },
    { what: 'Usable app', paper: '✗', us: '✓ Web app + API + Docker' },
  ];
}
