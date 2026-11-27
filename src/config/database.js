import mongoose from "mongoose";

export async function connectDatabase(uri) {
  if (!uri) {
    throw new Error(
      "MONGODB_URI is missing. Create a .env file based on .env.example."
    );
  }

  await mongoose.connect(uri, { serverSelectionTimeoutMS: 10000 });
  return mongoose.connection;
}

export async function disconnectDatabase() {
  await mongoose.disconnect();
}
