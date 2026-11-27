import { Router } from "express";
import {
  getDisbursements,
  postDisbursement,
  postDisbursementBatch,
  removeDisbursement,
} from "./disbursement.controller.js";

const router = Router();

router.get("/", getDisbursements);
router.post("/", postDisbursement);
router.post("/batch", postDisbursementBatch);
router.delete("/:receiptId", removeDisbursement);

export default router;
