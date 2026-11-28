import json
import os
import joblib
import pandas as pd
from sklearn.ensemble import RandomForestRegressor
from sklearn.model_selection import train_test_split
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score
from sklearn.dummy import DummyRegressor
from math import sqrt

DATA="data/demo_surplus.csv"
if not os.path.exists(DATA):
    raise SystemExit("Run python generate_demo_data.py first")
df=pd.read_csv(DATA)
features=["donor_id","day_of_week","month","food_category_code","historical_average","previous_week_surplus"]
X=df[features]; y=df["surplus_kg"]
X_train,X_test,y_train,y_test=train_test_split(X,y,test_size=0.2,random_state=42)
baseline=DummyRegressor(strategy="mean").fit(X_train,y_train)
model=RandomForestRegressor(n_estimators=200,random_state=42,min_samples_leaf=2)
model.fit(X_train,y_train)
pred=model.predict(X_test)
base_pred=baseline.predict(X_test)
print("Random Forest MAE:",round(mean_absolute_error(y_test,pred),3))
print("Random Forest RMSE:",round(sqrt(mean_squared_error(y_test,pred)),3))
print("Random Forest R2:",round(r2_score(y_test,pred),3))
print("Baseline MAE:",round(mean_absolute_error(y_test,base_pred),3))
metrics={"model":"RandomForestRegressor","rf_mae":round(mean_absolute_error(y_test,pred),3),
         "rf_rmse":round(sqrt(mean_squared_error(y_test,pred)),3),"rf_r2":round(r2_score(y_test,pred),3),
         "baseline_mae":round(mean_absolute_error(y_test,base_pred),3),"rows":int(len(df)),"data":"synthetic demo"}
os.makedirs("artifacts",exist_ok=True)
joblib.dump({"model":model,"features":features,"category_map":{"Cooked Food":0,"Vegetables":1,"Bakery":2,"Dairy":3}}, "artifacts/model.joblib")
json.dump(metrics,open("artifacts/metrics.json","w"),indent=2)
print("Saved artifacts/model.joblib and metrics.json")
