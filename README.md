# Breast Cancer Classification with an Artificial Neural Network (WDBC)

Group project, Advanced Machine Learning module (ESPRIT).
Topic: **Project 1, Artificial Neural Networks for classification.**

Reference article: M. A. Rahman, R. C. Muniyandi, D. Albashish, M. M. Rahman, O. L. Usman (2021).
*Artificial neural network with Taguchi method for robust classification model to improve classification
accuracy of breast cancer*. PeerJ Computer Science 7:e344. https://doi.org/10.7717/peerj-cs.344

## Objective

Build an ANN that classifies breast tumors as malignant or benign from 30 features of cell nuclei,
reproduce the approach of the reference article, then go beyond it:

1. apply the **Taguchi method** to 4 hyperparameters at once (L9 orthogonal array, S/N ratio), instead of the number of neurons only;
2. compare Taguchi with **Grid Search** and **Random Search** (quality vs number of trainings);
3. tune the **decision threshold** to reduce missed cancers;
4. check with a **McNemar test** whether the ANN is really better than classical models;
5. use an evaluation protocol without data leakage (cross-validation on the training set, test set never used to choose);
6. explainability with **SHAP** (global, local, and comparison with Logistic Regression) to support the model choice.

## Project structure

```
ann-wdbc/
├── ANN_WDBC_project.ipynb    # main notebook (already executed, all outputs included)
├── data/
│   ├── wdbc.data             # dataset (569 rows, no header)
│   └── wdbc.names            # dataset description (UCI)
├── figures/                  # figures + result tables (.csv), re-created by the notebook
├── models/
│   └── final_ann.joblib      # final ANN (pipeline + threshold), re-created by the notebook
├── requirements.txt
├── README.md
└── EXPLICATIONS_FR.md        # step-by-step explanations in French (for the group)
```

## Installation

Python 3.10 or newer.

```bash
cd ann-wdbc
python -m venv .venv
# Windows: .venv\Scripts\activate    |    Linux / macOS: source .venv/bin/activate
pip install -r requirements.txt
```

With Anaconda on Windows: `C:\anaconda3\python.exe -m pip install -r requirements.txt`, then choose the
Anaconda kernel in VS Code / Jupyter.

## How to run

- **Jupyter / VS Code:** open `ANN_WDBC_project.ipynb` from the `ann-wdbc` folder and *Run All*.
  The full run takes about 2 minutes on a laptop CPU (most of it is the Grid Search of Part 6).
- **Command line:** `jupyter nbconvert --to notebook --execute --inplace ANN_WDBC_project.ipynb`
- **Google Colab:** upload the notebook and *Run all*; upload `data/wdbc.data` when asked.
  To keep the outputs, put the `ann-wdbc` folder in Google Drive and add a first cell:
  ```python
  from google.colab import drive
  drive.mount('/content/drive')
  %cd /content/drive/MyDrive/ann-wdbc
  ```

## Web app: CancerStalker (by MEDAI)

The notebook's final model is served by a **FastAPI** backend (`backend/`) and used by an **Angular** web app
(`frontend/`) called **CancerStalker**: home page with an animated 3D scene, live analysis with a SHAP
explanation for every patient, model comparison (threshold explorer, McNemar test) and an About / XAI page.
Educational project, not for clinical use.

### Run everything with Docker (recommended)

Requirements: Docker Desktop running.

```bash
cd ann-wdbc
docker compose up --build
```

Then open **http://localhost:8080**. Stop with `Ctrl+C`, then `docker compose down`.

### Run without Docker (development)

```bash
# terminal 1: API on http://localhost:8000 (docs at /docs)
cd ann-wdbc/backend
pip install -r requirements-dev.txt
uvicorn app.main:app --port 8000

# terminal 2: web app on http://localhost:4200
cd ann-wdbc/frontend
npm ci
npx ng serve --proxy-config proxy.conf.json
```

Tests: `cd backend && pytest` and `cd frontend && npx ng test --watch=false`.

To show the team members on the About page, fill the `TEAM` list in `frontend/src/app/about-tab.component.ts`.

## Notebook outline

| Part | Content |
|---|---|
| 1 | Data loading and quality checks |
| 2 | Exploratory data analysis |
| 3 | Preprocessing: IQR outliers (kept), stratified 80/20 split, standardization, PCA |
| 4 | Reproduction of the article's model (1 x 15, sigmoid) |
| 5 | Taguchi method: L9 array on 4 factors, S/N ratio, main effects, confirmation run |
| 6 | Taguchi vs Grid Search (81 combinations) vs Random Search (same budget) |
| 7 | Final ANN, decision threshold for recall, final test evaluation |
| 8 | Comparison with Logistic Regression, SVM, KNN, Decision Tree, Random Forest |
| 9 | McNemar statistical test |
| 10 | Explainability (XAI) and conclusion: |
| 10.1 | Permutation importance |
| 10.2 | Global SHAP (beeswarm + bar plot) |
| 10.3 | SHAP dependence of the top 3 features |
| 10.4 | Local SHAP explanations (waterfall) for the missed cancers and two clear cases |
| 10.5 | ANN vs Logistic Regression: do they use the same features? |
| 10.6 | Summary of results |
| 10.7 | Conclusion, limitations, future work |

## Explainability (XAI) with SHAP

An ANN is a "black box": Part 10 explains **which features** it uses and **why** it makes a given prediction.

- **Permutation importance (10.1):** shuffle one feature and measure how much the test ROC-AUC drops.
- **SHAP (10.2 to 10.5):** for each patient, SHAP gives each feature a contribution that pushes the prediction toward malignant (positive) or benign (negative). The explainer wraps the full pipeline (scaler + MLP) and uses 100 training patients as background, so no test data is used to build it.

| Step | What it shows | Output |
|---|---|---|
| 10.1 Permutation importance | Features whose shuffling hurts the model | `fig_13_permutation_importance.png` |
| 10.2 Global SHAP | Most influential features and their direction | `fig_14_shap_summary.png`, `fig_15_shap_bar.png`, `shap_importance.csv` |
| 10.3 Dependence | Higher value of the top 3 features → more malignant | `fig_16_dependence.png` |
| 10.4 Local explanations | Why the 2 missed cancers were predicted benign | `fig_17_<i>_local_explanation.png` (one per patient) |
| 10.5 ANN vs Logistic Regression | Mean \|SHAP\| of the ANN vs \|coefficients\| of Logistic Regression | `fig_18_ann_vs_logreg_features.png`, `ann_vs_logreg_importance.csv` |

Main XAI results:
- Top SHAP features: `worst texture` (0.054), `mean concavity` (0.041), `worst symmetry` (0.041); 8 of the top 10 are also in the permutation top 10.
- The 2 missed cancers are explained: for patient 16, a low `worst texture` pushes toward benign; for patient 87, `compactness error` and `fractal dimension error` outweigh the malignant signals.
- The ANN and Logistic Regression rank the features almost the same way (Spearman ρ = 0.918).

## Main results (reference run)

5-fold cross-validation on the training set (455 patients), F1 of the malignant class:

| Model | CV F1 | Trainings needed for tuning |
|---|---|---|
| Article model (1 x 15, sigmoid) | 0.964 ± 0.020 | – |
| Taguchi L9 (rank 7 / 81 in the grid) | 0.970 ± 0.013 | 50 |
| Grid Search (final ANN: 30 neurons, relu, lr 0.001, alpha 0.1) | 0.973 ± 0.018 | 405 |

Final ANN on the test set (114 patients, never used to choose):

| Threshold | Accuracy | Precision | Recall | F1 | ROC-AUC | Missed cancers | False alarms |
|---|---|---|---|---|---|---|---|
| 0.50 | 0.974 | 1.000 | 0.929 | 0.963 | 0.993 | 3 / 42 | 0 / 72 |
| 0.20 (chosen on training data) | 0.982 | 1.000 | 0.952 | 0.976 | 0.993 | 2 / 42 | 0 / 72 |

Key conclusions:
- Taguchi gives almost the same quality as Grid Search with 8 times fewer trainings.
- The McNemar test finds no significant difference between the ANN and Logistic Regression, SVM, KNN or Random Forest.
- The article's 98.8 % comes from a single small split without a standard deviation; with the article's model we get 97.4 % on average over 5 folds.
- XAI (SHAP) confirms the ANN relies on plausible features (`worst texture`, `mean concavity`, `worst symmetry`, `8/10` top-10 overlap with permutation) that Logistic Regression also uses (Spearman $\rho = 0.918$, $p = 9.65 \times 10^{-13}$); a simpler, directly interpretable model therefore remains a defensible alternative.

Exact numbers can differ slightly with other library versions or hardware.
Tested with Python 3.13, numpy 2.5, pandas 3.0, scipy 1.18, scikit-learn 1.9.

## Reproducibility

`SEED = 42` for the split, the cross-validation folds and the network initialization. Two full runs give identical results.

## References

- Rahman et al. (2021). PeerJ Computer Science 7:e344. https://pmc.ncbi.nlm.nih.gov/articles/PMC7924699/
- Wolberg, Mangasarian, Street, Street (1993). *Breast Cancer Wisconsin (Diagnostic)*. UCI Machine Learning Repository.
  https://doi.org/10.24432/C5DW2B — https://archive.ics.uci.edu/dataset/17/breast+cancer+wisconsin+diagnostic
- Taguchi, G. (1986). *Introduction to Quality Engineering*. Asian Productivity Organization.
- McNemar, Q. (1947). Note on the sampling error of the difference between correlated proportions or percentages. *Psychometrika*, 12(2), 153–157.
- Dietterich, T. G. (1998). Approximate statistical tests for comparing supervised classification learning algorithms. *Neural Computation*, 10(7), 1895–1923.
- Bergstra, J., Bengio, Y. (2012). Random search for hyper-parameter optimization. *JMLR*, 13, 281–305.
- Breiman, L. (2001). Random forests. *Machine Learning*, 45, 5–32 (permutation importance).
- Pedregosa et al. (2011). Scikit-learn: Machine Learning in Python. *JMLR*, 12, 2825–2830.
- Lundberg, S. M., & Lee, S.-I. (2017). A unified approach to interpreting model predictions. *Advances in Neural Information Processing Systems (NeurIPS)*, 30, 4765–4774.
