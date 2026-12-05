# Hito 4 · CRUD, filtros, orden, paginación e índices

**Grupo:** G03 · **Emprendimiento:** Librería Sapientia Logos · **Colección MongoDB:** `reviews`

## 1. Endpoints

| Verbo | Ruta | Autenticación | Respuestas |
|---|---|---|---|
| GET | `/api/book-reviews` | Pública | `200` listado, `400` parámetros inválidos |
| GET | `/api/book-reviews/:id` | Pública | `200` reseña, `400` id inválido, `404` reseña inexistente |
| POST | `/api/book-reviews` | Pública | `201` reseña creada con `stars`, `400` error por campo |
| PATCH | `/api/book-reviews/:id` | Pública | `200` reseña actualizada, `400` id o datos inválidos, `404` reseña inexistente |
| DELETE | `/api/book-reviews/:id` | Pública | `204` eliminación, `400` id inválido, `404` reseña inexistente |

`PATCH` admite `rating`, `readingFormat`, `title`, `comment` y `tags`. El servicio
carga el documento con `findById()`, comprueba la lista blanca y llama a
`save()` para ejecutar las validaciones y normalizar las etiquetas. Ante un
cuerpo vacío o un campo fuera de la lista, responde `400`.

## 2. Parámetros del listado

| Parámetro | Ejemplo | Comportamiento |
|---|---|---|
| `bookId` | `?bookId=3` | Igualdad `{ bookId: 3 }`. Acepta un entero positivo. |
| `minRating`, `maxRating` | `?minRating=3&maxRating=5` | Rango inclusivo `{ rating: { $gte: 3, $lte: 5 } }`. Cada extremo es opcional y admite enteros del 1 al 5. Un rango invertido devuelve `400`. |
| `sort` | `?sort=-createdAt` | Campos permitidos `createdAt`, `rating` y `helpfulVotes`. El prefijo `-` indica descendente. Por defecto, usa `-createdAt`. El desempate por `_id` sigue la misma dirección. |
| `page`, `limit` | `?page=2&limit=10` | Enteros positivos, con valores por defecto de 1 y 10. `limit` admite hasta 50. Se aplica `skip((page - 1) * limit).limit(limit)`. Los valores inválidos devuelven `400`. |

El listado responde `{ data, total, page, limit, pages }`. El conteo `total`
aplica los mismos filtros que la consulta y `pages` se calcula con
`Math.ceil(total / limit)`.

## 3. Índice compuesto

El [workload del hito 2](hito2.md#1-workload) estima unas 1 500 lecturas por
hora pico para ver las reseñas de un libro. La consulta filtra por `bookId`
y ordena de la más reciente a la más antigua. El índice usa la igualdad
como primer campo, seguida por la fecha y el desempate de la paginación.

```js
bookReviewSchema.index({ bookId: 1, createdAt: -1, _id: -1 });
```

## 4. Plan de ejecución

Consulta equivalente a `GET /api/book-reviews?bookId=3&sort=-createdAt&page=1&limit=10`.
La ejecución usó una base temporal con 160 reseñas de prueba, de las cuales
12 eran del libro 3.

```js
db.reviews.find({ bookId: 3 })
  .sort({ createdAt: -1, _id: -1 })
  .skip(0)
  .limit(10)
  .explain("executionStats");
```

Salida de MongoDB con el plan ganador y los contadores de ejecución.

```json
{
  "winningPlan": {
    "isCached": false,
    "stage": "LIMIT",
    "limitAmount": 10,
    "inputStage": {
      "stage": "FETCH",
      "nss": "libreria_hito4_da4d58049a52.reviews",
      "inputStage": {
        "stage": "IXSCAN",
        "nss": "libreria_hito4_da4d58049a52.reviews",
        "keyPattern": {
          "bookId": 1,
          "createdAt": -1,
          "_id": -1
        },
        "indexName": "bookId_1_createdAt_-1__id_-1",
        "isMultiKey": false,
        "multiKeyPaths": {
          "bookId": [],
          "createdAt": [],
          "_id": []
        },
        "isUnique": false,
        "isSparse": false,
        "isPartial": false,
        "indexVersion": 2,
        "direction": "forward",
        "indexBounds": {
          "bookId": ["[3, 3]"],
          "createdAt": ["[MaxKey, MinKey]"],
          "_id": ["[MaxKey, MinKey]"]
        }
      }
    }
  },
  "nReturned": 10,
  "totalKeysExamined": 10,
  "totalDocsExamined": 10
}
```

MongoDB eligió `IXSCAN` sin `hint()`. El índice resolvió el orden y el plan
examinó 10 claves y 10 documentos para devolver la primera página de 10 reseñas.

## 5. Verificación con Postman

La [colección del hito 4](../../postman/G03_LabU2_Hito4.postman_collection.json)
crea sus reseñas de prueba, comprueba el CRUD, los filtros, la paginación y
las respuestas de error, y elimina los documentos que creó.

```powershell
postman collection run postman/G03_LabU2_Hito4.postman_collection.json --no-report-events
```

| Ejecución | Peticiones | Aserciones aprobadas | Fallos |
|---|---:|---:|---:|
| Primera | 25 | 46 de 46 | 0 |
| Segunda | 25 | 46 de 46 | 0 |

La colección del hito 3 también pasó sus 16 aserciones en la misma API. El
cierre de este hito se identifica con la etiqueta `u2-hito-4`.
