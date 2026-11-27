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

export async function listCards({ includeArchived = false } = {}) {
  const filter = includeArchived ? {} : { isArchived: { $ne: true } };
  return Card.find(filter).sort({ id: 1 }).lean();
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
    { id, isArchived: { $ne: true } },
    { $set: normalizeCard(body) },
    { new: true, runValidators: true }
  );
  if (!card) throw new AppError(404, "البطاقة غير موجودة.");
  return card;
}

export async function deleteCard(id) {
  const card = await Card.findOneAndUpdate(
    { id, isArchived: { $ne: true } },
    { $set: { isArchived: true, archivedAt: new Date(), missingSince: null } },
    { new: true }
  );
  if (!card) throw new AppError(404, "البطاقة غير موجودة.");
  return { deleted: true, archived: true, id, archivedAt: card.archivedAt };
}

export async function restoreCard(id) {
  const card = await Card.findOneAndUpdate(
    { id, isArchived: true },
    { $set: { isArchived: false, archivedAt: null, missingSince: null } },
    { new: true }
  );
  if (!card) throw new AppError(404, "البطاقة المؤرشفة غير موجودة.");
  return card;
}

export async function reconcileCards({ presentCardIds, graceDays = 30 } = {}) {
  if (
    !Array.isArray(presentCardIds) ||
    presentCardIds.some((id) => !Number.isSafeInteger(id) || id < 1)
  ) {
    throw new AppError(400, "أرسل قائمة صحيحة بأرقام البطاقات الموجودة.");
  }
  if (!Number.isInteger(graceDays) || graceDays < 1 || graceDays > 3650) {
    throw new AppError(400, "فترة الاحتفاظ يجب أن تكون بين يوم و3650 يوماً.");
  }

  const now = new Date();
  const archiveBefore = new Date(now.getTime() - graceDays * 86400000);
  const presentIds = [...new Set(presentCardIds)];
  const presentIdSet = new Set(presentIds);
  const cards = await Card.find().select({ id: 1, isArchived: 1, missingSince: 1 }).lean();
  const operations = [];
  const pendingIds = [];
  const archivedIds = [];
  const restoredIds = [];

  for (const card of cards) {
    const isPresent = presentIdSet.has(card.id);
    if (isPresent) {
      if (card.missingSince) {
        operations.push({
          updateOne: {
            filter: { id: card.id },
            update: {
              $set: { isArchived: false, archivedAt: null },
              $unset: { missingSince: 1 },
            },
          },
        });
        if (card.isArchived) restoredIds.push(card.id);
      }
      continue;
    }

    if (card.isArchived) continue;
    if (card.missingSince && card.missingSince <= archiveBefore) {
      operations.push({
        updateOne: {
          filter: { id: card.id, isArchived: { $ne: true } },
          update: { $set: { isArchived: true, archivedAt: now } },
        },
      });
      archivedIds.push(card.id);
    } else {
      operations.push({
        updateOne: {
          filter: { id: card.id, missingSince: null },
          update: { $set: { missingSince: now } },
        },
      });
      pendingIds.push(card.id);
    }
  }

  if (operations.length) await Card.bulkWrite(operations);
  return { archivedIds, pendingIds, restoredIds, graceDays };
}
