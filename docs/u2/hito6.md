# Hito 6 · API con PostgreSQL y MongoDB juntos
**Grupo:** G03

## 1. Qué va a cada base
| Dato | Base | Por qué |
|---|---|---|
| Libros, usuarios, pedidos, categorías | PostgreSQL | Relacionales: FK, transacciones de stock, integridad |
| Reseñas (bookReviews) con etiquetas y respuestas | MongoDB | Documentos anidados y consultas por filtro/orden/paginación |

Referencia entre bases: el documento de MongoDB guarda `bookId` (id de PostgreSQL). El usuario sale de `req.user.id`.

## 2. Endpoints que usan las dos bases
| Endpoint | Lee de PostgreSQL | Lee/escribe en MongoDB | Consultas en total (con 50 documentos) |
|---|---|---|---|
| `POST /api/book-reviews` | ¿existe el libro? (404) y nombre del usuario | crea | 3 (2 + 1 insert) |
| `GET /api/books/:id/book-reviews` | el libro | `aggregate` + lista + count | 4 (1 + 3) |
| `GET /api/book-reviews` | libros con `in` | lista + count | 3 (1 IN + 2) |

## 3. Borrado entre bases
Al borrar un `libro` de PostgreSQL, sus reseñas de MongoDB: se borran después (y si hay pedidos/reseñas FK, 409).

Orden de las operaciones:
1. `prisma.book.deleteMany` (si la FK lo impide → 409; si no existe → 404).
2. `BookReview.deleteMany({ bookId })` en MongoDB.

## 4. Sin transacción
Si el paso 2 falla, el libro ya no existe y sus reseñas quedan huérfanas. Se detecta comparando los `bookId` distintos de MongoDB con `prisma.book.findMany({ where: { id: { in } } })`. Se corrige reintentando `deleteManyByBookId`, que es idempotente. El error queda en el log con el id del libro. En el POST no hay estado parcial: todo se lee y valida antes y la única escritura va al final.