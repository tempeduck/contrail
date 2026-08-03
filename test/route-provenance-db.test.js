const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const Database = require('better-sqlite3');

const projectRoot = path.join(__dirname, '..');
const routesModule = path.join(projectRoot, 'src', 'db', 'routes.js');

function runFixture(dbPath, body) {
  const result = spawnSync(process.execPath, ['-e', body], {
    cwd: projectRoot,
    env: { ...process.env, ROUTES_DB_PATH: dbPath },
    encoding: 'utf8',
  });
  assert.equal(result.status, 0, result.stderr);
  return JSON.parse(result.stdout);
}

test('fresh and legacy route databases gain nullable durable provenance', t => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'radar-route-source-'));
  t.after(() => fs.rmSync(tempDir, { recursive: true, force: true }));

  const freshPath = path.join(tempDir, 'fresh.db');
  const fresh = runFixture(freshPath, `
    const Database = require('better-sqlite3');
    const routes = require(${JSON.stringify(routesModule)});
    routes.upsertCachedRoute({
      callsign: 'UAL1', origin: 'ORD', destination: 'LAX',
      airline_name: 'United', aircraft_type: null, source: 'routeset'
    });
    routes.upsertCachedRoute({
      callsign: 'UAL1', origin: 'ORD', destination: 'SFO',
      airline_name: 'United', aircraft_type: null, source: 'routeset'
    });
    routes.upsertCachedRoute({
      callsign: 'N123AB', origin: null, destination: null,
      airline_name: null, aircraft_type: null, source: 'routeset'
    });
    const db = new Database(process.env.ROUTES_DB_PATH, { readonly: true });
    const columns = db.prepare('PRAGMA table_info(adsbdb_cache)').all().map(row => row.name);
    const rows = db.prepare('SELECT callsign, route_source FROM adsbdb_cache ORDER BY callsign').all();
    process.stdout.write(JSON.stringify({ columns, rows }));
  `);
  assert.ok(fresh.columns.includes('route_source'));
  assert.deepEqual(fresh.rows, [
    { callsign: 'N123AB', route_source: null },
    { callsign: 'UAL1', route_source: 'routeset' },
  ]);

  const legacyPath = path.join(tempDir, 'legacy.db');
  const legacyDb = new Database(legacyPath);
  legacyDb.exec(`
    CREATE TABLE adsbdb_cache (
      callsign TEXT PRIMARY KEY,
      origin TEXT,
      destination TEXT,
      airline_name TEXT,
      aircraft_type TEXT,
      fetched_at INTEGER NOT NULL
    );
    INSERT INTO adsbdb_cache VALUES ('LEGACY1', 'ORD', 'DFW', 'Legacy', NULL, 4102444800000);
    PRAGMA user_version = 2;
  `);
  legacyDb.close();

  const legacy = runFixture(legacyPath, `
    const routes = require(${JSON.stringify(routesModule)});
    const before = routes.getCachedRoute('LEGACY1');
    routes.upsertCachedRoute({
      callsign: 'AAL2', origin: 'DFW', destination: 'MIA',
      airline_name: 'American', aircraft_type: null, source: 'adsbdb'
    });
    routes.upsertCachedRoute({
      callsign: 'BAD3', origin: 'ORD', destination: 'SFO',
      airline_name: null, aircraft_type: null, source: 'not-allowed'
    });
    const after = routes.getCachedRoute('AAL2');
    const rejected = routes.getCachedRoute('BAD3');
    process.stdout.write(JSON.stringify({
      legacySource: before.route_source,
      storedSource: after.route_source,
      rejectedSource: rejected.route_source
    }));
  `);
  assert.deepEqual(legacy, {
    legacySource: null,
    storedSource: 'adsbdb',
    rejectedSource: null,
  });
});
