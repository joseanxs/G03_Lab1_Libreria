# Hito 5 · Capas con repositorio

**Grupo:** G03 · **Emprendimiento:** Librería Sapientia Logos · **Recurso:** `book-reviews` (colección MongoDB `reviews`)

## 1. Capas de su recurso

| Capa (2.3.1) | Archivo | Qué hace | Qué NO hace |
|---|---|---|---|
| Presentación | `src/routes/bookReview.routes.js` + `src/controllers/bookReview.controller.js` | Define los endpoints REST (`/api/book-reviews` y `/api/book-reviews/:id`), lee `req.query`, `req.params`, `req.body` y `req.user`, delega al servicio, envía la respuesta HTTP (`200`, `201`, `204`) y pasa errores a `next(err)` (traducidos en `src/middlewares/errorHandler.js`). | No importa Mongoose ni Prisma, no valida reglas de negocio, no arma filtros ni accede a la base de datos. |
| Negocio | `src/services/bookReview.service.js` | Concentra las reglas del recurso: lista blanca al crear (`CAMPOS_PERMITIDOS`) y al editar (`CAMPOS_EDITABLES`), campos de orden permitidos (`CAMPOS_ORDENABLES`), límites de paginación (`LIMITE_MAXIMO = 50`), validación de rangos (`minRating <= maxRating`), formato de `id`, verificación de autoría/rol (`403` en `update` y `remove` comparando `review.user.userId` con `actor.id` o `ADMIN`) y lanzamiento de `HttpError` (`400`, `403`, `404`). | No importa el modelo `BookReview`, no llama métodos de Mongoose (`find`, `create`, `save`, `countDocuments`) ni manipula `req`/`res`. |
| Persistencia | `src/repositories/bookReview.repository.js` | Encapsula todo el acceso a datos de la colección `reviews`: ejecuta las consultas, conteos, creación, actualización y borrado contra el modelo de Mongoose. | No valida parámetros HTTP, no aplica reglas de negocio (como listas blancas o límites de paginación) ni decide códigos de estado HTTP. |
| Datos | `src/models/bookReview.js` + MongoDB | Define el esquema documental (`bookReviewSchema` y subdocumento `replySchema`), validaciones de integridad de documento, índice compuesto `{ bookId: 1, createdAt: -1, _id: -1 }`, virtual `stars` y hook `pre("validate")` para normalizar `tags`, y persiste en MongoDB. | No conoce rutas, controladores, servicios ni flujos HTTP de la aplicación. |

## 2. Funciones del repositorio

Archivo: `src/repositories/bookReview.repository.js` (único archivo que importa `../models/bookReview`).

| Función | Llamada a Mongoose | La usa el servicio en… |
|---|---|---|
| `create(data)` | `BookReview.create(data)` | `bookReviewService.create(body)` al insertar una nueva reseña tras filtrar `CAMPOS_PERMITIDOS`. |
| `findPage({ filter, sort, skip, limit })` | `BookReview.find(filter).sort(sort).skip(skip).limit(limit)` | `bookReviewService.list(query)` dentro de `Promise.all` para obtener la página solicitada. |
| `count(filter)` | `BookReview.countDocuments(filter)` | `bookReviewService.list(query)` dentro de `Promise.all` con el mismo filtro para calcular `total` y `pages`. |
| `findById(id)` | `BookReview.findById(id)` | `bookReviewService.getById(id)`, `update(id, body, actor)` y `remove(id, actor)` para verificar existencia (`404`) y autoría (`403`) antes de devolver, modificar o borrar. |
| `save(review, changes)` | `review.set(changes)` y `review.save()` | `bookReviewService.update(id, body, actor)` después de comprobar permisos y la lista blanca `CAMPOS_EDITABLES`, asegurando que corran validaciones y el hook `pre("validate")`. |
| `deleteById(id)` | `BookReview.findByIdAndDelete(id)` | `bookReviewService.remove(id, actor)` tras validar existencia (`404`) y permisos (`403`) para eliminar el documento. |

## 3. Una ventaja de las capas (2.3.2), con su código

### Mantenimiento: cambiar la colección `reviews` a otra base de datos

Si en el futuro decidiéramos migrar las reseñas enriquecidas de **MongoDB** hacia otra base de datos (por ejemplo, una tabla con columnas `JSONB` en **PostgreSQL** mediante Prisma, u otro motor documental), el impacto queda aislado en la capa de persistencia y datos:

- **Archivos que SÍ cambian:**
  1. `src/repositories/bookReview.repository.js`: se reemplazan las llamadas a Mongoose (`BookReview.find`, `countDocuments`, `create`, `findById`, `save`, `findByIdAndDelete`) por las consultas del nuevo motor, manteniendo exactamente las mismas 6 funciones y firmas (`create`, `findPage`, `count`, `findById`, `save`, `deleteById`).
  2. `src/models/bookReview.js`: se sustituye por el esquema/definición del nuevo motor (y se agrega su traductor de errores correspondiente en `src/middlewares/errorHandler.js` si aplica).
- **Archivos que NO cambian:**
  1. `src/routes/bookReview.routes.js`: las rutas `/api/book-reviews` y `/api/book-reviews/:id` siguen intactas.
  2. `src/controllers/bookReview.controller.js`: al trabajar exclusivamente con HTTP (`req`, `res`, `next`), no depende del motor ni del ODM.
  3. `src/services/bookReview.service.js`: todas las reglas de negocio (`buildQuery`, `CAMPOS_PERMITIDOS`, `CAMPOS_EDITABLES`, `CAMPOS_ORDENABLES`, `LIMITE_MAXIMO`, validaciones de rango, control de autoría/rol y `HttpError` `400`/`403`/`404`) siguen funcionando sin tocar una línea porque solo invocan `bookReviewRepository`.

### Verificación de desacople

- Ningún archivo dentro de `src/services/` importa `../models`:
  - `bookReview.service.js` importa únicamente `../repositories/bookReview.repository` y `../utils/httpError`.
- `src/controllers/bookReview.controller.js` ya no inspecciona `ValidationError` ni `CastError` de Mongoose: delega el formateo centralizado de errores de Mongoose a `src/middlewares/errorHandler.js` (junto a `fromPrisma`), manteniendo el controlador estrictamente en la capa de presentación HTTP y pasando `req.user` al servicio.
- Las rutas `PATCH` y `DELETE` usan `optionalAuthenticateToken` en `src/routes/bookReview.routes.js`: cuando llega un JWT valida que el actor sea el autor (`review.user.userId`) o `ADMIN` (`403` en caso contrario), sin romper la colección pública del Hito 4 antes de exigir `authenticateToken` obligatorio en el Hito 6.
