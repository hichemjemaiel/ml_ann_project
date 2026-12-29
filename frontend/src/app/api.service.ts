import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import {
  BatchPredictResponse,
  ExplainResponse,
  FeatureStat,
  ModelsResponse,
  PredictResponse,
  Sample,
  ShapImportanceItem,
} from './models';

export const API_URL = '/api';

@Injectable({ providedIn: 'root' })
export class ApiService {
  private readonly http = inject(HttpClient);

  fetchFeatures(): Observable<{ features: string[] }> {
    return this.http.get<{ features: string[] }>(`${API_URL}/features`);
  }

  fetchFeatureStats(): Observable<{ stats: Record<string, FeatureStat> }> {
    return this.http.get<{ stats: Record<string, FeatureStat> }>(`${API_URL}/feature-stats`);
  }

  fetchSamples(includeTrain = true): Observable<{ samples: Sample[] }> {
    return this.http.get<{ samples: Sample[] }>(
      `${API_URL}/samples?include_train=${includeTrain ? 'true' : 'false'}`
    );
  }

  fetchModels(): Observable<ModelsResponse> {
    return this.http.get<ModelsResponse>(`${API_URL}/models`);
  }

  fetchImportance(): Observable<{ importance: ShapImportanceItem[] }> {
    return this.http.get<{ importance: ShapImportanceItem[] }>(`${API_URL}/explain/importance`);
  }

  predictOne(values: Record<string, number>): Observable<PredictResponse> {
    return this.http.post<PredictResponse>(`${API_URL}/predict`, { values });
  }

  explainOne(values: Record<string, number>): Observable<ExplainResponse> {
    return this.http.post<ExplainResponse>(`${API_URL}/explain`, { values });
  }

  predictBatch(patients: Array<{ values: Record<string, number> }>): Observable<BatchPredictResponse> {
    return this.http.post<BatchPredictResponse>(`${API_URL}/predict/batch`, { patients });
  }
}
