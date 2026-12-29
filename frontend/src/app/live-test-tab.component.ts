import { DecimalPipe } from '@angular/common';
import {
  Component,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { Chart, registerables } from 'chart.js';
import { Subscription } from 'rxjs';
import { ApiService } from './api.service';
import { CellSceneComponent } from './cell-scene.component';
import {
  ExplainResponse,
  FeatureStat,
  PredictResponse,
  Sample,
} from './models';

Chart.register(...registerables);

function groupFeatures(features: string[]) {
  const mean: string[] = [];
  const error: string[] = [];
  const worst: string[] = [];
  for (const f of features) {
    if (f.startsWith('mean ')) mean.push(f);
    else if (f.endsWith(' error')) error.push(f);
    else worst.push(f);
  }
  return [
    { title: 'Mean', items: mean },
    { title: 'Standard Error', items: error },
    { title: 'Worst', items: worst },
  ];
}

@Component({
  selector: 'app-live-test-tab',
  standalone: true,
  imports: [DecimalPipe, CellSceneComponent],
  template: `
    <div class="space-y-6">
      <section class="cs-card p-5">
        <div class="flex flex-wrap items-center gap-3">
          <button
            type="button"
            (click)="handleLoadSample('benign')"
            class="rounded-xl bg-emerald-700 px-3 py-2 text-sm font-medium text-white hover:bg-emerald-800 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:ring-offset-2"
          >
            Load Benign Sample
          </button>
          <button
            type="button"
            (click)="handleLoadSample('malignant')"
            class="rounded-xl bg-rose-700 px-3 py-2 text-sm font-medium text-white hover:bg-rose-800 focus:outline-none focus:ring-2 focus:ring-rose-500 focus:ring-offset-2"
          >
            Load Malignant Sample
          </button>
          <button
            type="button"
            (click)="handleReset()"
            class="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-slate-400 focus:ring-offset-2"
          >
            Reset to Mean
          </button>

          <label class="flex items-center gap-2 text-sm text-slate-700">
            <input
              type="checkbox"
              [checked]="showTrainSamples()"
              (change)="onToggleTrain($event)"
              class="h-4 w-4 rounded border-slate-300 text-pink-600 focus:ring-pink-500"
            />
            Include training samples
          </label>

          <div class="flex items-center gap-2">
            <label for="sample-select" class="text-sm text-slate-600">Pick sample:</label>
            <select
              id="sample-select"
              [value]="loadedSample() ? loadedSample()!.index : ''"
              (change)="handleSelectSampleById($event)"
              class="max-w-full rounded-xl border border-slate-300 bg-white px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-pink-500"
            >
              <option value="">-- Choose ({{ filteredSamples().length }}) --</option>
              @for (s of filteredSamples(); track s.index) {
                <option [value]="s.index">
                  #{{ s.index }} (ID {{ s.id }}) - {{ s.true_label }} [{{ s.split }}]
                </option>
              }
            </select>
          </div>
        </div>
      </section>

      <div class="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
        <aside class="lg:sticky lg:top-4 lg:col-span-4 lg:order-2">
          <div
            class="sticky top-0 z-20 lg:static rounded-[28px] border p-5 shadow-md backdrop-blur"
            [class.border-rose-300]="result() && isMal()"
            [class.bg-rose-50/95]="result() && isMal()"
            [class.border-emerald-300]="result() && !isMal()"
            [class.bg-emerald-50/95]="result() && !isMal()"
            [class.border-slate-200]="!result()"
            [class.bg-white/95]="!result()"
          >
            <div class="flex items-center justify-between gap-2">
              <h2 class="text-sm font-semibold uppercase tracking-wide text-slate-700">
                CancerStalker verdict
              </h2>
              @if (loading()) {
                <span class="text-xs font-medium text-pink-700">Updating...</span>
              }
            </div>

            <div class="relative mt-2 h-40 overflow-hidden rounded-2xl bg-gradient-to-br from-[#0b1330] to-[#2a1950]">
              <cs-cell-scene mode="single" [malignancy]="result()?.probability_malignant ?? 0.3" class="absolute inset-0" />
              <span class="absolute bottom-2 left-3 text-[11px] font-medium text-white/70">
                {{ result() ? (isMal() ? 'Irregular, malignant-looking nucleus' : 'Smooth, benign-looking nucleus') : 'Waiting for measurements' }}
              </span>
            </div>

            @if (hasInvalidInput()) {
              <div role="alert" class="mt-2 rounded-xl border border-rose-200 bg-rose-100 p-2 text-xs text-rose-900">
                Enter valid non-negative numbers for all 30 features to run prediction.
              </div>
            } @else if (error()) {
              <div role="alert" class="mt-2 rounded-xl border border-rose-200 bg-rose-100 p-2 text-xs text-rose-900">
                {{ error() }}
              </div>
            }

            @if (result(); as res) {
              <div class="mt-3 space-y-3">
                <div class="flex flex-wrap items-baseline justify-between gap-2">
                  <span
                    class="rounded-xl px-3 py-1 text-lg font-extrabold tracking-wide text-white"
                    [class.bg-rose-700]="isMal()"
                    [class.bg-emerald-700]="!isMal()"
                  >
                    {{ res.prediction.toUpperCase() }}
                  </span>
                  <div class="text-right">
                    <div class="text-xs text-slate-600">P(malignant)</div>
                    <div class="text-2xl font-bold text-slate-900">
                      {{ res.probability_malignant * 100 | number: '1.2-2' }}%
                    </div>
                  </div>
                </div>

                <div>
                  <div class="relative h-4 w-full overflow-hidden rounded-full bg-slate-200">
                    <div
                      class="h-full transition-all duration-200"
                      [class.bg-rose-600]="isMal()"
                      [class.bg-emerald-600]="!isMal()"
                      [style.width.%]="pct()"
                    ></div>
                    <div
                      [title]="'Threshold ' + (res.threshold | number: '1.2-2')"
                      class="absolute top-0 bottom-0 w-0.5 bg-slate-950"
                      [style.left.%]="thrPct()"
                    ></div>
                  </div>
                  <div class="mt-1 flex justify-between text-[11px] text-slate-600">
                    <span>0%</span>
                    <span>
                      Threshold: {{ res.threshold * 100 | number: '1.0-0' }}% ({{ res.threshold | number: '1.2-2' }})
                    </span>
                    <span>100%</span>
                  </div>
                </div>

                @if (loadedSample(); as sample) {
                  <div class="flex flex-wrap items-center gap-1.5 border-t border-slate-200/80 pt-2 text-xs">
                    <span class="font-medium text-slate-700">Sample #{{ sample.index }}:</span>
                    <span
                      class="rounded px-2 py-0.5 font-semibold"
                      [class.bg-rose-100]="sample.true_label === 'malignant'"
                      [class.text-rose-800]="sample.true_label === 'malignant'"
                      [class.bg-emerald-100]="sample.true_label === 'benign'"
                      [class.text-emerald-800]="sample.true_label === 'benign'"
                    >
                      True: {{ sample.true_label.toUpperCase() }}
                    </span>
                    @if (isCorrect() !== null) {
                      <span
                        class="rounded px-2 py-0.5 font-semibold"
                        [class.bg-emerald-200]="isCorrect()"
                        [class.text-emerald-950]="isCorrect()"
                        [class.bg-rose-200]="!isCorrect()"
                        [class.text-rose-950]="!isCorrect()"
                      >
                        {{ isCorrect() ? 'Correct' : 'Incorrect' }}
                      </span>
                    }
                    <span
                      class="rounded px-2 py-0.5 font-semibold"
                      [class.bg-amber-100]="sample.split === 'train'"
                      [class.text-amber-900]="sample.split === 'train'"
                      [class.bg-sky-100]="sample.split === 'test'"
                      [class.text-sky-900]="sample.split === 'test'"
                    >
                      {{ sample.split === 'train' ? 'Train split' : 'Test split' }}
                    </span>
                  </div>
                }

                <p class="text-[11px] text-slate-500">{{ res.disclaimer }}</p>
              </div>
            }
          </div>

          <div class="mt-4 cs-card p-5 ring-2 ring-cs-pink/40">
            <div class="flex items-center justify-between gap-2">
              <h3 class="text-base font-semibold text-cs-navy">Why this prediction?</h3>
              <span class="cs-xai-badge">Explainable AI</span>
              @if (explainLoading()) {
                <span class="text-xs text-pink-600">Explaining...</span>
              }
            </div>

            @if (explainError()) {
              <p role="alert" class="mt-2 text-xs text-rose-700">{{ explainError() }}</p>
            }

            @if (explain(); as exp) {
              <div class="mt-2 space-y-2 text-xs text-slate-700">
                <div>
                  Base value <strong>{{ exp.base_value * 100 | number: '1.1-1' }}%</strong> → Final
                  <strong>{{ exp.probability * 100 | number: '1.1-1' }}%</strong>
                </div>
                <p>
                  Top drivers for this input: <strong>{{ top3Names() }}</strong>.
                </p>
                <div class="h-56 w-full">
                  <canvas #shapCanvas></canvas>
                </div>
                <div class="flex gap-4 text-[11px] font-medium text-slate-600">
                  <span class="flex items-center gap-1"><span class="h-2.5 w-2.5 rounded-full bg-[#e0457b]"></span> pushes toward malignant</span>
                  <span class="flex items-center gap-1"><span class="h-2.5 w-2.5 rounded-full bg-[#14b8a6]"></span> pushes toward benign</span>
                </div>
                <p class="text-[11px] text-slate-500">
                  SHAP describes the model's behaviour, not a medical cause. The
                  {{ (result()?.threshold ?? 0.2) | number: '1.2-2' }} threshold turns P(malignant) into the label.
                </p>
              </div>
            }
          </div>
        </aside>

        <div class="space-y-4 lg:col-span-8 lg:order-1">
          @for (g of groups(); track g.title) {
            <div class="cs-card p-5">
              <h3 class="mb-3 text-base font-semibold text-slate-900">{{ g.title }} Features</h3>
              <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
                @for (feat of g.items; track feat) {
                  <div class="rounded-2xl bg-cs-mist p-3">
                    <div class="flex items-center justify-between gap-2">
                      <label [for]="inputId(feat)" class="text-xs font-medium text-slate-800">
                        {{ feat }}
                      </label>
                      @if (isRequired(feat)) {
                        <span class="rounded bg-rose-100 px-1.5 py-0.5 text-[11px] font-semibold text-rose-800">
                          Required
                        </span>
                      } @else if (isOutOfRange(feat)) {
                        <span class="rounded bg-amber-100 px-1.5 py-0.5 text-[11px] font-semibold text-amber-900">
                          Out of train range
                        </span>
                      }
                    </div>
                    <div class="mt-1.5 flex items-center gap-2">
                      <input
                        [id]="inputId(feat)"
                        type="number"
                        min="0"
                        step="any"
                        [value]="values()[feat] ?? ''"
                        (input)="handleValueChange(feat, $event)"
                        class="w-24 rounded border border-slate-300 bg-white px-2 py-1 text-xs focus:outline-none focus:ring-2 focus:ring-pink-500"
                      />
                      <input
                        [attr.aria-label]="feat + ' slider'"
                        type="range"
                        [min]="getStat(feat).min"
                        [max]="getStat(feat).max"
                        [step]="getStep(feat)"
                        [value]="clampSlider(feat)"
                        (input)="handleValueChange(feat, $event)"
                        class="w-full accent-pink-600"
                      />
                    </div>
                    <div class="mt-1 flex justify-between text-[11px] text-slate-500">
                      <span>min: {{ getStat(feat).min | number: '1.3-3' }}</span>
                      <span>max: {{ getStat(feat).max | number: '1.3-3' }}</span>
                    </div>
                  </div>
                }
              </div>
            </div>
          }
        </div>
      </div>

      <section class="cs-card p-5">
        <h3 class="text-base font-semibold text-slate-900">Batch CSV Scoring (Final ANN, max 200 rows)</h3>
        <p class="mt-1 text-xs text-slate-600">
          Paste or upload CSV lines with 30 comma-separated numeric values in the standard WDBC feature order.
        </p>
        <div class="mt-3 flex flex-wrap items-center gap-3">
          <input
            type="file"
            accept=".csv,.txt"
            (change)="handleFileUpload($event)"
            aria-label="Upload CSV file"
            class="text-xs text-slate-700 file:mr-3 file:rounded-xl file:border-0 file:bg-pink-50 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-pink-700 hover:file:bg-pink-100"
          />
          <button
            type="button"
            (click)="handleBatchSubmit()"
            [disabled]="batchLoading()"
            class="rounded-xl bg-pink-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-pink-700 disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-pink-500"
          >
            {{ batchLoading() ? 'Scoring...' : 'Run Batch (/predict/batch)' }}
          </button>
        </div>
        <textarea
          rows="3"
          [value]="csvText()"
          (input)="onCsvInput($event)"
          placeholder="17.99,10.38,122.8,1001,..."
          aria-label="CSV rows input"
          class="mt-2 w-full rounded-xl border border-slate-300 p-2 font-mono text-xs focus:outline-none focus:ring-2 focus:ring-pink-500"
        ></textarea>
        @if (batchError()) {
          <p role="alert" class="mt-2 text-xs font-medium text-rose-700">{{ batchError() }}</p>
        }
        @if (batchResults().length > 0) {
          <div class="mt-3 overflow-x-auto">
            <table class="min-w-full text-left text-xs">
              <thead class="border-b border-slate-200 bg-slate-50">
                <tr>
                  <th class="px-3 py-2">Row</th>
                  <th class="px-3 py-2">P(malignant)</th>
                  <th class="px-3 py-2">Threshold</th>
                  <th class="px-3 py-2">Prediction</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-100">
                @for (r of batchResults(); track $index) {
                  <tr>
                    <td class="px-3 py-1.5">{{ $index + 1 }}</td>
                    <td class="px-3 py-1.5">{{ r.probability_malignant | number: '1.4-4' }}</td>
                    <td class="px-3 py-1.5">{{ r.threshold | number: '1.2-2' }}</td>
                    <td class="px-3 py-1.5 font-semibold">{{ r.prediction }}</td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        }
      </section>
    </div>
  `,
})
export class LiveTestTabComponent {
  private readonly api = inject(ApiService);

  readonly features = input.required<string[]>();
  readonly stats = input.required<Record<string, FeatureStat>>();
  readonly samples = input.required<Sample[]>();

  readonly values = signal<Record<string, number | null>>({});
  readonly loadedSample = signal<Sample | null>(null);
  readonly showTrainSamples = signal(false);

  readonly result = signal<PredictResponse | null>(null);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);

  readonly explain = signal<ExplainResponse | null>(null);
  readonly explainLoading = signal(false);
  readonly explainError = signal<string | null>(null);

  readonly csvText = signal('');
  readonly batchResults = signal<PredictResponse[]>([]);
  readonly batchError = signal<string | null>(null);
  readonly batchLoading = signal(false);

  readonly shapCanvas = viewChild<ElementRef<HTMLCanvasElement>>('shapCanvas');
  private shapChart?: Chart;

  private predictTimer?: ReturnType<typeof setTimeout>;
  private explainTimer?: ReturnType<typeof setTimeout>;
  private predictSub?: Subscription;
  private explainSub?: Subscription;

  readonly defaultValues = computed<Record<string, number>>(() => {
    const obj: Record<string, number> = {};
    const st = this.stats();
    for (const f of this.features()) {
      obj[f] = Number((st[f]?.mean ?? 0).toFixed(4));
    }
    return obj;
  });

  readonly groups = computed(() => groupFeatures(this.features()));

  readonly filteredSamples = computed(() => {
    const all = this.samples();
    return this.showTrainSamples() ? all : all.filter((s) => s.split === 'test');
  });

  readonly hasInvalidInput = computed(() => {
    const vals = this.values();
    return this.features().some((f) => {
      const v = vals[f];
      return v === null || v === undefined || !Number.isFinite(v) || v < 0;
    });
  });

  readonly isMal = computed(() => this.result()?.prediction === 'malignant');
  readonly pct = computed(() => {
    const r = this.result();
    return r ? Math.min(100, Math.max(0, r.probability_malignant * 100)) : 0;
  });
  readonly thrPct = computed(() => {
    const r = this.result();
    return r ? r.threshold * 100 : 20;
  });
  readonly isCorrect = computed(() => {
    const s = this.loadedSample();
    const r = this.result();
    return s && r ? s.true_label === r.prediction : null;
  });

  readonly top3Names = computed(() => {
    const exp = this.explain();
    if (!exp) return '';
    return [...exp.contributions]
      .sort((a, b) => Math.abs(b.shap_value) - Math.abs(a.shap_value))
      .slice(0, 3)
      .map((c) => c.feature)
      .join(', ');
  });

  constructor() {
    effect(() => {
      const defs = this.defaultValues();
      if (Object.keys(defs).length > 0 && Object.keys(this.values()).length === 0) {
        this.values.set({ ...defs });
      }
    });

    effect(() => {
      const exp = this.explain();
      const canvasRef = this.shapCanvas();
      if (exp && canvasRef) {
        this.renderShapChart(exp, canvasRef.nativeElement);
      }
    });

    effect(() => {
      const feats = this.features();
      const vals = this.values();
      if (feats.length === 0) return;

      clearTimeout(this.predictTimer);
      clearTimeout(this.explainTimer);
      this.predictSub?.unsubscribe();
      this.explainSub?.unsubscribe();

      if (this.hasInvalidInput()) {
        this.result.set(null);
        this.explain.set(null);
        this.loading.set(false);
        this.explainLoading.set(false);
        return;
      }

      const cleanPayload: Record<string, number> = {};
      for (const f of feats) {
        cleanPayload[f] = Number(vals[f]);
      }

      this.explain.set(null);
      this.explainError.set(null);

      this.predictTimer = setTimeout(() => {
        this.loading.set(true);
        this.error.set(null);
        this.predictSub = this.api.predictOne(cleanPayload).subscribe({
          next: (res) => {
            this.result.set(res);
            this.loading.set(false);
          },
          error: (err) => {
            this.error.set(err?.message || 'Prediction failed');
            this.loading.set(false);
          },
        });
      }, 300);

      this.explainTimer = setTimeout(() => {
        this.explainLoading.set(true);
        this.explainSub = this.api.explainOne(cleanPayload).subscribe({
          next: (res) => {
            this.explain.set(res);
            this.explainLoading.set(false);
          },
          error: (err) => {
            this.explainError.set(err?.message || 'Explanation failed');
            this.explainLoading.set(false);
          },
        });
      }, 350);
    });
  }

  handleLoadSample(label: 'malignant' | 'benign'): void {
    const pool = this.filteredSamples().filter((s) => s.true_label === label);
    if (pool.length === 0) return;
    const pick = pool[Math.floor(Math.random() * pool.length)];
    this.loadedSample.set(pick);
    this.values.set({ ...pick.values });
  }

  handleSelectSampleById(event: Event): void {
    const idxStr = (event.target as HTMLSelectElement).value;
    if (!idxStr) return;
    const idx = Number(idxStr);
    const found = this.samples().find((s) => s.index === idx);
    if (found) {
      this.loadedSample.set(found);
      this.values.set({ ...found.values });
    }
  }

  handleReset(): void {
    this.loadedSample.set(null);
    this.values.set({ ...this.defaultValues() });
  }

  onToggleTrain(event: Event): void {
    this.showTrainSamples.set((event.target as HTMLInputElement).checked);
  }

  handleValueChange(feat: string, event: Event): void {
    const raw = (event.target as HTMLInputElement).value;
    this.loadedSample.set(null);
    if (raw === '' || raw === null) {
      this.values.update((prev) => ({ ...prev, [feat]: null }));
      return;
    }
    const num = Number(raw);
    if (!Number.isFinite(num) || num < 0) {
      this.values.update((prev) => ({ ...prev, [feat]: null }));
      return;
    }
    this.values.update((prev) => ({ ...prev, [feat]: num }));
  }

  isRequired(feat: string): boolean {
    const v = this.values()[feat];
    return v === null || v === undefined || !Number.isFinite(v) || v < 0;
  }

  getStat(feat: string): FeatureStat {
    return this.stats()[feat] || { min: 0, max: 100, mean: 0 };
  }

  isOutOfRange(feat: string): boolean {
    const v = this.values()[feat];
    if (v === null || v === undefined) return false;
    const st = this.getStat(feat);
    return v < st.min || v > st.max;
  }

  getStep(feat: string): number {
    const st = this.getStat(feat);
    return st.max - st.min > 10 ? 0.1 : 0.0001;
  }

  clampSlider(feat: string): number {
    const st = this.getStat(feat);
    const v = this.values()[feat] ?? st.mean;
    return Math.min(st.max, Math.max(st.min, v));
  }

  inputId(feat: string): string {
    return `feat-${feat.replace(/\s+/g, '-')}`;
  }

  onCsvInput(event: Event): void {
    this.csvText.set((event.target as HTMLTextAreaElement).value);
  }

  handleFileUpload(event: Event): void {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        this.csvText.set(reader.result);
      }
    };
    reader.readAsText(file);
  }

  handleBatchSubmit(): void {
    this.batchError.set(null);
    this.batchResults.set([]);
    const lines = this.csvText()
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) {
      this.batchError.set('Paste at least one CSV row with 30 numeric values.');
      return;
    }
    if (lines.length > 200) {
      this.batchError.set('Maximum 200 rows per batch.');
      return;
    }

    const feats = this.features();
    const patients: Array<{ values: Record<string, number> }> = [];
    for (let i = 0; i < lines.length; i++) {
      const parts = lines[i].split(',').map((p) => p.trim());
      if (parts.length !== 30) {
        this.batchError.set(`Row ${i + 1} has ${parts.length} values (expected 30).`);
        return;
      }
      const rowObj: Record<string, number> = {};
      for (let j = 0; j < 30; j++) {
        const val = Number(parts[j]);
        if (!Number.isFinite(val) || val < 0) {
          this.batchError.set(`Row ${i + 1}, column ${j + 1} is not a valid non-negative number.`);
          return;
        }
        rowObj[feats[j]] = val;
      }
      patients.push({ values: rowObj });
    }

    this.batchLoading.set(true);
    this.api.predictBatch(patients).subscribe({
      next: (res) => {
        this.batchResults.set(res.results);
        this.batchLoading.set(false);
      },
      error: (err) => {
        this.batchError.set(err?.message || 'Batch prediction failed');
        this.batchLoading.set(false);
      },
    });
  }

  private renderShapChart(exp: ExplainResponse, canvas: HTMLCanvasElement): void {
    this.shapChart?.destroy();
    const sorted = [...exp.contributions].sort(
      (a, b) => Math.abs(b.shap_value) - Math.abs(a.shap_value)
    );
    const top8 = sorted.slice(0, 8);
    const othersSum = sorted.slice(8).reduce((acc, c) => acc + c.shap_value, 0);

    const chartData = [
      ...top8.map((c) => ({
        name: c.feature,
        shap: Number(c.shap_value.toFixed(4)),
      })),
      {
        name: 'other features',
        shap: Number(othersSum.toFixed(4)),
      },
    ];

    this.shapChart = new Chart(canvas, {
      type: 'bar',
      data: {
        labels: chartData.map((d) => d.name),
        datasets: [
          {
            label: 'SHAP',
            data: chartData.map((d) => d.shap),
            backgroundColor: chartData.map((d) => (d.shap >= 0 ? '#e0457b' : '#14b8a6')),
          },
        ],
      },
      options: {
        indexAxis: 'y',
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              label: (ctx) => {
                const v = Number(ctx.raw);
                const dir = v >= 0 ? 'raises P(malignant)' : 'lowers P(malignant)';
                return `SHAP: ${v.toFixed(4)} (${dir})`;
              },
            },
          },
        },
        scales: {
          x: {
            grid: {
              color: (ctx) => (ctx.tick.value === 0 ? '#334155' : '#e2e8f0'),
              lineWidth: (ctx) => (ctx.tick.value === 0 ? 1.5 : 1),
            },
            ticks: { font: { size: 10 } },
          },
          y: {
            grid: { display: false },
            ticks: { font: { size: 10 } },
          },
        },
      },
    });
  }
}
