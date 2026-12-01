import "dotenv/config";
import { connectDatabase, disconnectDatabase } from "../src/config/database.js";
import Card from "../src/modules/cards/card.model.js";
import Disbursement from "../src/modules/disbursements/disbursement.model.js";

if (!process.env.MONGODB_URI) {
  console.error("MONGODB_URI is missing.");
  process.exit(1);
}

try {
  await connectDatabase(process.env.MONGODB_URI);
  const result = await Card.updateMany(
    {},
    [
      {
        $set: {
          nationalId: { $ifNull: ["$nationalId", null] },
          smartCardNumber: { $ifNull: ["$smartCardNumber", null] },
          pinCode: { $ifNull: ["$pinCode", null] },
          membersCount: { $ifNull: ["$membersCount", 1] },
          isPrepaid: { $ifNull: ["$isPrepaid", false] },
          prepaidBalance: { $ifNull: ["$prepaidBalance", 0] },
          prepaidTransactions: { $ifNull: ["$prepaidTransactions", []] },
          monthlyLedgers: { $ifNull: ["$monthlyLedgers", []] },
        },
      },
    ]
  );

  console.log(
    `Migration complete. Matched ${result.matchedCount} card(s); modified ${result.modifiedCount}.`
  );

  const cards = await Card.find({}).lean();
  for (const card of cards) {
    const records = await Disbursement.find({
      cardId: card.id,
      kind: { $ne: "payment" },
    }).lean();
    if (!records.length) continue;

    const existingLedgers = new Map(
      (card.monthlyLedgers || []).map((ledger) => [ledger.month, ledger])
    );
    for (const record of records) {
      if (String(record.trader || "").includes("[سداد مالي]")) continue;
      const date = new Date(record.dateTime);
      if (Number.isNaN(date.getTime())) continue;
      const month = `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
      const day = date.getUTCDate();
      let ledger = existingLedgers.get(month);
      if (!ledger) {
        const daysInMonth = new Date(
          Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)
        ).getUTCDate();
        ledger = { month, daysInMonth, days: [] };
        existingLedgers.set(month, ledger);
      }
      let dayEntry = ledger.days.find((entry) => entry.day === day);
      if (!dayEntry) {
        dayEntry = {
          day,
          dailyQuota: (card.membersCount || 1) * 5,
          withdrawnLoaves: 0,
          remainingDailyBalance: (card.membersCount || 1) * 5,
          dispensedCount: 0,
          transactionsCount: 0,
          walletAmountDeducted: 0,
        };
        ledger.days.push(dayEntry);
      }
      const quantity = record.dispensedLoaves || record.amount || 0;
      dayEntry.withdrawnLoaves += quantity;
      dayEntry.remainingDailyBalance =
        dayEntry.dailyQuota - dayEntry.withdrawnLoaves;
      dayEntry.dispensedCount += 1;
      dayEntry.transactionsCount += 1;
    }

    const monthlyLedgers = [...existingLedgers.values()].map((ledger) => {
      const membersCount = card.membersCount || 1;
      ledger.monthlyQuota = membersCount * 5 * ledger.daysInMonth;
      ledger.days = Array.from({ length: ledger.daysInMonth }, (_, index) => {
        const day = index + 1;
        const existing = ledger.days.find((entry) => entry.day === day);
        return existing || {
          day,
          dailyQuota: membersCount * 5,
          withdrawnLoaves: 0,
          remainingDailyBalance: membersCount * 5,
          dispensedCount: 0,
          transactionsCount: 0,
          walletAmountDeducted: 0,
        };
      });
      ledger.totalWithdrawnMonth = ledger.days.reduce(
        (sum, entry) => sum + entry.withdrawnLoaves,
        0
      );
      ledger.remainingMonthlyQuota =
        ledger.monthlyQuota - ledger.totalWithdrawnMonth;
      ledger.earnedPoints = ledger.remainingMonthlyQuota;
      return ledger;
    });
    await Card.updateOne({ _id: card._id }, { $set: { monthlyLedgers } });
  }
} catch (error) {
  console.error(`Migration failed: ${error.message}`);
  process.exitCode = 1;
} finally {
  await disconnectDatabase();
}
