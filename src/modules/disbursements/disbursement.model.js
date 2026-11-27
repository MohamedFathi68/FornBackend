import mongoose from "mongoose";

const disbursementSchema = new mongoose.Schema(
  {
    receiptId: { type: Number, required: true, unique: true, index: true },
    cardId: { type: Number, required: true, index: true },
    cardName: { type: String, required: true, trim: true, maxlength: 160 },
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
