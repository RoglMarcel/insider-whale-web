// Congressional trades on both schemas the desktop app meets: a fresh database
// (no committee column) and a 1.7.4 database (committee column, no source).
// The committee factor was removed, so no code reads or writes that column.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const Database = require('better-sqlite3');
const api = require('../../tmp/experiment-db-test.cjs');

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'politician-trades-'));
const today = new Date().toISOString().slice(0, 10);
const trade = (over = {}) => ({
  politician: 'Jane Member', chamber: 'House', party: '', ticker: 'test', transactionType: 'buy',
  amountMidpoint: 32_500, tradeDate: today, disclosureDate: today, daysToDisclose: 3,
  scrapedAt: `${today}T12:00:00.000Z`, source: 'house', ...over,
});
const columns = (db) => db.prepare('PRAGMA table_info(politician_trades)').all().map((c) => c.name);

// Upsert, read back, and re-upsert: the row carries no committee and does not duplicate.
function roundTrip(db) {
  assert.equal(api.upsertPoliticianTrades([trade()]), 1);
  const [row] = api.getPoliticianTradesForTicker('TEST');
  assert.equal(row.ticker, 'TEST');
  assert.equal(row.source, 'house');
  assert.equal('committee' in row, false);
  assert.equal(api.upsertPoliticianTrades([trade({ amountMidpoint: 75_000 })]), 0);
  assert.equal(db.prepare('SELECT COUNT(*) n FROM politician_trades').get().n, 1);
  assert.equal(api.getPoliticianTradesForTicker('TEST')[0].amountMidpoint, 75_000);
}

try {
  const fresh = api.initDatabase(path.join(root, 'fresh.db'));
  assert.equal(columns(fresh).includes('committee'), false);
  assert.equal(columns(fresh).includes('source'), true);
  roundTrip(fresh);
  api.closeDatabase();

  // 1.7.4 table exactly as it was created, holding a Capitol Trades row with a Thomas code.
  const legacyFile = path.join(root, 'legacy.db');
  const legacy = new Database(legacyFile);
  legacy.exec(`
    CREATE TABLE politician_trades (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      politician TEXT NOT NULL,
      chamber TEXT CHECK(chamber IN ('House','Senate')) NOT NULL,
      party TEXT,
      committee TEXT,
      ticker TEXT NOT NULL,
      transaction_type TEXT CHECK(transaction_type IN ('buy','sell')) NOT NULL,
      amount_midpoint REAL NOT NULL,
      trade_date TEXT NOT NULL,
      disclosure_date TEXT NOT NULL,
      days_to_disclose INTEGER NOT NULL,
      scraped_at TEXT NOT NULL,
      UNIQUE(politician, ticker, trade_date, transaction_type)
    );
    CREATE INDEX idx_politician_trades_ticker ON politician_trades(ticker, trade_date);
  `);
  legacy.prepare(`INSERT INTO politician_trades
    (politician, chamber, party, committee, ticker, transaction_type, amount_midpoint, trade_date, disclosure_date, days_to_disclose, scraped_at)
    VALUES ('Peter Sessions', 'House', 'Republican', 'hsba', 'TEST', 'buy', 8000, ?, ?, 1, ?)`).run(today, today, `${today}T00:00:00.000Z`);
  legacy.close();

  const migrated = api.initDatabase(legacyFile);
  assert.equal(columns(migrated).includes('committee'), true); // left in place, unwritten
  assert.equal(columns(migrated).includes('source'), true);
  assert.equal(migrated.prepare('SELECT COUNT(*) n FROM politician_trades').get().n, 0); // Capitol Trades row removed
  roundTrip(migrated);
  assert.equal(migrated.prepare('SELECT committee FROM politician_trades').get().committee, null);
  assert.equal(migrated.pragma('integrity_check', { simple: true }), 'ok');
  api.closeDatabase();
  console.log('[politician-trades] fresh and 1.7.4 databases: OK');
} finally {
  api.closeDatabase();
  fs.rmSync(root, { recursive: true, force: true });
}
