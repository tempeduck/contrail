// Feeder catalog accessor. The TRACKED catalog (src/data/feeders.json) is the
// pristine seed; the RUNTIME catalog lives in data/feeders.json (gitignored) so
// admin edits via /admin/feeders never dirty the git tree (which would break
// the weekly git-pull auto-update cron). On first boot the runtime copy is
// seeded from the tracked file. adsb.js (status API), settings.js (multiselect
// options) and the admin CRUD all read/write through this module.
const fs = require('fs');
const path = require('path');

const SEED_FILE    = path.join(__dirname, 'feeders.json');
const RUNTIME_FILE = path.join(__dirname, '../../data/feeders.json');

function _read() {
  if (!fs.existsSync(RUNTIME_FILE)) {
    fs.mkdirSync(path.dirname(RUNTIME_FILE), { recursive: true });
    fs.copyFileSync(SEED_FILE, RUNTIME_FILE);
    console.log('[feeders] seeded runtime catalog data/feeders.json from src/data/feeders.json');
  }
  const catalog = JSON.parse(fs.readFileSync(RUNTIME_FILE, 'utf8'));
  return Array.isArray(catalog) ? catalog : [];
}

let CATALOG = _read();
let _byKey = new Map(CATALOG.map(f => [f.key, f]));

function reload() {
  try {
    CATALOG = _read();
    _byKey = new Map(CATALOG.map(f => [f.key, f]));
  } catch (err) {
    console.error('[feeders] failed to reload catalog:', err.message);
  }
}

// Persist a full catalog (admin CRUD) and refresh the in-memory copy.
function saveCatalog(catalog) {
  fs.mkdirSync(path.dirname(RUNTIME_FILE), { recursive: true });
  fs.writeFileSync(RUNTIME_FILE, JSON.stringify(catalog, null, 2));
  reload();
}

function getCatalog() { return CATALOG; }
function byKey(key)   { return _byKey.get(key); }

// [{ key, container }] for every docker-detected feeder — replaces the old
// hardcoded DOCKER_CONTAINERS array and DOCKER_KEY map.
function dockerFeeders() {
  return CATALOG
    .filter(f => f.detect && f.detect.type === 'docker' && f.detect.container)
    .map(f => ({ key: f.key, container: f.detect.container }));
}

// [{ key, port, path, probe }] for realtime-polled feeders (fr24, piaware).
function realtimeFeeders() {
  return CATALOG
    .filter(f => f.detect && f.detect.type === 'realtime')
    .map(f => ({ key: f.key, port: f.detect.port, path: f.detect.path, probe: f.detect.probe }));
}

module.exports = { getCatalog, byKey, dockerFeeders, realtimeFeeders, reload, saveCatalog };
