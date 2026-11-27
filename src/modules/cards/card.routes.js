import { Router } from "express";
import {
  getCards,
  postCard,
  putCard,
  removeCard as deleteCard,
  restoreCard,
  reconcileCards,
} from "./card.controller.js";

const router = Router();

router.route("/").get(getCards).post(postCard);
router.post("/reconcile", reconcileCards);
router.post("/:id/restore", restoreCard);
router.route("/:id").put(putCard).delete(deleteCard);

export default router;
