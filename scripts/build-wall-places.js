#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');

const [citiesFile, adminFile, outputFile = path.join(__dirname, '../src/data/wall-places.json')] = process.argv.slice(2);
if (!citiesFile || !adminFile) {
  console.error('Usage: node scripts/build-wall-places.js <cities15000.txt> <admin1CodesASCII.txt> [output.json]');
  process.exit(2);
}

const adminNames = new Map(fs.readFileSync(adminFile, 'utf8').trim().split('\n').map(line => {
  const [code, name] = line.split('\t');
  return [code, name];
}));
const cells = {};
let count = 0;

for (const line of fs.readFileSync(citiesFile, 'utf8').split('\n')) {
  if (!line) continue;
  const columns = line.split('\t');
  const lat = Number(columns[4]), lon = Number(columns[5]);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
  const name = columns[1], country = columns[8], adminCode = columns[10];
  const region = adminNames.get(`${country}.${adminCode}`) || null;
  const key = `${Math.floor(lat)},${Math.floor(lon)}`;
  (cells[key] ||= []).push([lat, lon, name, region, country, Number(columns[14]) || 0]);
  count++;
}

for (const rows of Object.values(cells)) rows.sort((a, b) => b[5] - a[5] || a[2].localeCompare(b[2]));
const output = {
  source: 'GeoNames cities15000',
  source_url: 'https://download.geonames.org/export/dump/',
  license: 'CC BY 4.0',
  generated_at: new Date().toISOString().slice(0, 10),
  count,
  cells
};
fs.writeFileSync(outputFile, `${JSON.stringify(output)}\n`);
console.log(`Wrote ${count} places in ${Object.keys(cells).length} cells to ${outputFile}`);
