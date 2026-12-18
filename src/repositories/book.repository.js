// REPOSITORIO de libros · PostgreSQL con Prisma
// Único punto de acceso a la tabla libros para servicios que unen PostgreSQL y MongoDB
const prisma = require("../db/prisma");

const PUBLIC_BOOK_SELECT = {
  id: true,
  title: true,
  author: true,
  price: true,
  available: true,
};

const findById = (id) =>
  prisma.book.findUnique({
    where: { id },
    select: PUBLIC_BOOK_SELECT,
  });

// category (opcional) filtra por nombre a través de la relación N:M
const findManyByIds = (ids, category) =>
  ids.length
    ? prisma.book.findMany({
        where: {
          id: { in: ids },
          ...(category && { categories: { some: { name: { equals: category, mode: "insensitive" } } } }),
        },
        select: PUBLIC_BOOK_SELECT,
      })
    : [];

module.exports = {
  findById,
  findManyByIds,
};
