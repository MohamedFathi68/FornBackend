import * as cardService from "./card.service.js";
import AppError from "../../utils/app-error.js";

function parseCardId(value) {
  const id = Number(value);
  if (!Number.isSafeInteger(id) || id < 1) {
    throw new AppError(400, "رقم البطاقة غير صالح.");
  }
  return id;
}

export async function getCards(_req, res) {
  return res.json(
    await cardService.listCards({
      includeArchived: _req.query.includeArchived === "true",
    })
  );
}

export async function postCard(req, res) {
  return res.status(201).json(await cardService.createCard(req.body));
}

export async function putCard(req, res) {
  const card = await cardService.updateCard(
    parseCardId(req.params.id),
    req.body
  );
  return res.json(card);
}

export async function removeCard(req, res) {
  return res.json(await cardService.deleteCard(parseCardId(req.params.id)));
}

export async function restoreCard(req, res) {
  return res.json(await cardService.restoreCard(parseCardId(req.params.id)));
}

export async function reconcileCards(req, res) {
  return res.json(await cardService.reconcileCards(req.body));
}
