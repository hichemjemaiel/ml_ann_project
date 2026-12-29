import { Component, ElementRef, ViewChild, effect, input } from '@angular/core';
import { Chart, registerables } from 'chart.js';
import { ShapImportanceItem } from './models';
import { LogoComponent, MedaiLogoComponent } from './brand.component';

/** Add your team members here (name + role) to show them on the About page. */
export const TEAM: Array<{ name: string; role: string }> = [];

Chart.register(...registerables);

@Component({
  selector: 'app-about-tab',
  standalone: true,
  imports: [LogoComponent, MedaiLogoComponent],
  template: `
    <div class="space-y-6">
      <section class="cs-card p-6 ring-2 ring-cs-pink/40">
        <div class="flex flex-wrap items-center gap-3">
          <span class="cs-xai-badge">Our innovation</span>
          <h2 class="text-lg font-semibold text-cs-navy">Explainable AI, in three sentences</h2>
        </div>
        <div class="mt-4 grid grid-cols-1 gap-4 md:grid-cols-3">
          <div class="rounded-2xl bg-cs-mist p-4 text-sm text-slate-700">
            <div class="font-display text-2xl font-bold text-cs-pink">1</div>
            A neural network is usually a black box: it says “malignant” without saying why.
          </div>
          <div class="rounded-2xl bg-cs-mist p-4 text-sm text-slate-700">
            <div class="font-display text-2xl font-bold text-cs-pink">2</div>
            SHAP splits each prediction into the share of every measurement: pink pushes toward cancer, teal toward benign.
          </div>
          <div class="rounded-2xl bg-cs-mist p-4 text-sm text-slate-700">
            <div class="font-display text-2xl font-bold text-cs-pink">3</div>
            The doctor can check that the reasons make sense, and understand the errors: the 2 missed cancers looked benign.
          </div>
        </div>
      </section>

      <section class="cs-card p-5">
        <h2 class="text-lg font-semibold text-slate-900">Methodology Summary</h2>
        <ul class="mt-2 list-disc space-y-1.5 pl-5 text-sm text-slate-700">
          <li>
            <strong>Dataset:</strong> Wisconsin Diagnostic Breast Cancer (WDBC), 569 patients, 30 nuclear features,
            stratified 80/20 split (455 train / 114 test), <code>SEED = 42</code>.
          </li>
          <li>
            <strong>Taguchi L9 vs Grid Search:</strong> Taguchi L9 (50 trainings) achieved CV F1 = 0.9702 ± 0.0134
            (rank 7 / 81), very close to full Grid Search (405 trainings, CV F1 = 0.9733 ± 0.0178) with 8x fewer trainings.
          </li>
          <li>
            <strong>Decision threshold:</strong> Lowering the ANN threshold from 0.50 to 0.20 (chosen on training OOF
            probabilities) reduced missed cancers on the test set from 3 to 2 with 0 false alarms.
          </li>
        </ul>
      </section>

      <section class="cs-card p-5">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <h3 class="text-base font-semibold text-slate-900">Global SHAP Feature Importance (Top 10)</h3>
          <span class="rounded bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700">
            Global across 114 test patients — not an explanation of the current prediction
          </span>
        </div>
        <div class="mt-4 h-72 w-full">
          <canvas #chartCanvas></canvas>
        </div>
      </section>

      <section class="cs-card p-5">
        <h3 class="text-base font-semibold text-slate-900">Limitations</h3>
        <ul class="mt-2 list-disc space-y-1.5 pl-5 text-sm text-slate-700">
          <li>Small single-hospital dataset (569 patients; 114 in test, where 1 error shifts accuracy by ~0.9%).</li>
          <li>Strongly correlated features (radius, perimeter, area at r ≈ 0.99) share SHAP importance.</li>
          <li>SHAP explains what the model uses, not clinical causality.</li>
          <li>5-fold cross-validation was run once (not repeated CV).</li>
          <li>Today the 30 measurements are entered by hand; next step: extract them automatically from the image.</li>
        </ul>
      </section>

      <section class="overflow-hidden rounded-[28px] bg-gradient-to-br from-cs-navy to-[#2a1950] p-6 text-white">
        <div class="flex flex-wrap items-center justify-between gap-4">
          <div class="flex items-center gap-4">
            <medai-logo tone="light" [size]="48" [wordmark]="false" />
            <div>
              <div class="font-display text-2xl font-bold tracking-[0.18em]">MEDAI</div>
              <div class="text-sm text-white/70">The team behind CancerStalker · ESPRIT, Advanced Machine Learning</div>
            </div>
          </div>
          <cs-logo tone="light" [size]="34" />
        </div>
        @if (team.length > 0) {
          <div class="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            @for (m of team; track m.name) {
              <div class="cs-glass p-3 text-center">
                <div
                  class="font-display mx-auto grid h-11 w-11 place-items-center rounded-full bg-gradient-to-br from-[#7c5cff] to-[#e0457b] font-bold"
                >
                  {{ initials(m.name) }}
                </div>
                <div class="mt-2 text-sm font-semibold">{{ m.name }}</div>
                <div class="text-[11px] text-white/60">{{ m.role }}</div>
              </div>
            }
          </div>
        }
      </section>
    </div>
  `,
})
export class AboutTabComponent {
  readonly importance = input.required<ShapImportanceItem[]>();
  readonly team = TEAM;
  initials(name: string): string {
    return name.split(/\s+/).map((p) => p[0]).join('').slice(0, 2).toUpperCase();
  }

  @ViewChild('chartCanvas') private chartCanvas?: ElementRef<HTMLCanvasElement>;
  private chart?: Chart;

  constructor() {
    effect(() => {
      const items = this.importance().slice(0, 10);
      queueMicrotask(() => this.renderChart(items));
    });
  }

  private renderChart(items: ShapImportanceItem[]): void {
    const canvas = this.chartCanvas?.nativeElement;
    if (!canvas || items.length === 0) return;

    this.chart?.destroy();
    const reversed = [...items].reverse();
    this.chart = new Chart(canvas, {
      type: 'bar',
      data: {
        labels: reversed.map((i) => i.feature),
        datasets: [
          {
            label: 'Mean |SHAP|',
            data: reversed.map((i) => Number(Number(i.mean_abs_shap).toFixed(4))),
            backgroundColor: '#e0457b',
          },
        ],
      },
      options: {
        indexAxis: 'y',
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
        },
        scales: {
          x: {
            beginAtZero: true,
            grid: { color: '#e2e8f0' },
            ticks: { font: { size: 11 } },
          },
          y: {
            grid: { display: false },
            ticks: { font: { size: 11 } },
          },
        },
      },
    });
  }
}
