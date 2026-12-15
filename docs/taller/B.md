# Taller U2 · Tarjeta B · Estadísticas con Pipeline de Agregación e Índices

**Grupo:** G03 · **Integrante:** Yostin Sisalema · **Emprendimiento:** Librería Sapientia Logos · **Colección MongoDB:** `libreria.reviews`

## 1. Diseño del pipeline de agregación

Toda la agregación se ejecuta dentro de MongoDB desde `src/repositories/stats.repository.js` (sin traer los documentos a JavaScript para contarlos):

### Resumen por libro (`GET /api/books/:id/book-reviews/summary?from&to`)

- **Un solo viaje a MongoDB** mediante `$match` + `$facet`:
  - `general`: `$group` con `total` (`$sum: 1`), `average` (`$avg: "$rating"`) y `lastReviewAt` (`$max: "$createdAt"`).
  - `distribution`: `$group` por `"$rating"` (el servicio completa las 5 estrellas `1..5` con `0` cuando faltan).
  - `byReadingFormat`: `$group` por `"$readingFormat"` (equivalente a `byChannel` del enunciado: `FISICO`, `DIGITAL`, `AUDIOLIBRO`).
  - `topTags`: `$unwind: "$tags"` → `$group` por etiqueta → `$sort: { count: -1, _id: 1 }` → `$limit: 3`.
- **Validación en PostgreSQL:** `src/services/stats.service.js` consulta `bookRepository.findById(bookId)` antes de agregar; si el libro no existe responde `404`.
- **Tipado estricto en `$match`:** como `aggregate()` no realiza *casting* automático de tipos de esquema, `stats.service.js` convierte `bookId` a `Number` entero y `from`/`to` a instancias `Date` UTC (cuando `to` llega como `YYYY-MM-DD`, incluye hasta `23:59:59.999Z`).

### Evolución por mes o semana ISO (`GET /api/book-reviews/stats/monthly?year&bookId&groupBy`)

- Filtra por rango anual exacto `createdAt: { $gte: 01-ene-year, $lt: 01-ene-(year+1) }` y opcionalmente `bookId` (`Number`).
- Por defecto agrupa con `{ $month: "$createdAt" }` y devuelve `{ year, months: [{ month, total, average }] }`.
- **Reto opcional (`?groupBy=week`):** agrupa con `{ $isoWeek: "$createdAt" }` y devuelve `{ year, groupBy: "week", weeks: [{ week, total, average }] }`.
- En `src/routes/bookReview.routes.js`, `/stats/monthly` está declarada **antes** de `/:id` para evitar que Express interprete `"stats"` como un identificador de reseña.

## 2. Índice utilizado y verificación con `explain("executionStats")`

La colección `reviews` ya cuenta con el índice compuesto definido en `src/models/bookReview.js`:

```js
bookReviewSchema.index({ bookId: 1, createdAt: -1, _id: -1 });
```

Este índice sigue la regla **ESR (Equality → Range)**:
1. `bookId` entra por **igualdad** (`bookId: 3`).
2. `createdAt` entra por **rango** (`$gte: ISODate(...), $lte: ISODate(...)`).

Por esa razón, tanto el `$match` de `GET /api/books/:id/book-reviews/summary?from&to` como el `$match` de `GET /api/book-reviews/stats/monthly?year=2026&bookId=3` se resuelven con **`IXSCAN`** sobre el índice `bookId_1_createdAt_-1__id_-1` sin hacer `COLLSCAN`.

### Comando de comprobación en `mongosh` o MongoDB Playground

```js
use("libreria");

db.reviews.explain("executionStats").aggregate([
  {
    $match: {
      bookId: 3,
      createdAt: {
        $gte: ISODate("2026-01-01T00:00:00.000Z"),
        $lte: ISODate("2026-12-31T23:59:59.999Z")
      }
    }
  },
  {
    $facet: {
      general: [
        {
          $group: {
            _id: null,
            total: { $sum: 1 },
            average: { $avg: "$rating" },
            lastReviewAt: { $max: "$createdAt" }
          }
        }
      ],
      distribution: [{ $group: { _id: "$rating", count: { $sum: 1 } } }],
      byReadingFormat: [{ $group: { _id: "$readingFormat", count: { $sum: 1 } } }],
      topTags: [
        { $unwind: "$tags" },
        { $group: { _id: "$tags", count: { $sum: 1 } } },
        { $sort: { count: -1, _id: 1 } },
        { $limit: 3 }
      ]
    }
  }
]);
```

### Qué verificar en `stages[0].$cursor.queryPlanner.winningPlan`

- `inputStage.stage`: `"IXSCAN"` (usa índice, no `"COLLSCAN"`).
- `inputStage.indexName`: `"bookId_1_createdAt_-1__id_-1"`.
- `inputStage.indexBounds.bookId`: `["[3, 3]"]`.
- `inputStage.indexBounds.createdAt`: acotado al rango `[to, from]` del `$match`.
- En `executionStats`: `totalDocsExamined` coincide con los documentos del libro dentro del rango, sin escanear reseñas de otros libros.

## 3. Evidencia real de `explain("executionStats")` en MongoDB Compass

Ejecución sobre la colección `reviews` filtrando por `bookId: 6` y rango de fechas `createdAt`:

- **Plan ganador:** `IXSCAN` → `FETCH` (sin ordenamiento en memoria: `Is not sorted in memory`).
- **Índice utilizado:** `bookId_1_createdAt_-1__id_-1` (`bookId ↑`, `createdAt ↓`, `_id ↓`).
- **Métricas observadas:** `3 documents returned`, `3 documents examined`, `3 index keys examined`, `0 ms execution time`.

![Explain Plan en MongoDB Compass mostrando IXSCAN sobre bookId_1_createdAt_-1__id_-1](evidencia-explain-b.png)
