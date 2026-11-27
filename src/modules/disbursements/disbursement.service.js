import Counter from "../../database/models/counter.model.js";
import AppError from "../../utils/app-error.js";
import Disbursement from "./disbursement.model.js";

function normalizeDisbursement(body = {}) {
  const data =
    body && typeof body === "object" && !Array.isArray(body) ? body : {};
  const record = {
    cardId: data.cardId ?? data.card_id,
    cardName: data.cardName ?? data.card_name,
    trader: data.trader ?? "",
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
  return Disbursement.find().sort({ dateTime: -1, receiptId: -1 }).lean();
}

export async function createDisbursements(body, isBatch = false) {
  if (isBatch && !Array.isArray(body)) {
    throw new AppError(400, "أرسل مصفوفة سجلات للصرف الجماعي.");
  }

  const input = Array.isArray(body) ? body : [body];
  if (input.length === 0 || input.length > 500) {
    throw new AppError(400, "عدد السجلات يجب أن يكون بين 1 و500.");
  }

  const records = await assignReceiptIds(input.map(normalizeDisbursement));
  const created = await Disbursement.insertMany(records, { ordered: true });
  return Array.isArray(body) ? created : created[0];
}

export async function deleteDisbursement(receiptId) {
  const result = await Disbursement.deleteOne({ receiptId });
  if (!result.deletedCount) throw new AppError(404, "الإيصال غير موجود.");
  return { deleted: true, receiptId };
}
