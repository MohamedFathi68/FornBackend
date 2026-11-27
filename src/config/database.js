import mongoose from "mongoose";

let connectionPromise;

export async function connectDatabase(uri) {
  if (!uri) {
    throw new Error(
      "MONGODB_URI is missing. Create a .env file based on .env.example."
    );
  }

  if (mongoose.connection.readyState === 1) return mongoose.connection;

  if (!connectionPromise) {
    connectionPromise = mongoose
      .connect(uri, { serverSelectionTimeoutMS: 10000 })
      .then(() => mongoose.connection)
      .catch((error) => {
        connectionPromise = undefined;
        throw error;
      });
  }

  return connectionPromise;
}

export async function disconnectDatabase() {
  await mongoose.disconnect();
  connectionPromise = undefined;
}
