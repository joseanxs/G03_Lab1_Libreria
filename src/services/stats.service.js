// SERVICIO de estadísticas (Tarjeta B) · Reglas de negocio y validación; usa solo repositorios
const bookRepository = require("../repositories/book.repository");
const statsRepository = require("../repositories/stats.repository");
const HttpError = require("../utils/httpError");

const ANIO_MIN = 2000;
const ANIO_MAX = 2100;
const FORMATOS = ["FISICO", "DIGITAL", "AUDIOLIBRO"];
const AGRUPACIONES = new Set(["month", "week"]);
const SOLO_FECHA_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const ISO_FECHA_RE = /^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:\d{2})?)?$/;

const round2 = (value) => Math.round(value * 100) / 100;

const parseEntero = (valor, campo, { min = 1, max = Number.MAX_SAFE_INTEGER } = {}) => {
  const raw = typeof valor === "number" ? String(valor) : valor;
  const numero = typeof raw === "string" && /^\d+$/.test(raw) ? Number(raw) : NaN;
  if (!Number.isSafeInteger(numero) || numero < min || numero > max) {
    const rango = max === Number.MAX_SAFE_INTEGER ? "positivo" : `entre ${min} y ${max}`;
    throw new HttpError(400, `${campo} debe ser un entero ${rango}`);
  }
  return numero;
};

const parseFecha = (valor, campo, finDeDia = false) => {
  if (typeof valor !== "string" || !ISO_FECHA_RE.test(valor.trim())) {
    throw new HttpError(400, `${campo} debe ser una fecha ISO válida (ej. 2026-01-31)`);
  }
  const limpio = valor.trim();
  const soloFecha = SOLO_FECHA_RE.exec(limpio);

  if (soloFecha) {
    const [, y, m, d] = soloFecha.map(Number);
    const fecha = finDeDia
      ? new Date(Date.UTC(y, m - 1, d, 23, 59, 59, 999))
      : new Date(Date.UTC(y, m - 1, d, 0, 0, 0, 0));
    if (
      fecha.getUTCFullYear() !== y ||
      fecha.getUTCMonth() !== m - 1 ||
      fecha.getUTCDate() !== d
    ) {
      throw new HttpError(400, `${campo} no corresponde a una fecha de calendario válida`);
    }
    return fecha;
  }

  const fecha = new Date(limpio);
  if (Number.isNaN(fecha.getTime())) {
    throw new HttpError(400, `${campo} debe ser una fecha ISO válida`);
  }
  return fecha;
};

// GET /api/books/:id/book-reviews/summary?from&to
const summaryByBook = async (rawBookId, query = {}) => {
  const bookId = parseEntero(rawBookId, "id");
  const from = query.from !== undefined ? parseFecha(query.from, "from", false) : undefined;
  const to = query.to !== undefined ? parseFecha(query.to, "to", true) : undefined;

  if (from && to && from > to) {
    throw new HttpError(400, "from debe ser menor o igual a to");
  }

  const book = await bookRepository.findById(bookId);
  if (!book) throw new HttpError(404, "Libro no encontrado");

  const facet = await statsRepository.summaryByBook({ bookId, from, to });

  const general = facet.general[0];
  const distribution = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  for (const item of facet.distribution) {
    if (Object.hasOwn(distribution, item._id)) {
      distribution[item._id] = item.count;
    }
  }

  const byReadingFormat = Object.fromEntries(FORMATOS.map((f) => [f, 0]));
  for (const item of facet.byReadingFormat) {
    byReadingFormat[item._id] = item.count;
  }

  const topTags = facet.topTags.map((item) => ({
    tag: item._id,
    count: item.count,
  }));

  return {
    book,
    total: general?.total ?? 0,
    average: general ? round2(general.average) : null,
    lastReviewAt: general?.lastReviewAt ?? null,
    distribution,
    byReadingFormat,
    topTags,
  };
};

// GET /api/book-reviews/stats/monthly?year&bookId&groupBy
const monthlyStats = async (query = {}) => {
  const year =
    query.year !== undefined
      ? parseEntero(query.year, "year", { min: ANIO_MIN, max: ANIO_MAX })
      : new Date().getUTCFullYear();

  const bookId =
    query.bookId !== undefined ? parseEntero(query.bookId, "bookId") : undefined;

  const groupBy = query.groupBy !== undefined ? String(query.groupBy).trim() : "month";
  if (!AGRUPACIONES.has(groupBy)) {
    throw new HttpError(400, "groupBy debe ser 'month' o 'week'");
  }

  const rows = await statsRepository.periodStats({ year, bookId, groupBy });

  if (groupBy === "week") {
    return {
      year,
      ...(bookId !== undefined ? { bookId } : {}),
      groupBy: "week",
      weeks: rows.map((r) => ({
        week: r._id,
        total: r.total,
        average: round2(r.average),
      })),
    };
  }

  return {
    year,
    ...(bookId !== undefined ? { bookId } : {}),
    months: rows.map((r) => ({
      month: r._id,
      total: r.total,
      average: round2(r.average),
    })),
  };
};

module.exports = {
  summaryByBook,
  monthlyStats,
};
