import mongoose from "mongoose";

const cardSchema = new mongoose.Schema(
  {
    id: { type: Number, required: true, unique: true, min: 1, index: true },
    name: { type: String, required: true, trim: true, maxlength: 160 },
    group: { type: String, default: "", trim: true, maxlength: 160 },
    station: { type: String, default: "", trim: true, maxlength: 120 },
    loafCount: { type: Number, required: true, min: 1, max: 500 },
    trader: { type: String, required: true, trim: true, maxlength: 120 },
    isPrepaid: { type: Boolean, default: false },
    notes: { type: String, default: "", trim: true, maxlength: 1000 },
    isArchived: { type: Boolean, default: false, index: true },
    archivedAt: { type: Date, default: null },
    missingSince: { type: Date, default: null },
  },
  { timestamps: true, versionKey: false }
);

const Card = mongoose.model("Card", cardSchema);

export default Card;
