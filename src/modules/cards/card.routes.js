import { Router } from "express";
import {
  getCards,
  postCard,
  putCard,
  removeCard as deleteCard,
} from "./card.controller.js";

const router = Router();

router.route("/").get(getCards).post(postCard);
router.route("/:id").put(putCard).delete(deleteCard);

export default router;
