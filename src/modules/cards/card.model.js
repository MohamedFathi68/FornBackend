import mongoose from "mongoose";

const walletTransactionSchema = new mongoose.Schema(
  {
    type: { type: String, enum: ["topup", "dispense", "adjustment"], required: true },
    amount: { type: Number, required: true },
    balanceAfter: { type: Number, required: true, min: 0 },
    dateTime: { type: Date, required: true, default: Date.now },
    receiptId: { type: Number, default: null },
    note: { type: String, default: "", maxlength: 500 },
  },
  { _id: false }
);

const monthlyDaySchema = new mongoose.Schema(
  {
    day: { type: Number, required: true, min: 1, max: 31 },
    dailyQuota: { type: Number, required: true, min: 0 },
    withdrawnLoaves: { type: Number, required: true, min: 0, default: 0 },
    remainingDailyBalance: { type: Number, required: true, default: 0 },
    dispensedCount: { type: Number, required: true, min: 0, default: 0 },
    transactionsCount: { type: Number, required: true, min: 0, default: 0 },
    walletAmountDeducted: { type: Number, required: true, min: 0, default: 0 },
  },
  { _id: false }
);

const monthlyLedgerSchema = new mongoose.Schema(
  {
    month: { type: String, required: true, match: /^\d{4}-\d{2}$/ },
    daysInMonth: { type: Number, required: true, min: 28, max: 31 },
    monthlyQuota: { type: Number, required: true, min: 0 },
    totalWithdrawnMonth: { type: Number, required: true, min: 0, default: 0 },
    remainingMonthlyQuota: { type: Number, required: true, default: 0 },
    earnedPoints: { type: Number, required: true, default: 0 },
    days: { type: [monthlyDaySchema], default: [] },
  },
  { _id: false }
);

const cardSchema = new mongoose.Schema(
  {
    id: { type: Number, required: true, unique: true, min: 1, index: true },
    name: { type: String, required: true, trim: true, maxlength: 160 },
    nationalId: { type: String, default: null, trim: true, maxlength: 30 },
    smartCardNumber: { type: String, default: null, trim: true, maxlength: 100 },
    pinCode: { type: String, default: null, select: false, maxlength: 255 },
    membersCount: { type: Number, default: 1, min: 1, max: 100 },
    group: { type: String, default: "", trim: true, maxlength: 160 },
    station: { type: String, default: "", trim: true, maxlength: 120 },
    loafCount: { type: Number, required: true, min: 1, max: 500 },
    trader: { type: String, required: true, trim: true, maxlength: 120 },
    isPrepaid: { type: Boolean, default: false },
    prepaidBalance: { type: Number, default: 0, min: 0 },
    prepaidTransactions: { type: [walletTransactionSchema], default: [] },
    monthlyLedgers: { type: [monthlyLedgerSchema], default: [] },
    notes: { type: String, default: "", trim: true, maxlength: 1000 },
    isArchived: { type: Boolean, default: false, index: true },
    archivedAt: { type: Date, default: null },
    missingSince: { type: Date, default: null },
  },
  { timestamps: true, versionKey: false }
);

const Card = mongoose.model("Card", cardSchema);

export default Card;
