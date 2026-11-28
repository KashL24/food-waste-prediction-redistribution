import os
import numpy as np
import pandas as pd

os.makedirs("data", exist_ok=True)
rng=np.random.default_rng(42)
rows=[]
for donor in range(1,31):
    base=rng.uniform(5,25)
    for day in range(365):
        dow=day%7
        seasonal=2.5 if dow in (5,6) else 0
        category=int(rng.integers(0,4))
        category_effect=[0,2,4,1][category]
        prev=float(max(0,base+seasonal+category_effect+rng.normal(0,3)))
        target=max(0,base+seasonal+category_effect+rng.normal(0,3))
        rows.append({"donor_id":donor,"day_of_week":dow,"month":(day%365)//30+1,
                     "food_category_code":category,"historical_average":base,
                     "previous_week_surplus":prev,"surplus_kg":target})
pd.DataFrame(rows).to_csv("data/demo_surplus.csv",index=False)
print("Created synthetic demo data. Do not describe it as real-world collected data.")
