"""
CareWise ML Training Script
- Generates synthetic DDXPlus-style training data
- Trains XGBoost classifier for disease prediction
- Saves model, scaler, and label encoder

To use REAL DDXPlus data:
1. Download from: https://github.com/mila-iqia/ddxplus
2. Place release_train_patients.csv in ai_service/ml/data/
3. Set USE_REAL_DATA = True below
"""

import ast
import json
import os
import numpy as np
import pandas as pd
import joblib
from sklearn.preprocessing import LabelEncoder, StandardScaler
from sklearn.model_selection import train_test_split
from sklearn.metrics import classification_report, accuracy_score
import xgboost as xgb

USE_REAL_DATA = True
DATA_PATH = os.path.join(os.path.dirname(__file__), "data/release_train_patients.csv")
EVIDENCE_PATH = os.path.join(os.path.dirname(__file__), "data/release_evidences.json")
CONDITION_PATH = os.path.join(os.path.dirname(__file__), "data/release_conditions.json")
MODELS_DIR = os.path.join(os.path.dirname(__file__), "models")

# ─── Symptom features (binary: present/absent) ──────────────────────────────
FEATURES = [
    "fever", "cough", "shortness_of_breath", "chest_pain", "fatigue",
    "headache", "nausea", "vomiting", "diarrhea", "abdominal_pain",
    "sore_throat", "runny_nose", "muscle_pain", "joint_pain", "rash",
    "dizziness", "weight_loss", "loss_of_appetite", "night_sweats",
    "swelling", "palpitations", "back_pain", "blurred_vision",
    "frequent_urination", "blood_in_urine", "jaundice",
    "age_group_child", "age_group_adult", "age_group_elderly",
    "sex_male", "sex_female"
]

def load_ddxplus_reference():
    evidences = {}
    conditions = {}

    if os.path.exists(EVIDENCE_PATH):
        with open(EVIDENCE_PATH, "r", encoding="utf-8") as f:
            evidences = json.load(f)
    else:
        print(f"Warning: {EVIDENCE_PATH} not found; using manual evidence mapping")

    if os.path.exists(CONDITION_PATH):
        with open(CONDITION_PATH, "r", encoding="utf-8") as f:
            conditions = json.load(f)
    else:
        print(f"Warning: {CONDITION_PATH} not found; condition metadata will be skipped")

    return evidences, conditions

def build_code_map(evidences, conditions):
    base_map = {
        "E_91": "fever", "E_201": "cough", "E_53": "shortness_of_breath",
        "E_154": "chest_pain", "E_175": "fatigue", "E_25": "headache",
        "E_147": "nausea", "E_148": "vomiting", "E_51": "diarrhea",
        "E_193": "abdominal_pain", "E_97": "sore_throat", "E_181": "runny_nose",
        "E_144": "muscle_pain", "E_133": "joint_pain", "E_132": "rash",
        "E_76": "dizziness", "E_162": "weight_loss", "E_161": "loss_of_appetite",
        "E_163": "night_sweats", "E_151": "swelling", "E_155": "palpitations",
        "E_66": "back_pain", "E_114": "blurred_vision", "E_113": "frequent_urination",
        "E_112": "blood_in_urine", "E_111": "jaundice"
    }

    keyword_map = {
        "fever": ["fever", "febrile", "temperature"],
        "cough": ["cough"],
        "shortness_of_breath": ["shortness of breath", "difficulty breathing", "breathing difficulty", "dyspnea", "suffocate", "suffocating"],
        "chest_pain": ["chest pain", "pain in the chest", "tightness in chest"],
        "fatigue": ["fatigue", "tired", "tiring", "exhaustion", "weakness", "malaise"],
        "headache": ["headache", "headaches", "cephal", "migraine"],
        "nausea": ["nausea", "nauseous", "sick to my stomach", "queasy"],
        "vomiting": ["vomit", "vomiting", "throw up"],
        "diarrhea": ["diarrhea", "diarrhoea", "loose stools"],
        "abdominal_pain": ["abdominal pain", "stomach pain", "belly pain", "abdomen", "tummy"],
        "sore_throat": ["sore throat", "throat pain", "pharyngitis", "throat"],
        "runny_nose": ["runny nose", "nasal discharge", "nose that runs", "runny", "congestion"],
        "muscle_pain": ["muscle pain", "myalgia", "muscle ache"],
        "joint_pain": ["joint pain", "arthralgia", "joint ache"],
        "rash": ["rash", "lesion", "skin", "redness", "dermatitis", "pruritus", "itch"],
        "dizziness": ["dizzy", "dizziness", "lightheaded", "faint", "vertigo"],
        "weight_loss": ["weight loss", "lost weight"],
        "loss_of_appetite": ["loss of appetite", "no appetite", "appetite"],
        "night_sweats": ["night sweats", "sweats at night"],
        "swelling": ["swelling", "edema", "oedema", "swollen"],
        "palpitations": ["palpitations", "heart beating", "racing heart", "heartbeat"],
        "back_pain": ["back pain", "lumbar", "spine"],
        "blurred_vision": ["blurred vision", "vision", "sight"],
        "frequent_urination": ["urination", "pee often", "frequent urination"],
        "blood_in_urine": ["blood in urine", "hematuria"],
        "jaundice": ["jaundice", "yellow skin", "yellow eyes"]
    }

    codes_in_conditions = set()
    for condition in conditions.values():
        codes_in_conditions.update(condition.get("symptoms", {}).keys())

    auto_map = base_map.copy()
    for code, evidence in evidences.items():
        if code in auto_map:
            continue

        if evidence.get("is_antecedent"):
            continue

        question_text = " ".join(
            [str(evidence.get("question_en", "")), str(evidence.get("question_fr", "")), str(evidence.get("code_question", ""))]
        ).lower()

        best_feature = None
        best_score = 0
        for feature, keywords in keyword_map.items():
            score = sum(1 for keyword in keywords if keyword in question_text)
            if score > best_score:
                best_score = score
                best_feature = feature

        if best_feature and best_feature in FEATURES:
            if codes_in_conditions and code not in codes_in_conditions:
                continue
            auto_map[code] = best_feature

    return auto_map

# ─── Conditions ──────────────────────────────────────────────────────────────
CONDITIONS = [
    "Common Cold", "Influenza", "COVID-19", "Pneumonia",
    "Bronchitis", "Asthma", "GERD", "Peptic Ulcer",
    "Appendicitis", "Gastroenteritis", "Urinary Tract Infection",
    "Kidney Stones", "Hypertension", "Diabetes Type 2",
    "Migraine", "Tension Headache", "Anemia",
    "Hypothyroidism", "Anxiety Disorder", "Depression",
    "Allergic Rhinitis", "Sinusitis", "Otitis Media",
    "Conjunctivitis", "Dermatitis"
]


def generate_synthetic_data(n_samples: int = 8000) -> pd.DataFrame:
    """Generate synthetic training data with realistic symptom-condition correlations."""
    np.random.seed(42)
    rows = []

    # Symptom profiles per condition (symptom -> probability of being present)
    profiles = {
        "Common Cold": {
            "runny_nose": 0.95, "sore_throat": 0.85, "cough": 0.80,
            "fever": 0.30, "fatigue": 0.60, "headache": 0.40
        },
        "Influenza": {
            "fever": 0.95, "muscle_pain": 0.90, "fatigue": 0.90,
            "cough": 0.85, "headache": 0.80, "sore_throat": 0.60,
            "loss_of_appetite": 0.70
        },
        "COVID-19": {
            "fever": 0.80, "cough": 0.85, "fatigue": 0.85,
            "shortness_of_breath": 0.60, "muscle_pain": 0.70,
            "loss_of_appetite": 0.60, "headache": 0.50
        },
        "Pneumonia": {
            "fever": 0.90, "cough": 0.95, "shortness_of_breath": 0.85,
            "chest_pain": 0.70, "fatigue": 0.85, "muscle_pain": 0.50
        },
        "Bronchitis": {
            "cough": 0.98, "chest_pain": 0.50, "fatigue": 0.70,
            "shortness_of_breath": 0.40, "fever": 0.30
        },
        "Asthma": {
            "shortness_of_breath": 0.95, "cough": 0.85, "chest_pain": 0.70,
            "wheezing": 0.90
        },
        "GERD": {
            "abdominal_pain": 0.80, "nausea": 0.70, "chest_pain": 0.60
        },
        "Peptic Ulcer": {
            "abdominal_pain": 0.95, "nausea": 0.75, "vomiting": 0.50,
            "weight_loss": 0.40
        },
        "Appendicitis": {
            "abdominal_pain": 0.98, "fever": 0.80, "nausea": 0.85,
            "vomiting": 0.75, "loss_of_appetite": 0.80
        },
        "Gastroenteritis": {
            "diarrhea": 0.95, "nausea": 0.90, "vomiting": 0.85,
            "abdominal_pain": 0.85, "fever": 0.60
        },
        "Urinary Tract Infection": {
            "frequent_urination": 0.95, "blood_in_urine": 0.50,
            "fever": 0.60, "fatigue": 0.50
        },
        "Kidney Stones": {
            "blood_in_urine": 0.80, "frequent_urination": 0.70,
            "abdominal_pain": 0.90, "nausea": 0.60
        },
        "Hypertension": {
            "headache": 0.70, "dizziness": 0.65, "blurred_vision": 0.40,
            "palpitations": 0.40
        },
        "Diabetes Type 2": {
            "frequent_urination": 0.90, "fatigue": 0.85, "weight_loss": 0.60,
            "blurred_vision": 0.50
        },
        "Migraine": {
            "headache": 0.99, "nausea": 0.80, "vomiting": 0.55,
            "blurred_vision": 0.45, "dizziness": 0.50
        },
        "Tension Headache": {
            "headache": 0.99, "fatigue": 0.60, "neck_pain": 0.50
        },
        "Anemia": {
            "fatigue": 0.95, "shortness_of_breath": 0.70, "dizziness": 0.75,
            "palpitations": 0.65
        },
        "Hypothyroidism": {
            "fatigue": 0.90, "weight_loss": 0.30, "muscle_pain": 0.60,
            "swelling": 0.50
        },
        "Anxiety Disorder": {
            "palpitations": 0.85, "chest_pain": 0.60, "dizziness": 0.55,
            "shortness_of_breath": 0.55, "fatigue": 0.70
        },
        "Depression": {
            "fatigue": 0.90, "loss_of_appetite": 0.75, "weight_loss": 0.50
        },
        "Allergic Rhinitis": {
            "runny_nose": 0.95, "cough": 0.60, "rash": 0.30,
            "sore_throat": 0.40
        },
        "Sinusitis": {
            "headache": 0.85, "runny_nose": 0.80, "sore_throat": 0.50,
            "fever": 0.50, "fatigue": 0.60
        },
        "Otitis Media": {
            "fever": 0.80, "headache": 0.60, "fatigue": 0.50
        },
        "Conjunctivitis": {
            "blurred_vision": 0.60, "rash": 0.20
        },
        "Dermatitis": {
            "rash": 0.99, "swelling": 0.50
        }
    }

    samples_per_condition = n_samples // len(CONDITIONS)

    for condition in CONDITIONS:
        profile = profiles.get(condition, {})
        for _ in range(samples_per_condition):
            row = {f: 0 for f in FEATURES}
            row["condition"] = condition

            # Set symptoms based on profile
            for symptom, prob in profile.items():
                feat = symptom.replace(" ", "_")
                if feat in row:
                    row[feat] = 1 if np.random.random() < prob else 0

            # Random noise (other symptoms)
            for feat in FEATURES:
                if feat.startswith("age_") or feat.startswith("sex_"):
                    continue
                if row[feat] == 0 and np.random.random() < 0.05:
                    row[feat] = 1

            # Demographics
            age = np.random.randint(5, 85)
            row["age_group_child"] = 1 if age < 18 else 0
            row["age_group_adult"] = 1 if 18 <= age < 65 else 0
            row["age_group_elderly"] = 1 if age >= 65 else 0
            sex = np.random.choice(["M", "F"])
            row["sex_male"] = 1 if sex == "M" else 0
            row["sex_female"] = 1 if sex == "F" else 0

            rows.append(row)

    return pd.DataFrame(rows)


def train():
    os.makedirs(MODELS_DIR, exist_ok=True)

    if USE_REAL_DATA and os.path.exists(DATA_PATH):
        print("Loading real DDXPlus data...")
        # Since the file is large, we sample or read in chunks
        # For this demonstration, we'll read top 100k rows
        df_raw = pd.read_csv(DATA_PATH, nrows=100000)

        release_evidences, release_conditions = load_ddxplus_reference()
        CODE_MAP = build_code_map(release_evidences, release_conditions)
        print(f"Auto-mapped {len(CODE_MAP)} evidence codes to app features")

        print("Processing patients...")
        processed_rows = []
        for _, row in df_raw.iterrows():
            p_row = {f: 0 for f in FEATURES}
            
            # 1. Pathologies
            p_row["condition"] = row["PATHOLOGY"]
            
            # 2. Symptoms
            evidences = []
            try:
                evidences = ast.literal_eval(row["EVIDENCES"])
            except Exception:
                evidences = []

            for ev in evidences:
                # Handle codes like 'E_54_@_V_161' or just 'E_54'
                base_code = ev.split('_@_')[0] if '_@_' in ev else ev
                if base_code in CODE_MAP:
                    p_row[CODE_MAP[base_code]] = 1
            
            # 3. Demographics
            age = row["AGE"]
            p_row["age_group_child"] = 1 if age < 18 else 0
            p_row["age_group_adult"] = 1 if 18 <= age < 65 else 0
            p_row["age_group_elderly"] = 1 if age >= 65 else 0
            
            p_row["sex_male"] = 1 if row["SEX"] == "M" else 0
            p_row["sex_female"] = 1 if row["SEX"] == "F" else 0
            
            processed_rows.append(p_row)
        
        df = pd.DataFrame(processed_rows)
        # Filter to only conditions we handle in app (optional, but cleaner)
        df = df[df["condition"].isin(CONDITIONS)]
        if len(df) == 0:
             print("Warning: No matching conditions found in sample. Training on full sample.")
             df = pd.DataFrame(processed_rows)
             # Update CONDITIONS to match what's in the data
             globals()['CONDITIONS'] = df["condition"].unique().tolist()

    else:
        print("Generating synthetic DDXPlus-style training data...")
        df = generate_synthetic_data(8000)

    print(f"Dataset: {len(df)} samples, {len(CONDITIONS)} conditions")

    X = df[FEATURES].values
    y = df["condition"].values

    # Encode labels
    le = LabelEncoder()
    y_enc = le.fit_transform(y)

    # Scale features
    scaler = StandardScaler()
    X_scaled = scaler.fit_transform(X)

    # Train/test split
    X_train, X_test, y_train, y_test = train_test_split(
        X_scaled, y_enc, test_size=0.2, random_state=42, stratify=y_enc
    )

    # XGBoost classifier
    print("Training XGBoost classifier...")
    model = xgb.XGBClassifier(
        n_estimators=300,
        max_depth=6,
        learning_rate=0.1,
        subsample=0.8,
        colsample_bytree=0.8,
        use_label_encoder=False,
        eval_metric="mlogloss",
        random_state=42,
        n_jobs=-1
    )
    model.fit(
        X_train, y_train,
        eval_set=[(X_test, y_test)],
        verbose=50
    )

    y_pred = model.predict(X_test)
    acc = accuracy_score(y_test, y_pred)
    print(f"\nTest accuracy: {acc:.4f}")
    print("\nClassification Report:")
    print(classification_report(y_test, y_pred, target_names=le.classes_))

    # Save artifacts
    joblib.dump(model, os.path.join(MODELS_DIR, "xgboost_model.pkl"))
    joblib.dump(scaler, os.path.join(MODELS_DIR, "scaler.pkl"))
    joblib.dump(le, os.path.join(MODELS_DIR, "label_encoder.pkl"))

    # Save feature names
    import json
    with open(os.path.join(MODELS_DIR, "feature_names.json"), "w") as f:
        json.dump(FEATURES, f)

    print(f"\nModels saved to {MODELS_DIR}")


if __name__ == "__main__":
    train()
