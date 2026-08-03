const TIME_ZONE = process.env.STATS_TIMEZONE || process.env.FEEDER_TZ || 'America/Chicago';

const formatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
});

function partsAt(value = Date.now()) {
  const out = {};
  for (const part of formatter.formatToParts(new Date(value))) {
    if (part.type !== 'literal') out[part.type] = Number(part.value);
  }
  return out;
}

function dateKey(value = Date.now()) {
  const p = partsAt(value);
  return `${p.year}-${String(p.month).padStart(2, '0')}-${String(p.day).padStart(2, '0')}`;
}

function hourAt(value = Date.now()) { return partsAt(value).hour; }

function addDays(key, amount) {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + amount)).toISOString().slice(0, 10);
}

function startOfDay(key) {
  const [year, month, day] = key.split('-').map(Number);
  const target = Date.UTC(year, month - 1, day, 0, 0, 0);
  let guess = target;
  for (let i = 0; i < 4; i++) {
    const p = partsAt(guess);
    const represented = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
    guess = target - (represented - guess);
  }
  return guess;
}

function dayBounds(key) { return { start: startOfDay(key), end: startOfDay(addDays(key, 1)) }; }
function previousDay(value = Date.now()) { return addDays(dateKey(value), -1); }
function elapsedInDay(value = Date.now()) { return value - startOfDay(dateKey(value)); }

function previousMonth(value = Date.now()) {
  const p = partsAt(value);
  const d = new Date(Date.UTC(p.year, p.month - 2, 1));
  return d.toISOString().slice(0, 7);
}

module.exports = { TIME_ZONE, partsAt, dateKey, hourAt, addDays, startOfDay, dayBounds, previousDay, elapsedInDay, previousMonth };
