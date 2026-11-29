const postgres = require('postgres');

let client;

module.exports = function getDatabase() {
  if (client) return client;

  const connectionString = process.env.SUPABASE_DB_URL || process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error('Defina SUPABASE_DB_URL ou DATABASE_URL com a connection string do PostgreSQL.');
  }

  client = postgres(connectionString, {
    ssl: process.env.DATABASE_SSL === 'disable' ? false : { rejectUnauthorized: false },
    prepare: false,
    max: 1,
    connect_timeout: 10,
    idle_timeout: 20,
  });
  return client;
};
