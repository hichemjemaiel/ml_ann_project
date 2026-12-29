import { DecimalPipe } from '@angular/common';
import { Component, ElementRef, ViewChild, computed, effect, input, signal } from '@angular/core';
import { Chart, Plugin, registerables } from 'chart.js';
import { ModelMetric, ModelsResponse } from './models';

Chart.register(...registerables);

type SortKey = 'name' | 'cv_f1_mean' | 'test_accuracy' | 'test_recall' | 'test_f1' | 'test_roc_auc' | 'fn';

const ROC_COLORS = ['#e0457b', '#7c5cff', '#059669', '#d97706', '#dc2626', '#0ea5e9', '#475569'];

function recomputeAtThreshold(probs: number[], yTest: number[], thr: number) {
  let tp = 0, fp = 0, tn = 0, fn = 0;
  for (let i = 0; i < probs.length; i++) {
    const pred = probs[i] >= thr ? 1 : 0;
    const y = yTest[i];
    if (pred === 1 && y === 1) tp++;
    else if (pred === 1 && y === 0) fp++;
    else if (pred === 0 && y === 0) tn++;
    else fn++;
  }
  const acc = (tp + tn) / probs.length;
  const prec = tp + fp > 0 ? tp / (tp + fp) : 0;
  const rec = tp + fn > 0 ? tp / (tp + fn) : 0;
  const f1 = prec + rec > 0 ? (2 * prec * rec) / (prec + rec) : 0;
  return { acc, prec, rec, f1, fn, fp, tn, tp };
}

const errorBarPlugin: Plugin<'bar'> = {
  id: 'cvErrorBars',
  afterDatasetsDraw(chart) {
    const meta = chart.getDatasetMeta(0);
    const dataset = chart.data.datasets[0] as { errorBars?: number[] } | undefined;
    const errs = dataset?.errorBars;
    if (!errs || !meta?.data) return;

    const { ctx, scales } = chart;
    const yScale = scales['y'];
    if (!yScale) return;

    ctx.save();
    ctx.strokeStyle = '#1e1b4b';
    ctx.lineWidth = 1.5;

    meta.data.forEach((bar, i) => {
      const val = Number(chart.data.datasets[0].data[i]);
      const err = errs[i] ?? 0;
      const topY = yScale.getPixelForValue(val + err);
      const botY = yScale.getPixelForValue(val - err);
      const x = bar.x;

      ctx.beginPath();
      ctx.moveTo(x, topY);
      ctx.lineTo(x, botY);
      ctx.moveTo(x - 4, topY);
      ctx.lineTo(x + 4, topY);
      ctx.moveTo(x - 4, botY);
      ctx.lineTo(x + 4, botY);
      ctx.stroke();
    });

    ctx.restore();
  },
};

@Component({
  selector: 'app-comparison-tab',
  standalone: true,
  imports: [DecimalPipe],
  template: `
    <div class="space-y-6">
      <div class="rounded-[28px] border border-sky-200 bg-sky-50 p-5 text-sm text-sky-950">
        <strong>Honest model comparison:</strong> All models are compared at threshold <strong>0.50</strong> by default.
        The ANN is <strong>not significantly better</strong> than Logistic Regression, SVM (RBF), KNN, or Random Forest
        (McNemar p &gt; 0.05), and Logistic Regression achieves a higher test ROC-AUC (0.9960 vs 0.9927).
      </div>

      <section class="cs-card p-5">
        <h2 class="mb-3 text-lg font-semibold text-slate-900">Model Comparison (Threshold 0.50)</h2>
        <div class="overflow-x-auto">
          <table class="min-w-full text-left text-xs sm:text-sm">
            <thead class="border-b border-slate-200 bg-slate-50 text-slate-700">
              <tr>
                @for (col of columns; track col.key) {
                  <th class="px-3 py-2">
                    <button
                      type="button"
                      (click)="handleSort(col.key)"
                      class="font-semibold hover:text-pink-700 focus:outline-none focus:underline"
                    >
                      {{ col.label }} {{ sortKey() === col.key ? (sortAsc() ? '↑' : '↓') : '' }}
                    </button>
                  </th>
                }
                <th class="px-3 py-2 font-semibold">False Alarms (FP)</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100">
              @for (m of sortedModels(); track m.name) {
                <tr class="hover:bg-slate-50">
                  <td class="px-3 py-2 font-medium text-slate-900">{{ m.name }}</td>
                  <td class="px-3 py-2">
                    {{ m.cv_f1_mean | number: '1.4-4' }} ± {{ m.cv_f1_std | number: '1.4-4' }}
                  </td>
                  <td class="px-3 py-2">{{ m.test_accuracy | number: '1.4-4' }}</td>
                  <td class="px-3 py-2">{{ m.test_recall | number: '1.4-4' }}</td>
                  <td class="px-3 py-2">{{ m.test_f1 | number: '1.4-4' }}</td>
                  <td class="px-3 py-2">{{ m.test_roc_auc | number: '1.4-4' }}</td>
                  <td class="px-3 py-2 font-semibold text-rose-700">{{ m.fn }}</td>
                  <td class="px-3 py-2">{{ m.fp }}</td>
                </tr>
              }
              @if (annGrid(); as ann) {
                @if (annAt020(); as a020) {
                  <tr class="bg-pink-50/70 font-medium text-pink-950">
                    <td class="px-3 py-2">
                      ANN (Grid Search) @ {{ data().ann_threshold | number: '1.2-2' }} (tuned on training)
                    </td>
                    <td class="px-3 py-2">
                      {{ ann.cv_f1_mean | number: '1.4-4' }} ± {{ ann.cv_f1_std | number: '1.4-4' }}
                    </td>
                    <td class="px-3 py-2">{{ a020.acc | number: '1.4-4' }}</td>
                    <td class="px-3 py-2">{{ a020.rec | number: '1.4-4' }}</td>
                    <td class="px-3 py-2">{{ a020.f1 | number: '1.4-4' }}</td>
                    <td class="px-3 py-2">{{ ann.test_roc_auc | number: '1.4-4' }}</td>
                    <td class="px-3 py-2 font-semibold text-rose-700">{{ a020.fn }}</td>
                    <td class="px-3 py-2">{{ a020.fp }}</td>
                  </tr>
                }
              }
            </tbody>
          </table>
        </div>
      </section>

      <div class="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section class="cs-card p-5">
          <h3 class="mb-3 text-base font-semibold text-slate-900">CV F1 (with std) &amp; Test F1</h3>
          <div class="h-72 w-full">
            <canvas #f1Canvas></canvas>
          </div>
        </section>

        <section class="cs-card p-5">
          <h3 class="mb-3 text-base font-semibold text-slate-900">ROC Curves (Test Set)</h3>
          <div class="h-72 w-full">
            <canvas #rocCanvas></canvas>
          </div>
        </section>
      </div>

      <section class="cs-card p-5">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <h3 class="text-base font-semibold text-slate-900">Threshold Explorer &amp; Confusion Matrix</h3>
          <span class="rounded bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-900">
            Exploration only: the threshold must not be chosen on the test set.
          </span>
        </div>

        <div class="mt-4 flex flex-wrap items-center gap-4">
          <div class="flex items-center gap-2">
            <label for="cm-model" class="text-sm font-medium text-slate-700">Model:</label>
            <select
              id="cm-model"
              [value]="selectedCmModel()"
              (change)="onModelSelect($event)"
              class="rounded-xl border border-slate-300 bg-white px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-pink-500"
            >
              @for (m of data().models; track m.name) {
                <option [value]="m.name">{{ m.name }}</option>
              }
            </select>
          </div>

          <div class="flex flex-1 items-center gap-3 min-w-[220px]">
            <label for="thr-slider" class="text-sm font-medium text-slate-700">
              Threshold: <strong>{{ threshold() | number: '1.2-2' }}</strong>
            </label>
            <input
              id="thr-slider"
              type="range"
              min="0.05"
              max="0.95"
              step="0.05"
              [value]="threshold()"
              (input)="onThresholdInput($event)"
              class="w-full max-w-xs accent-pink-600"
            />
          </div>
        </div>

        @if (cmAtSlider(); as cm) {
          <div class="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
            <div class="grid grid-cols-2 gap-2 text-center text-sm">
              <div class="rounded-xl border border-emerald-200 bg-emerald-50 p-3">
                <div class="text-xs text-slate-600">True Benign (TN)</div>
                <div class="text-xl font-bold text-emerald-900">{{ cm.tn }}</div>
              </div>
              <div class="rounded-xl border border-amber-200 bg-amber-50 p-3">
                <div class="text-xs text-slate-600">False Alarm (FP)</div>
                <div class="text-xl font-bold text-amber-900">{{ cm.fp }}</div>
              </div>
              <div class="rounded-xl border border-rose-200 bg-rose-50 p-3">
                <div class="text-xs text-slate-600">Missed Cancer (FN)</div>
                <div class="text-xl font-bold text-rose-900">{{ cm.fn }}</div>
              </div>
              <div class="rounded-xl border border-emerald-200 bg-emerald-50 p-3">
                <div class="text-xs text-slate-600">True Malignant (TP)</div>
                <div class="text-xl font-bold text-emerald-900">{{ cm.tp }}</div>
              </div>
            </div>

            <div class="flex flex-col justify-center space-y-1 rounded-xl bg-slate-50 p-4 text-sm">
              <div>Accuracy: <strong>{{ cm.acc | number: '1.4-4' }}</strong></div>
              <div>Precision: <strong>{{ cm.prec | number: '1.4-4' }}</strong></div>
              <div>Recall: <strong>{{ cm.rec | number: '1.4-4' }}</strong></div>
              <div>F1 Score: <strong>{{ cm.f1 | number: '1.4-4' }}</strong></div>
            </div>
          </div>
        }
      </section>

      <section class="cs-card p-5">
        <h3 class="mb-2 text-base font-semibold text-slate-900">McNemar Statistical Test (ANN vs Classical Models)</h3>
        <p class="mb-3 text-xs text-slate-600">
          Significance in the notebook is based on training out-of-fold (OOF) predictions. Decision Tree is significant
          on OOF (p &lt; 0.001) but not on the small 114-patient test set (p = 0.34).
        </p>
        <div class="overflow-x-auto">
          <table class="min-w-full text-left text-xs sm:text-sm">
            <thead class="border-b border-slate-200 bg-slate-50">
              <tr>
                <th class="px-3 py-2">Model</th>
                <th class="px-3 py-2">p-value (CV OOF)</th>
                <th class="px-3 py-2">p-value (Test)</th>
                <th class="px-3 py-2">Significant (CV OOF)</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100">
              @for (row of data().mcnemar; track row.model) {
                <tr>
                  <td class="px-3 py-2 font-medium">{{ row.model }}</td>
                  <td class="px-3 py-2">{{ +row.p_value_cv < 0.0001 ? '< 0.0001' : (+row.p_value_cv | number: '1.4-4') }}</td>
                  <td class="px-3 py-2">{{ +row.p_value_test < 0.0001 ? '< 0.0001' : (+row.p_value_test | number: '1.4-4') }}</td>
                  <td class="px-3 py-2">{{ row.significant_cv }}</td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      </section>
    </div>
  `,
})
export class ComparisonTabComponent {
  readonly data = input.required<ModelsResponse>();

  readonly columns: Array<{ key: SortKey; label: string }> = [
    { key: 'name', label: 'Model' },
    { key: 'cv_f1_mean', label: 'CV F1 (mean ± std)' },
    { key: 'test_accuracy', label: 'Test Acc' },
    { key: 'test_recall', label: 'Test Recall' },
    { key: 'test_f1', label: 'Test F1' },
    { key: 'test_roc_auc', label: 'Test ROC-AUC' },
    { key: 'fn', label: 'Missed (FN)' },
  ];

  readonly sortKey = signal<SortKey>('cv_f1_mean');
  readonly sortAsc = signal(false);
  readonly threshold = signal(0.5);
  readonly selectedCmModel = signal('');

  @ViewChild('f1Canvas') private f1Canvas?: ElementRef<HTMLCanvasElement>;
  @ViewChild('rocCanvas') private rocCanvas?: ElementRef<HTMLCanvasElement>;
  private f1Chart?: Chart;
  private rocChart?: Chart;

  readonly annGrid = computed(() =>
    this.data().models.find((m) => m.name === 'ANN (Grid Search)')
  );

  readonly annAt020 = computed(() => {
    const ann = this.annGrid();
    if (!ann) return null;
    return recomputeAtThreshold(ann.test_probabilities, this.data().y_test, this.data().ann_threshold);
  });

  readonly sortedModels = computed(() => {
    const key = this.sortKey();
    const asc = this.sortAsc();
    const copy = [...this.data().models];
    copy.sort((a, b) => {
      const va = a[key];
      const vb = b[key];
      if (typeof va === 'string' && typeof vb === 'string') {
        return asc ? va.localeCompare(vb) : vb.localeCompare(va);
      }
      return asc ? Number(va) - Number(vb) : Number(vb) - Number(va);
    });
    return copy;
  });

  readonly cmModel = computed<ModelMetric | undefined>(() => {
    const sel = this.selectedCmModel();
    const models = this.data().models;
    return models.find((m) => m.name === sel) ?? models[0];
  });

  readonly cmAtSlider = computed(() => {
    const m = this.cmModel();
    if (!m) return null;
    return recomputeAtThreshold(m.test_probabilities, this.data().y_test, this.threshold());
  });

  constructor() {
    effect(() => {
      const d = this.data();
      if (d.models.length > 0 && !this.selectedCmModel()) {
        this.selectedCmModel.set(d.models[0].name);
      }
      queueMicrotask(() => {
        this.renderF1Chart(d.models);
        this.renderRocChart(d.models);
      });
    });
  }

  handleSort(key: SortKey): void {
    if (this.sortKey() === key) {
      this.sortAsc.update((v) => !v);
    } else {
      this.sortKey.set(key);
      this.sortAsc.set(false);
    }
  }

  onModelSelect(event: Event): void {
    this.selectedCmModel.set((event.target as HTMLSelectElement).value);
  }

  onThresholdInput(event: Event): void {
    this.threshold.set(Number((event.target as HTMLInputElement).value));
  }

  private renderF1Chart(models: ModelMetric[]): void {
    const canvas = this.f1Canvas?.nativeElement;
    if (!canvas || models.length === 0) return;

    this.f1Chart?.destroy();
    const labels = models.map((m) =>
      m.name.replace(' (Grid Search)', ' (GS)').replace('Logistic Regression', 'LogReg')
    );

    this.f1Chart = new Chart(canvas, {
      type: 'bar',
      plugins: [errorBarPlugin],
      data: {
        labels,
        datasets: [
          {
            label: 'CV F1',
            data: models.map((m) => Number(m.cv_f1_mean.toFixed(4))),
            backgroundColor: '#e0457b',
            errorBars: models.map((m) => Number(m.cv_f1_std.toFixed(4))),
          } as any,
          {
            label: 'Test F1',
            data: models.map((m) => Number(m.test_f1.toFixed(4))),
            backgroundColor: '#7c5cff',
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        scales: {
          x: { ticks: { font: { size: 11 } }, grid: { display: false } },
          y: { min: 0.8, max: 1.0, ticks: { font: { size: 11 } } },
        },
        plugins: {
          legend: { position: 'bottom', labels: { font: { size: 11 } } },
        },
      },
    });
  }

  private renderRocChart(models: ModelMetric[]): void {
    const canvas = this.rocCanvas?.nativeElement;
    if (!canvas || models.length === 0) return;

    this.rocChart?.destroy();
    const grid = Array.from({ length: 21 }, (_, i) => Number((i * 0.05).toFixed(2)));

    this.rocChart = new Chart(canvas, {
      type: 'line',
      data: {
        labels: grid.map((g) => g.toFixed(2)),
        datasets: models.map((m, idx) => {
          const fprs = m.roc_curve.fpr;
          const tprs = m.roc_curve.tpr;
          const data = grid.map((x) => {
            let best = 0;
            for (let j = 0; j < fprs.length; j++) {
              if (fprs[j] <= x + 1e-6) best = tprs[j];
            }
            return Number(best.toFixed(4));
          });
          return {
            label: m.name,
            data,
            borderColor: ROC_COLORS[idx % ROC_COLORS.length],
            backgroundColor: ROC_COLORS[idx % ROC_COLORS.length],
            borderWidth: 2,
            pointRadius: 0,
            tension: 0.2,
          };
        }),
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        scales: {
          x: {
            title: { display: true, text: 'FPR', font: { size: 11 } },
            ticks: { font: { size: 11 } },
          },
          y: { min: 0.7, max: 1.0, ticks: { font: { size: 11 } } },
        },
        plugins: {
          legend: { position: 'bottom', labels: { font: { size: 11 }, boxWidth: 12 } },
        },
      },
    });
  }
}
