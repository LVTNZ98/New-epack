const path = require('node:path');
const fs = require('node:fs');
const Database = require('better-sqlite3');

const BACKEND_ROOT = path.resolve(__dirname, '..');

function resolveDatabasePath(databasePath = process.env.DB_PATH) {
  const configuredPath = databasePath || '../Database/epack.db';
  return path.isAbsolute(configuredPath)
    ? configuredPath
    : path.resolve(BACKEND_ROOT, configuredPath);
}

function createDatabase(databasePath = resolveDatabasePath()) {
  if (databasePath !== ':memory:' && !fs.existsSync(databasePath)) {
    throw new Error(`SQLite database file not found: ${databasePath}`);
  }
  const database = new Database(databasePath);
  database.pragma('foreign_keys = ON');
  return database;
}

module.exports = { createDatabase, resolveDatabasePath };
