import { Router } from "express";
import {
  getCards,
  postCard,
  putCard,
  removeCard as deleteCard,
  restoreCard,
  reconcileCards,
  topUpCard,
  manageCardWallet,
  dispenseCard,
  getCardMonthlyLedger,
  getCardDisbursementHistory,
} from "./card.controller.js";

const router = Router();

router.route("/").get(getCards).post(postCard);
router.post("/reconcile", reconcileCards);
router.post("/:id/wallet/topup", topUpCard);
router.post("/:id/wallet/top-up", topUpCard);
router.patch("/:id/wallet", manageCardWallet);
router.post("/:id/dispense", dispenseCard);
router.get("/:id/ledger", getCardMonthlyLedger);
router.get("/:id/dispense-history", getCardDisbursementHistory);
router.post("/:id/restore", restoreCard);
router.route("/:id").put(putCard).delete(deleteCard);

export default router;
