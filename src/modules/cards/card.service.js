import Counter from "../../database/models/counter.model.js";
import Card from "./card.model.js";
import AppError from "../../utils/app-error.js";
import crypto from "node:crypto";

export const LOAF_PRICE_EGP = 0.20;

export function hashPinCode(pinCode) {
  if (pinCode === null || pinCode === undefined || pinCode === "") return null;
  const pin = String(pinCode);
  if (!/^\d{4,12}$/.test(pin)) {
    throw new AppError(400, "الرقم السري يجب أن يكون من 4 إلى 12 رقماً.");
  }
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(pin, salt, 64).toString("hex");
  return `scrypt$${salt}$${derived}`;
}

export function monthKeyFromDate(date) {
  const validDate = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(validDate.getTime())) throw new AppError(400, "التاريخ غير صالح.");
  return `${validDate.getUTCFullYear()}-${String(validDate.getUTCMonth() + 1).padStart(2, "0")}`;
}

export function daysInMonth(month) {
  const match = /^(\d{4})-(\d{2})$/.exec(month);
  if (!match) throw new AppError(400, "صيغة الشهر يجب أن تكون YYYY-MM.");
  return new Date(Date.UTC(Number(match[1]), Number(match[2]), 0)).getUTCDate();
}

export function roundMoney(value) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function recalculateLedger(ledger, membersCount) {
  const count = ledger.daysInMonth;
  ledger.monthlyQuota = membersCount * 5 * count;
  ledger.days = Array.from({ length: count }, (_, index) => {
    const day = index + 1;
    const existing = ledger.days?.find((entry) => entry.day === day);
    const withdrawn = existing?.withdrawnLoaves ?? 0;
    const dispensedCount = existing?.dispensedCount ?? existing?.transactionsCount ?? 0;
    const transactionsCount = existing?.transactionsCount ?? dispensedCount;
    const walletAmountDeducted = existing?.walletAmountDeducted ?? 0;
    return {
      day,
      dailyQuota: membersCount * 5,
      withdrawnLoaves: withdrawn,
      remainingDailyBalance: membersCount * 5 - withdrawn,
      dispensedCount,
      transactionsCount,
      walletAmountDeducted,
    };
  });
  ledger.totalWithdrawnMonth = ledger.days.reduce(
    (sum, entry) => sum + entry.withdrawnLoaves,
    0
  );
  ledger.remainingMonthlyQuota = ledger.monthlyQuota - ledger.totalWithdrawnMonth;
  ledger.earnedPoints = ledger.remainingMonthlyQuota;
  return ledger;
}

export function ensureMonthlyLedger(card, month) {
  const count = daysInMonth(month);
  let ledger = card.monthlyLedgers?.find((item) => item.month === month);
  if (!ledger) {
    ledger = {
      month,
      daysInMonth: count,
      monthlyQuota: 0,
      totalWithdrawnMonth: 0,
      remainingMonthlyQuota: 0,
      earnedPoints: 0,
      days: [],
    };
    card.monthlyLedgers.push(ledger);
  }
  ledger.daysInMonth = count;
  return recalculateLedger(ledger, card.membersCount || 1);
}

export function getLedger(card, month) {
  ensureMonthlyLedger(card, month);
  return card.monthlyLedgers.find((item) => item.month === month);
}

function normalizeCard(body = {}) {
  const data =
    body && typeof body === "object" && !Array.isArray(body) ? body : {};
  return {
    name: data.name,
    nationalId: data.nationalId ?? data.national_id,
    smartCardNumber: data.smartCardNumber ?? data.smart_card_number,
    membersCount: data.membersCount ?? data.members_count,
    group: data.group ?? data.group_name,
    station: data.station,
    loafCount: data.loafCount ?? data.loaf_count,
    trader: data.trader,
    isPrepaid: data.isPrepaid ?? data.is_prepaid,
    notes: data.notes,
  };
}

export async function listCards({ includeArchived = false } = {}) {
  const filter = includeArchived ? {} : { isArchived: { $ne: true } };
  return Card.find(filter).sort({ id: 1 }).lean();
}

export async function createCard(body) {
  const input = normalizeCard(body);
  const pinCode = body?.pinCode ?? body?.pin_code;

  const identity = [];
  if (input.nationalId) identity.push({ nationalId: input.nationalId });
  if (input.smartCardNumber) identity.push({ smartCardNumber: input.smartCardNumber });
  if (!identity.length && input.name) identity.push({ name: input.name });

  if (identity.length) {
    const existingCard = await Card.findOne({
      $or: identity,
    });
    if (existingCard) {
      for (const [key, value] of Object.entries(input)) {
        if (value !== undefined) existingCard[key] = value;
      }
      if (pinCode !== undefined) {
        existingCard.pinCode = hashPinCode(pinCode);
      }
      existingCard.membersCount = existingCard.membersCount || 1;
      existingCard.isArchived = false;
      existingCard.archivedAt = null;
      existingCard.missingSince = null;
      await existingCard.save();
      return existingCard;
    }
  }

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
  const data = normalizeCard(body);
  if (data.nationalId === undefined) data.nationalId = null;
  if (data.smartCardNumber === undefined) data.smartCardNumber = null;
  if (data.membersCount === undefined) data.membersCount = 1;
  const newPinCode = body?.pinCode ?? body?.pin_code;
  if (newPinCode !== undefined) data.pinCode = hashPinCode(newPinCode);
  return Card.create({ ...data, id: counter.sequence });
}

export async function updateCard(id, body) {
  const card = await Card.findOne({ id, isArchived: { $ne: true } });
  if (!card) throw new AppError(404, "البطاقة غير موجودة.");
  const data = normalizeCard(body);
  for (const [key, value] of Object.entries(data)) {
    if (value !== undefined) card[key] = value;
  }
  const pinCode = body?.pinCode ?? body?.pin_code;
  if (pinCode !== undefined) card.pinCode = hashPinCode(pinCode);
  card.membersCount = card.membersCount || 1;
  for (const ledger of card.monthlyLedgers || []) {
    recalculateLedger(ledger, card.membersCount);
  }
  await card.save();
  return card;
}

export async function topUpCard(id, body) {
  const card = await Card.findOne({ id, isArchived: { $ne: true } });
  if (!card) throw new AppError(404, "البطاقة غير موجودة.");
  const amount = Number(body?.amount);
  if (!Number.isFinite(amount) || amount <= 0 || amount > 1000000) {
    throw new AppError(400, "قيمة شحن المحفظة يجب أن تكون أكبر من صفر.");
  }
  card.prepaidBalance = roundMoney((card.prepaidBalance || 0) + amount);
  card.isPrepaid = body?.isPrepaid ?? body?.is_prepaid ?? true;
  card.prepaidTransactions.push({
    type: "topup",
    amount: roundMoney(amount),
    balanceAfter: card.prepaidBalance,
    dateTime: body?.dateTime ? new Date(body.dateTime) : new Date(),
    note: body?.note || "",
  });
  await card.save();
  return card;
}

export async function manageCardWallet(id, body) {
  const card = await Card.findOne({ id, isArchived: { $ne: true } });
  if (!card) throw new AppError(404, "البطاقة غير موجودة.");
  if (body?.isPrepaid !== undefined) card.isPrepaid = Boolean(body.isPrepaid);
  if (body?.is_prepaid !== undefined) card.isPrepaid = Boolean(body.is_prepaid);
  if (body?.prepaidBalance !== undefined) {
    const balance = Number(body.prepaidBalance);
    if (!Number.isFinite(balance) || balance < 0) {
      throw new AppError(400, "رصيد المحفظة يجب أن يكون رقماً غير سالب.");
    }
    card.prepaidBalance = roundMoney(balance);
    card.prepaidTransactions.push({
      type: "adjustment",
      amount: 0,
      balanceAfter: card.prepaidBalance,
      dateTime: new Date(),
      note: body?.note || "تعديل رصيد المحفظة",
    });
  }
  await card.save();
  return card;
}

export async function getCardMonthlyLedger(id, month) {
  const card = await Card.findOne({ id, isArchived: { $ne: true } });
  if (!card) throw new AppError(404, "البطاقة غير موجودة.");
  const selectedMonth = month || monthKeyFromDate(new Date());
  const ledger = getLedger(card, selectedMonth);
  await card.save();
  return {
    cardId: card.id,
    cardHolderName: card.name,
    membersCount: card.membersCount || 1,
    walletBalance: roundMoney(card.prepaidBalance || 0),
    isPrepaid: card.isPrepaid,
    ledger,
  };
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
  const card = await Card.findOne({ id, isArchived: true });
  if (!card) throw new AppError(404, "البطاقة المؤرشفة غير موجودة.");
  card.isArchived = false;
  card.archivedAt = null;
  card.missingSince = null;
  await card.save();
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
