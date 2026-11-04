import test from 'node:test';
import assert from 'node:assert';

test('OsmAnd protocol parsing simulation test', async () => {
  const url = new URL('https://mhdlabs-gps.workers.dev/api/osmand/?id=mhd_test123&lat=35.6892&lon=51.3890&batt=85&speed=12.5');
  const lat = parseFloat(url.searchParams.get('lat'));
  const lon = parseFloat(url.searchParams.get('lon'));
  const batt = parseFloat(url.searchParams.get('batt'));
  const speed = parseFloat(url.searchParams.get('speed'));
  
  assert.strictEqual(lat, 35.6892);
  assert.strictEqual(lon, 51.3890);
  assert.strictEqual(batt, 85);
  assert.strictEqual(speed, 12.5);
  assert.ok(lat >= -90 && lat <= 90);
  assert.ok(lon >= -180 && lon <= 180);
});
