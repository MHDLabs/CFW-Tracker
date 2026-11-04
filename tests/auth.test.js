import test from 'node:test';
import assert from 'node:assert';

test('auth utilities test', async () => {
  const { hashPassword, verifyPassword, hashToken } = await import('../worker/src/auth/utils.ts');
  const pass = 'secret123';
  const hashed = await hashPassword(pass);
  assert.strictEqual(await verifyPassword(pass, hashed), true);
  assert.strictEqual(await verifyPassword('wrong', hashed), false);
});
