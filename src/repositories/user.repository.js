// REPOSITORIO de usuarios · PostgreSQL con Prisma
// Único punto de acceso a la tabla users para copiar datos verificados hacia MongoDB
const prisma = require("../db/prisma");

const PUBLIC_USER_SELECT = {
  id: true,
  name: true,
  email: true,
  role: true,
};

const findById = (id) =>
  prisma.user.findUnique({
    where: { id },
    select: PUBLIC_USER_SELECT,
  });

const findByEmail = (email) =>
  prisma.user.findUnique({
    where: { email },
  });

module.exports = {
  findById,
  findByEmail,
};
