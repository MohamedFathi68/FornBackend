import mongoose from "mongoose";

const disbursementSchema = new mongoose.Schema(
  {
    receiptId: { type: Number, required: true, unique: true, index: true },
    cardId: { type: Number, required: true, index: true },
    cardName: { type: String, required: true, trim: true, maxlength: 160 },
    cardHolderName: { type: String, default: "", trim: true, maxlength: 160 },
    membersCount: { type: Number, default: 1, min: 1 },
    dispensedLoaves: { type: Number, default: null, min: 0 },
    remainingMonthlyQuota: { type: Number, default: null },
    monthlyWithdrawnLoaves: { type: Number, default: null, min: 0 },
    earnedPoints: { type: Number, default: null },
    todayTotalWithdrawn: { type: Number, default: null, min: 0 },
    todayDispensesCount: { type: Number, default: null, min: 0 },
    walletBalance: { type: Number, default: null, min: 0 },
    walletAmountDeducted: { type: Number, default: null, min: 0 },
    billingMode: { type: String, enum: ["prepaid", "postpaid", "mixed", null], default: null },
    monthKey: { type: String, default: null, match: /^\d{4}-\d{2}$/ },
    trader: { type: String, default: "", trim: true, maxlength: 160 },
    kind: {
      type: String,
      enum: ["dispense", "payment"],
      default: "dispense",
      index: true,
    },
    amount: { type: Number, required: true, min: 1, max: 1000000 },
    alreadyDispensedToday: { type: Boolean, default: false },
    isAdvance: { type: Boolean, default: false },
    dateTime: { type: Date, required: true, default: Date.now, index: true },
  },
  { timestamps: true, versionKey: false }
);

disbursementSchema.index({ dateTime: -1, cardId: 1 });

const Disbursement = mongoose.model("Disbursement", disbursementSchema);

export default Disbursement;
