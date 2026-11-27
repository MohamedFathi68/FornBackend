import "dotenv/config";
import { connectDatabase, disconnectDatabase } from "./config/database.js";
import Counter from "./database/models/counter.model.js";
import Card from "./modules/cards/card.model.js";
import Disbursement from "./modules/disbursements/disbursement.model.js";

if (!process.env.MONGODB_URI) {
  console.error(
    "MONGODB_URI is missing. Create a .env file based on .env.example."
  );
  process.exit(1);
}

const sampleCards = [
  {
    name: "عميل تجريبي 1",
    group: "عائلة النور",
    station: "السبروت",
    loafCount: 10,
    trader: "فاطمه",
    isPrepaid: false,
    notes: "بيانات اختبار - يمكن حذفها",
  },
  {
    name: "عميل تجريبي 2",
    group: "عائلة النور",
    station: "العزبه",
    loafCount: 20,
    trader: "ابراهيم النويهى",
    isPrepaid: true,
    notes: "بيانات اختبار - يمكن حذفها",
  },
  {
    name: "عميل تجريبي 3",
    group: "عائلة الورد",
    station: "",
    loafCount: 5,
    trader: "حسام شهاب",
    isPrepaid: false,
    notes: "بيانات اختبار - يمكن حذفها",
  },
];

async function nextSequence(name) {
  const counter = await Counter.findByIdAndUpdate(
    name,
    { $inc: { sequence: 1 } },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );
  return counter.sequence;
}

try {
  await connectDatabase(process.env.MONGODB_URI);

  const maxCard = await Card.findOne()
    .sort({ id: -1 })
    .select({ id: 1 })
    .lean();
  await Counter.updateOne(
    { _id: "cards" },
    { $max: { sequence: maxCard?.id ?? 0 } },
    { upsert: true }
  );

  const seededCards = [];
  for (const sample of sampleCards) {
    let card = await Card.findOne({ name: sample.name, notes: sample.notes });
    if (!card) {
      card = await Card.create({ ...sample, id: await nextSequence("cards") });
    }
    seededCards.push(card);
  }

  const maxReceipt = await Disbursement.findOne()
    .sort({ receiptId: -1 })
    .select({ receiptId: 1 })
    .lean();
  await Counter.updateOne(
    { _id: "receipts" },
    { $max: { sequence: maxReceipt?.receiptId ?? 0 } },
    { upsert: true }
  );

  const sampleReceipts = [
    { card: seededCards[0], amount: 10 },
    { card: seededCards[1], amount: 20 },
  ];
  let addedReceipts = 0;
  for (const { card, amount } of sampleReceipts) {
    const trader = `${card.trader} [بيانات اختبار]`;
    const exists = await Disbursement.exists({ cardId: card.id, trader });
    if (!exists) {
      await Disbursement.create({
        receiptId: await nextSequence("receipts"),
        cardId: card.id,
        cardName: card.name,
        trader,
        amount,
        dateTime: new Date(),
      });
      addedReceipts += 1;
    }
  }

  console.log(
    `Sample data is ready: ${seededCards.length} cards; ${addedReceipts} new receipts. Re-running this command will not duplicate them.`
  );
} catch (error) {
  console.error("Could not seed MongoDB:", error.message);
  process.exitCode = 1;
} finally {
  await disconnectDatabase();
}
