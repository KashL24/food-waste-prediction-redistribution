// NoSQL aggregation examples (mongosh "mongodb://localhost:27017" nosql/aggregations.js)
const d = db.getSiblingDB("food_waste_nosql");
print("--- Events per type");
printjson(d.donation_events.aggregate([
  { $group: { _id: "$event_type", count: { $sum: 1 }, last: { $max: "$timestamp" } } }, { $sort: { count: -1 } }]).toArray());
print("--- Prediction error (MAE) per donor");
printjson(d.prediction_history.aggregate([
  { $group: { _id: "$donor_id", comparisons: { $sum: 1 }, mae: { $avg: "$absolute_error" } } }, { $sort: { mae: 1 } }]).toArray());
print("--- Daily donated kg by category (from events)");
printjson(d.donation_events.aggregate([
  { $match: { event_type: "DONATION_CREATED" } },
  { $group: { _id: { day: { $dateToString: { format: "%Y-%m-%d", date: "$timestamp" } }, cat: "$category" }, kg: { $sum: "$quantity_kg" } } },
  { $sort: { "_id.day": -1 } }]).toArray());
