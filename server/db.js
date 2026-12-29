/* ============================================================
   Database Connection — MongoDB (Mongoose) with Auto JSON Fallback
   Set MONGODB_URI in .env to use MongoDB Atlas / local MongoDB.
   Leave MONGODB_URI blank to run instantly using data/cineshelf-db.json.
   ============================================================ */

const mongoose = require("mongoose");

let dbMode = "json";

async function connectDatabase() {
  const uri = (process.env.MONGODB_URI || "").trim();
  if (!uri) {
    dbMode = "json";
    console.log("  [DB] MONGODB_URI not set — using local JSON database (data/cineshelf-db.json).");
    return dbMode;
  }

  try {
    await mongoose.connect(uri, {
      serverSelectionTimeoutMS: 7000,
    });
    dbMode = "mongodb";
    console.log("  [DB] Connected to MongoDB successfully.");
  } catch (err) {
    console.warn("  [DB] MongoDB connection failed — falling back to local JSON database:", err.message);
    dbMode = "json";
  }

  return dbMode;
}

function getDbMode() {
  return dbMode;
}

module.exports = { connectDatabase, getDbMode };
