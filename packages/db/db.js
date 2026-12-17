"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.prisma = void 0;
const client_1 = require("./generated/client/client");
const adapter_pg_1 = require("@prisma/adapter-pg");
const globalForPrisma = global;
let prisma;
if (!globalForPrisma.prisma) {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) {
        throw new Error('DATABASE_URL environment variable is not set');
    }
    // Keep connections open: opening one costs several round trips (TLS),
    // which hurts when the database is far away. pg's default closes idle
    // connections after 10 s, so quiet periods paid that cost again.
    const adapter = new adapter_pg_1.PrismaPg({
        connectionString,
        max: Number(process.env.DATABASE_POOL_MAX) || 10,
        idleTimeoutMillis: 5 * 60_000,
        keepAlive: true,
    });
    exports.prisma = prisma = new client_1.PrismaClient({ adapter });
}
else {
    exports.prisma = prisma = globalForPrisma.prisma;
}
if (process.env.NODE_ENV !== 'production') {
    globalForPrisma.prisma = prisma;
}
