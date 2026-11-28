// Run with:  mongosh "mongodb://localhost:27017" nosql/setup.js
// Creates the collections with JSON-Schema validation + indexes. Safe to re-run.
const dbx = db.getSiblingDB("food_waste_nosql");

function ensure(name, validator) {
  if (dbx.getCollectionNames().includes(name)) dbx.runCommand({ collMod: name, validator, validationLevel: "moderate" });
  else dbx.createCollection(name, { validator });
}

ensure("prediction_results", { $jsonSchema: { bsonType: "object",
  required: ["donor_id", "predicted_surplus_kg", "model_name", "created_at"],
  properties: { donor_id: { bsonType: ["int", "long", "double"] },
    predicted_surplus_kg: { bsonType: ["double", "int", "long"], minimum: 0 },
    model_name: { bsonType: "string" }, created_at: { bsonType: "date" } } } });
ensure("prediction_history", { $jsonSchema: { bsonType: "object",
  required: ["donor_id", "predicted_quantity", "actual_quantity", "absolute_error", "created_at"],
  properties: { absolute_error: { bsonType: ["double", "int", "long"], minimum: 0 } } } });
ensure("donation_events", { $jsonSchema: { bsonType: "object",
  required: ["event_type", "timestamp"], properties: { event_type: { bsonType: "string" }, timestamp: { bsonType: "date" } } } });

dbx.prediction_results.createIndex({ donor_id: 1, created_at: -1 });
dbx.prediction_history.createIndex({ donor_id: 1, created_at: -1 });
dbx.donation_events.createIndex({ donation_id: 1, timestamp: -1 });
dbx.donation_events.createIndex({ event_type: 1 });
// events are an audit/analytics log: expire after 1 year
dbx.donation_events.createIndex({ timestamp: 1 }, { expireAfterSeconds: 365 * 24 * 3600 });

if (dbx.donation_events.countDocuments() === 0) {
  dbx.donation_events.insertMany([
    { donation_id: 1, event_type: "DONATION_CREATED", actor_id: 1, quantity_kg: 25, category: "Cooked Food", timestamp: new Date() },
    { donation_id: 1, event_type: "REQUEST_CREATED", request_id: 1, actor_id: 3, quantity_kg: 8, timestamp: new Date() }]);
}
print("MongoDB setup complete");
