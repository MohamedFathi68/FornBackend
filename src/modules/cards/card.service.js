import Counter from "../../database/models/counter.model.js";
import Card from "./card.model.js";
import AppError from "../../utils/app-error.js";

function normalizeCard(body = {}) {
  const data =
    body && typeof body === "object" && !Array.isArray(body) ? body : {};
  return {
    name: data.name,
    group: data.group ?? data.group_name ?? "",
    station: data.station ?? "",
    loafCount: data.loafCount ?? data.loaf_count,
    trader: data.trader,
    isPrepaid: data.isPrepaid ?? data.is_prepaid ?? false,
    notes: data.notes ?? "",
  };
}

export async function listCards() {
  return Card.find().sort({ id: 1 }).lean();
}

export async function createCard(body) {
  const latestCard = await Card.findOne()
    .sort({ id: -1 })
    .select({ id: 1 })
    .lean();
  await Counter.updateOne(
    { _id: "cards" },
    { $max: { sequence: latestCard?.id ?? 0 } },
    { upsert: true }
  );
  const counter = await Counter.findByIdAndUpdate(
    "cards",
    { $inc: { sequence: 1 } },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );
  return Card.create({ ...normalizeCard(body), id: counter.sequence });
}

export async function updateCard(id, body) {
  const card = await Card.findOneAndUpdate(
    { id },
    { $set: normalizeCard(body) },
    { new: true, runValidators: true }
  );
  if (!card) throw new AppError(404, "البطاقة غير موجودة.");
  return card;
}

export async function deleteCard(id) {
  const card = await Card.findOneAndDelete({ id });
  if (!card) throw new AppError(404, "البطاقة غير موجودة.");
  return { deleted: true, id };
}
