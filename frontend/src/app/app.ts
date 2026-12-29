import { Component, OnInit, inject, signal } from '@angular/core';
import { forkJoin } from 'rxjs';
import { AboutTabComponent } from './about-tab.component';
import { ApiService } from './api.service';
import { LogoComponent, MedaiLogoComponent } from './brand.component';
import { ComparisonTabComponent } from './comparison-tab.component';
import { HomeTabComponent } from './home-tab.component';
import { LiveTestTabComponent } from './live-test-tab.component';
import { FeatureStat, ModelsResponse, Sample, ShapImportanceItem } from './models';

type Tab = 'home' | 'live' | 'compare' | 'about';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [
    HomeTabComponent,
    LiveTestTabComponent,
    ComparisonTabComponent,
    AboutTabComponent,
    LogoComponent,
    MedaiLogoComponent,
  ],
  template: `
    <div class="min-h-screen p-3 sm:p-5">
      <div class="mx-auto flex max-w-[1500px] flex-col gap-5 lg:flex-row lg:items-start">
        <!-- SIDEBAR -->
        <aside class="cs-card flex flex-col gap-6 p-5 lg:sticky lg:top-5 lg:min-h-[calc(100vh-2.5rem)] lg:w-64 lg:shrink-0">
          <button type="button" class="text-left" (click)="tab.set('home')" aria-label="CancerStalker home">
            <cs-logo [size]="36" />
          </button>

          <nav aria-label="Main navigation" class="flex gap-2 overflow-x-auto lg:flex-col">
            @for (t of tabs; track t.id) {
              <button
                type="button"
                (click)="tab.set(t.id)"
                [attr.aria-current]="tab() === t.id ? 'page' : null"
                class="flex shrink-0 items-center gap-3 rounded-2xl px-4 py-3 text-sm font-medium transition focus:outline-none focus-visible:ring-2 focus-visible:ring-cs-pink"
                [class.bg-cs-navy]="tab() === t.id"
                [class.text-white]="tab() === t.id"
                [class.shadow-lg]="tab() === t.id"
                [class.text-slate-600]="tab() !== t.id"
                [class.hover:bg-cs-mist]="tab() !== t.id"
              >
                <span aria-hidden="true" class="text-base">{{ t.icon }}</span>
                <span>{{ t.label }}</span>
              </button>
            }
          </nav>

          <div class="mt-auto hidden space-y-4 lg:block">
            <div class="rounded-2xl bg-cs-mist p-4">
              <div class="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Model status</div>
              @if (apiError()) {
                <div class="mt-2 flex items-center gap-2 text-sm font-medium text-rose-700">
                  <span class="h-2 w-2 rounded-full bg-rose-500"></span> API offline
                </div>
              } @else {
                <div class="mt-2 flex items-center gap-2 text-sm font-medium text-cs-navy">
                  <span class="cs-live-dot"></span> {{ loading() ? 'Connecting…' : 'Online' }}
                </div>
                <div class="mt-1 text-xs text-slate-500">Final ANN · 30 neurons · threshold 0.20</div>
              }
            </div>
            <div class="rounded-2xl bg-gradient-to-br from-cs-navy to-[#2a1950] p-4 text-white">
              <medai-logo tone="light" [size]="30" />
              <p class="mt-2 text-xs text-white/70">
                Team MEDAI · ESPRIT, Advanced Machine Learning. Educational project, not for clinical use.
              </p>
            </div>
          </div>
        </aside>

        <!-- MAIN -->
        <main class="min-w-0 flex-1">
          @if (tab() !== 'home') {
            <header class="mb-5 flex flex-wrap items-end justify-between gap-3 px-1">
              <div>
                <div class="text-xs font-semibold uppercase tracking-wider text-cs-pink">CancerStalker</div>
                <h1 class="text-2xl font-bold text-cs-navy sm:text-3xl">{{ current().title }}</h1>
                <p class="text-sm text-slate-500">{{ current().subtitle }}</p>
              </div>
              <span class="cs-pill bg-white text-slate-600 shadow-sm">Educational demo, not a diagnosis</span>
            </header>
          }

          @if (tab() === 'home') {
            <app-home-tab (go)="tab.set($event)" />
          } @else if (loading()) {
            <div class="cs-card p-10 text-center text-sm text-slate-500">Loading models and patient data…</div>
          } @else if (apiError()) {
            <div role="alert" class="cs-card border-rose-200 p-8 text-sm text-rose-900">
              <h2 class="text-lg font-semibold">API unreachable</h2>
              <p class="mt-1">
                Could not connect to <code>{{ apiUrl }}</code> ({{ apiError() }}). Make sure the FastAPI server is
                running (<code>docker compose up --build</code>).
              </p>
            </div>
          } @else {
            @if (tab() === 'live') {
              <app-live-test-tab [features]="features()" [stats]="stats()" [samples]="samples()" />
            }
            @if (tab() === 'compare' && modelsData(); as md) {
              <app-comparison-tab [data]="md" />
            }
            @if (tab() === 'about') {
              <app-about-tab [importance]="importance()" />
            }
          }

          <footer class="mt-8 flex flex-wrap items-center justify-center gap-2 pb-4 text-xs text-slate-500">
            <cs-logo [size]="18" [wordmark]="false" /> CancerStalker · designed &amp; built by
            <medai-logo [size]="18" />
          </footer>
        </main>
      </div>
    </div>
  `,
})
export class App implements OnInit {
  private readonly api = inject(ApiService);

  readonly apiUrl = '/api';
  readonly tabs: Array<{ id: Tab; label: string; icon: string; title: string; subtitle: string }> = [
    { id: 'home', label: 'Home', icon: '🏠', title: 'Home', subtitle: '' },
    {
      id: 'live',
      label: 'Live Analysis',
      icon: '🔬',
      title: 'Live analysis',
      subtitle: 'Load a patient, move the measurements, and see the prediction and its explanation update live.',
    },
    {
      id: 'compare',
      label: 'Model Comparison',
      icon: '📊',
      title: 'Model comparison',
      subtitle: 'Our ANN against the paper’s model and five classical models, on the same 114 test patients.',
    },
    {
      id: 'about',
      label: 'About & XAI',
      icon: '💡',
      title: 'About & explainable AI',
      subtitle: 'What the model looks at globally, our method, and its limits.',
    },
  ];

  readonly tab = signal<Tab>('home');
  readonly loading = signal(true);
  readonly apiError = signal<string | null>(null);

  readonly features = signal<string[]>([]);
  readonly stats = signal<Record<string, FeatureStat>>({});
  readonly samples = signal<Sample[]>([]);
  readonly modelsData = signal<ModelsResponse | null>(null);
  readonly importance = signal<ShapImportanceItem[]>([]);

  current() {
    return this.tabs.find((t) => t.id === this.tab())!;
  }

  ngOnInit(): void {
    forkJoin({
      fRes: this.api.fetchFeatures(),
      stRes: this.api.fetchFeatureStats(),
      saRes: this.api.fetchSamples(true),
      mRes: this.api.fetchModels(),
      impRes: this.api.fetchImportance(),
    }).subscribe({
      next: ({ fRes, stRes, saRes, mRes, impRes }) => {
        this.features.set(fRes.features);
        this.stats.set(stRes.stats);
        this.samples.set(saRes.samples);
        this.modelsData.set(mRes);
        this.importance.set(impRes.importance);
        this.loading.set(false);
      },
      error: (err) => {
        this.apiError.set(err?.message || 'API unreachable');
        this.loading.set(false);
      },
    });
  }
}
