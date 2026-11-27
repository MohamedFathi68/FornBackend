import Counter from "../../database/models/counter.model.js";
import AppError from "../../utils/app-error.js";
import Card from "../cards/card.model.js";
import Disbursement from "./disbursement.model.js";

function normalizeDisbursement(body = {}) {
  const data =
    body && typeof body === "object" && !Array.isArray(body) ? body : {};
  const legacyPayment =
    typeof data.trader === "string" && data.trader.includes("[سداد مالي]");
  const kind = data.kind ?? data.type ?? (legacyPayment ? "payment" : "dispense");
  if (!["dispense", "payment"].includes(kind)) {
    throw new AppError(400, "نوع العملية يجب أن يكون dispense أو payment.");
  }
  const record = {
    cardId: data.cardId ?? data.card_id,
    cardName: data.cardName ?? data.card_name,
    trader: data.trader ?? "",
    kind,
    amount: data.amount,
    dateTime: data.dateTime ?? data.date_time ?? new Date(),
  };
  const receiptId = data.receiptId ?? data.receipt_id;
  if (receiptId !== undefined) record.receiptId = Number(receiptId);
  return record;
}

async function assignReceiptIds(records) {
  const missingCount = records.filter(
    (record) => record.receiptId === undefined
  ).length;
  if (!missingCount) return records;

  const latestReceipt = await Disbursement.findOne()
    .sort({ receiptId: -1 })
    .select({ receiptId: 1 })
    .lean();
  const suppliedMax = records.reduce(
    (max, record) => Math.max(max, record.receiptId ?? 0),
    latestReceipt?.receiptId ?? 0
  );
  await Counter.updateOne(
    { _id: "receipts" },
    { $max: { sequence: suppliedMax } },
    { upsert: true }
  );

  const counter = await Counter.findByIdAndUpdate(
    "receipts",
    { $inc: { sequence: missingCount } },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );
  let nextId = counter.sequence - missingCount + 1;
  return records.map((record) =>
    record.receiptId === undefined ? { ...record, receiptId: nextId++ } : record
  );
}

export async function listDisbursements() {
  const records = await Disbursement.find()
    .sort({ dateTime: -1, receiptId: -1 })
    .lean();
  return records.map((record) => ({
    ...record,
    kind:
      record.trader?.includes("[سداد مالي]")
        ? "payment"
        : record.kind || "dispense",
  }));
}

export async function createDisbursements(body, isBatch = false) {
  if (isBatch && !Array.isArray(body)) {
    throw new AppError(400, "أرسل مصفوفة سجلات للصرف الجماعي.");
  }

  const input = Array.isArray(body) ? body : [body];
  if (input.length === 0 || input.length > 500) {
    throw new AppError(400, "عدد السجلات يجب أن يكون بين 1 و500.");
  }

  const records = input.map(normalizeDisbursement);
  for (const record of records) {
    if (!Number.isSafeInteger(Number(record.cardId)) || Number(record.cardId) < 1) {
      throw new AppError(400, "رقم البطاقة غير صالح.");
    }
    record.cardId = Number(record.cardId);
  }

  const cardIds = [...new Set(records.map((record) => record.cardId))];
  const cards = await Card.find({ id: { $in: cardIds } }).lean();
  const cardsById = new Map(cards.map((card) => [card.id, card]));
  for (const record of records) {
    const card = cardsById.get(record.cardId);
    if (card?.isArchived) {
      throw new AppError(404, `البطاقة رقم ${record.cardId} غير موجودة أو مؤرشفة.`);
    }
    if (!card && !record.cardName) {
      throw new AppError(404, `البطاقة رقم ${record.cardId} غير موجودة.`);
    }
    record.cardName = record.cardName || card.name;
    if (
      record.kind === "payment" &&
      !String(record.trader).includes("[سداد مالي]")
    ) {
      record.trader = `${record.trader || card.trader} [سداد مالي]`;
    } else if (!record.trader) {
      record.trader = card?.trader || "";
    }
  }

  const dispenseRecords = records.filter((record) => record.kind === "dispense");
  if (dispenseRecords.length) {
    const lowerDates = dispenseRecords.map((record) => {
      const date = new Date(record.dateTime);
      if (Number.isNaN(date.getTime())) {
        throw new AppError(400, "تاريخ الصرف غير صالح.");
      }
      return date;
    });
    const earliest = new Date(Math.min(...lowerDates.map((date) => date.getTime())));
    const latest = new Date(Math.max(...lowerDates.map((date) => date.getTime())));
    const existing = await Disbursement.find({
      kind: { $ne: "payment" },
      trader: { $not: /\[سداد مالي\]/ },
      cardId: { $in: cardIds },
      dateTime: { $gte: new Date(earliest.toISOString().slice(0, 10)), $lt: new Date(latest.getTime() + 86400000) },
    }).select({ cardId: 1, dateTime: 1, amount: 1 }).lean();
    const counts = new Map();
    for (const item of existing) {
      const key = `${item.cardId}:${item.dateTime.toISOString().slice(0, 10)}`;
      counts.set(key, (counts.get(key) || 0) + 1);
    }

    for (const record of dispenseRecords) {
      const date = new Date(record.dateTime);
      const dayKey = `${record.cardId}:${date.toISOString().slice(0, 10)}`;
      record.alreadyDispensedToday = (counts.get(dayKey) || 0) > 0;
      record.isAdvance = record.alreadyDispensedToday;
      counts.set(dayKey, (counts.get(dayKey) || 0) + 1);
    }
  }

  const recordsWithIds = await assignReceiptIds(records);
  const created = await Disbursement.insertMany(recordsWithIds, { ordered: true });
  return Array.isArray(body) ? created : created[0];
}

export async function deleteDisbursement(receiptId) {
  const result = await Disbursement.deleteOne({ receiptId });
  if (!result.deletedCount) throw new AppError(404, "الإيصال غير موجود.");
  return { deleted: true, receiptId };
}
