export interface ModelMetric {
  name: string;
  cv_f1_mean: number;
  cv_f1_std: number;
  test_accuracy: number;
  test_precision: number;
  test_recall: number;
  test_f1: number;
  test_roc_auc: number;
  fn: number;
  fp: number;
  tn: number;
  tp: number;
  roc_curve: { fpr: number[]; tpr: number[] };
  test_probabilities: number[];
}

export interface McNemarRow {
  model: string;
  p_value_cv: string;
  p_value_test: string;
  significant_cv: string;
  [key: string]: string;
}

export interface ModelsResponse {
  ann_threshold: number;
  y_test: number[];
  models: ModelMetric[];
  mcnemar: McNemarRow[];
}

export interface Sample {
  index: number;
  id: number;
  true_label: 'malignant' | 'benign';
  split: 'train' | 'test';
  values: Record<string, number>;
}

export interface FeatureStat {
  min: number;
  max: number;
  mean: number;
}

export interface PredictResponse {
  prediction: 'malignant' | 'benign';
  probability_malignant: number;
  threshold: number;
  disclaimer: string;
}

export interface BatchPredictResponse {
  results: PredictResponse[];
}

export interface ShapImportanceItem {
  feature: string;
  mean_abs_shap: string;
  shap_rank: string;
}

export interface ShapFeatureContribution {
  feature: string;
  value: number;
  shap_value: number;
}

export interface ExplainResponse {
  base_value: number;
  probability: number;
  contributions: ShapFeatureContribution[];
  disclaimer: string;
}
