export function notFoundHandler(_req, res) {
  return res.status(404).json({ error: "المسار المطلوب غير موجود." });
}

export function errorHandler(error, _req, res, _next) {
  if (error?.statusCode) {
    return res.status(error.statusCode).json({ error: error.message });
  }
  if (
    error?.name === "ValidationError" ||
    error?.name === "CastError" ||
    error?.type === "entity.parse.failed"
  ) {
    return res.status(400).json({
      error: "البيانات المرسلة غير صالحة.",
      details: error.message,
    });
  }
  if (error?.code === 11000) {
    return res
      .status(409)
      .json({ error: "رقم البطاقة أو الإيصال مستخدم بالفعل." });
  }

  console.error(error);
  return res.status(500).json({ error: "حدث خطأ داخلي في الخادم." });
}
