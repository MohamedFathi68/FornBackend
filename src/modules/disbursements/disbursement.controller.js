import * as disbursementService from "./disbursement.service.js";
import AppError from "../../utils/app-error.js";

function parseReceiptId(value) {
  const receiptId = Number(value);
  if (!Number.isSafeInteger(receiptId) || receiptId < 1) {
    throw new AppError(400, "رقم الإيصال غير صالح.");
  }
  return receiptId;
}

export async function getDisbursements(_req, res) {
  return res.json(await disbursementService.listDisbursements());
}

export async function postDisbursement(req, res) {
  const created = await disbursementService.createDisbursements(req.body);
  return res.status(201).json(created);
}

export async function postDisbursementBatch(req, res) {
  const created = await disbursementService.createDisbursements(req.body, true);
  return res.status(201).json(created);
}

export async function removeDisbursement(req, res) {
  return res.json(
    await disbursementService.deleteDisbursement(
      parseReceiptId(req.params.receiptId)
    )
  );
}
