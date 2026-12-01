import Counter from "../../database/models/counter.model.js";
import AppError from "../../utils/app-error.js";
import Card from "../cards/card.model.js";
import Disbursement from "./disbursement.model.js";
import {
  LOAF_PRICE_EGP,
  ensureMonthlyLedger,
  monthKeyFromDate,
  roundMoney,
  recalculateLedger,
} from "../cards/card.service.js";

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
    amount: data.quantity ?? data.dispensedLoaves ?? data.amount,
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

export async function listCardDisbursements(cardId, month) {
  const filter = { cardId };
  if (month) {
    if (!/^\d{4}-\d{2}$/.test(month)) {
      throw new AppError(400, "صيغة الشهر يجب أن تكون YYYY-MM.");
    }
    const [year, monthNumber] = month.split("-").map(Number);
    const start = new Date(Date.UTC(year, monthNumber - 1, 1));
    const end = new Date(Date.UTC(year, monthNumber, 1));
    filter.dateTime = { $gte: start, $lt: end };
  }
  return Disbursement.find(filter).sort({ dateTime: -1, receiptId: -1 }).lean();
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
  const cards = await Card.find({ id: { $in: cardIds } });
  const cardsById = new Map(cards.map((card) => [card.id, card]));
  for (const record of records) {
    const card = cardsById.get(record.cardId);
    if (card?.isArchived) {
      throw new AppError(404, `البطاقة رقم ${record.cardId} غير موجودة أو مؤرشفة.`);
    }
    if (!card && record.kind === "dispense") {
      throw new AppError(404, `البطاقة رقم ${record.cardId} غير موجودة.`);
    }
    if (!card && !record.cardName) {
      throw new AppError(404, `البطاقة رقم ${record.cardId} غير موجودة.`);
    }
    record.cardName = record.cardName || card.name;
    record.cardHolderName = record.cardName;
    if (
      record.kind === "payment" &&
      !String(record.trader).includes("[سداد مالي]")
    ) {
      record.trader = `${record.trader || card.trader} [سداد مالي]`;
    } else if (!record.trader) {
      record.trader = card?.trader || "";
    }
  }

  const recordsWithIds = await assignReceiptIds(records);
  const created = [];
  for (const record of recordsWithIds) {
    if (record.kind === "dispense") {
      const card = cardsById.get(record.cardId);
      const quantity = Number(record.amount);
      if (!Number.isSafeInteger(quantity) || quantity < 1 || quantity > 500) {
        throw new AppError(400, "عدد الأرغفة يجب أن يكون عدداً صحيحاً بين 1 و500.");
      }
      const date = new Date(record.dateTime);
      if (Number.isNaN(date.getTime())) throw new AppError(400, "تاريخ الصرف غير صالح.");
      const day = date.getUTCDate();
      const month = monthKeyFromDate(date);

      const dayStart = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), day));
      const dayEnd = new Date(dayStart.getTime() + 86400000);
      const previous = await Disbursement.find({
        cardId: card.id,
        kind: { $ne: "payment" },
        dateTime: { $gte: dayStart, $lt: dayEnd },
      }).sort({ dateTime: 1 }).lean();
      record.alreadyDispensedToday = previous.length > 0;
      record.todayDispensesCount = previous.length;

      const ledger = ensureMonthlyLedger(card, month);
      const dayEntry = ledger.days.find((entry) => entry.day === day);
      const cost = roundMoney(quantity * LOAF_PRICE_EGP);
      const walletBalanceBefore = roundMoney(card.prepaidBalance || 0);
      const walletDeducted = card.isPrepaid
        ? roundMoney(Math.min(walletBalanceBefore, cost))
        : 0;
      const uncoveredCost = roundMoney(cost - walletDeducted);

      card.prepaidBalance = roundMoney(walletBalanceBefore - walletDeducted);
      dayEntry.withdrawnLoaves += quantity;
      dayEntry.remainingDailyBalance = dayEntry.dailyQuota - dayEntry.withdrawnLoaves;
      dayEntry.dispensedCount = Math.max(
        dayEntry.dispensedCount || 0,
        previous.length
      ) + 1;
      dayEntry.transactionsCount = Math.max(
        dayEntry.transactionsCount || 0,
        previous.length
      ) + 1;
      dayEntry.walletAmountDeducted = roundMoney(
        dayEntry.walletAmountDeducted + walletDeducted
      );
      recalculateLedger(ledger, card.membersCount || 1);

      if (walletDeducted > 0) {
        card.prepaidTransactions.push({
          type: "dispense",
          amount: -walletDeducted,
          balanceAfter: card.prepaidBalance,
          dateTime: date,
          receiptId: record.receiptId,
          note: `${quantity} رغيف - خصم المبلغ المقدم`,
        });
      }
      await card.save();

      record.dispensedLoaves = quantity;
      record.cardHolderName = card.name;
      record.membersCount = card.membersCount || 1;
      record.remainingMonthlyQuota = ledger.remainingMonthlyQuota;
      record.monthlyWithdrawnLoaves = ledger.totalWithdrawnMonth;
      record.earnedPoints = ledger.earnedPoints;
      record.todayTotalWithdrawn = dayEntry.withdrawnLoaves;
      record.todayDispensesCount = dayEntry.dispensedCount;
      record.walletBalance = card.prepaidBalance;
      record.walletAmountDeducted = walletDeducted;
      record.billingMode = walletDeducted === cost
        ? "prepaid"
        : walletDeducted > 0
          ? "mixed"
          : "postpaid";
      record.monthKey = month;
      record.isAdvance = record.alreadyDispensedToday;

      const saved = await Disbursement.create(record);
      const result = saved.toObject();
      result.alreadyDispensedToday = previous.length > 0;
      result.todayDispensesCount = dayEntry.dispensedCount;
      result.todayTotalWithdrawn = dayEntry.withdrawnLoaves;
      result.previousDispensesToday = previous;
      result.dailyLedger = dayEntry;
      result.monthSummary = ledger;
      result.walletBalance = card.prepaidBalance;
      result.walletAmountDeducted = walletDeducted;
      result.uncoveredCost = uncoveredCost;
      result.billingMode = record.billingMode;
      created.push(result);
    } else {
      if (record.amount === undefined || record.amount === null) {
        throw new AppError(400, "قيمة العملية مطلوبة.");
      }
      const saved = await Disbursement.create(record);
      created.push(saved.toObject());
    }
  }
  return Array.isArray(body) ? created : created[0];
}

export async function deleteDisbursement(receiptId) {
  const record = await Disbursement.findOne({ receiptId });
  if (!record) throw new AppError(404, "الإيصال غير موجود.");

  if (record.kind !== "payment") {
    const card = await Card.findOne({ id: record.cardId });
    if (card) {
      const date = new Date(record.dateTime);
      const month = monthKeyFromDate(date);
      const ledger = ensureMonthlyLedger(card, month);
      const dayEntry = ledger.days.find((entry) => entry.day === date.getUTCDate());
      if (dayEntry) {
        dayEntry.withdrawnLoaves = Math.max(
          0,
          dayEntry.withdrawnLoaves - (record.dispensedLoaves || record.amount || 0)
        );
        dayEntry.remainingDailyBalance =
          dayEntry.dailyQuota - dayEntry.withdrawnLoaves;
        dayEntry.dispensedCount = Math.max(0, dayEntry.dispensedCount - 1);
        dayEntry.transactionsCount = Math.max(0, dayEntry.transactionsCount - 1);
        dayEntry.walletAmountDeducted = Math.max(
          0,
          dayEntry.walletAmountDeducted - (record.walletAmountDeducted || 0)
        );
      }

      if (record.walletAmountDeducted > 0) {
        card.prepaidBalance = roundMoney(
          (card.prepaidBalance || 0) + record.walletAmountDeducted
        );
        card.prepaidTransactions = card.prepaidTransactions.filter(
          (transaction) => transaction.receiptId !== receiptId
        );
      }
      recalculateLedger(ledger, card.membersCount || 1);
      await card.save();
    }
  }

  await Disbursement.deleteOne({ receiptId });
  return { deleted: true, receiptId };
}
