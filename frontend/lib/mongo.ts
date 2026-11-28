import { MongoClient, Db } from "mongodb";

const globalForMongo = globalThis as unknown as { mongoClient?: MongoClient };

export async function mongoDb(): Promise<Db> {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error("MONGODB_URI is not configured");
  if (!globalForMongo.mongoClient) {
    globalForMongo.mongoClient = new MongoClient(uri, { serverSelectionTimeoutMS: 2500 });
  }
  await globalForMongo.mongoClient.connect(); // no-op when already connected
  return globalForMongo.mongoClient.db(process.env.MONGODB_DB || "food_waste_nosql");
}

/** Best-effort audit event: MongoDB being down must never break a SQL transaction. */
export async function logEvent(event: Record<string, unknown>) {
  try {
    const db = await mongoDb();
    await db.collection("donation_events").insertOne({ ...event, timestamp: new Date() });
  } catch (e) {
    console.warn("MongoDB event log skipped:", (e as Error).message);
  }
}
