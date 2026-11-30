import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const modulePath = process.env.AOZ_PGLITE_MODULE || '@electric-sql/pglite';
let PGlite;
try {
  ({ PGlite } = await import(modulePath));
} catch (error) {
  if (process.env.AOZ_PGLITE_MODULE || error.code !== 'ERR_MODULE_NOT_FOUND') throw error;
}
const OWNER = 81001;
const SELLER = 81002;
const BUYER = 81003;
const MOD = 81004;
const OUTSIDER = 81005;
const baseListing = {
  game: 'global', category: 'other', world: '205', title: 'Local trade fixture',
  description: 'Synthetic listing for the isolated board.', source_lang: 'en',
  city_level: 27, power: 46000, price: 43.5, currency: 'USD', contact: true,
};

async function setup() {
  const db = new PGlite();
  await db.exec(`
    CREATE ROLE anon;
    CREATE ROLE authenticated;
    CREATE ROLE service_role BYPASSRLS;
    CREATE SCHEMA storage;
    CREATE TABLE storage.buckets (id text PRIMARY KEY, name text NOT NULL, public boolean, file_size_limit bigint, allowed_mime_types text[]);
    CREATE TABLE public.aoz_notification_owner (singleton boolean PRIMARY KEY, telegram_id bigint, admin_enabled boolean);
    INSERT INTO public.aoz_notification_owner VALUES (true,${OWNER},true);
    GRANT SELECT ON public.aoz_notification_owner TO service_role;
  `);
  for (const sql of ['aoz_board_private_pilot.sql', 'aoz_board_v09.sql']) {
    await db.exec(await readFile(new URL(`../backend/sql/${sql}`, import.meta.url), 'utf8'));
  }
  await db.exec('SET ROLE service_role');
  const rpc = async (actor, action, input = {}) => (await db.query(
    'SELECT public.aoz_board_v09($1::bigint,$2::text,$3::text,$4::jsonb) AS result',
    [actor, `fixture_${actor}`, action, JSON.stringify(input)],
  )).rows[0].result;
  const clean = async (action, input = {}) => (await db.query(
    'SELECT public.aoz_board_v09_cleanup($1::text,$2::jsonb) AS result', [action, JSON.stringify(input)],
  )).rows[0].result;
  const yes = async (actor, action, input) => {
    const reply = await rpc(actor, action, input);
    assert.equal(reply.ok, true, `${action}: ${reply.error}`);
    return reply;
  };
  const no = async (actor, action, input, error) => {
    const reply = await rpc(actor, action, input);
    assert.deepEqual(reply, { ok: false, error });
  };
  return { db, rpc, clean, yes, no };
}

test('board09 PostgreSQL contract and lifecycle', { skip: !PGlite && 'Set AOZ_PGLITE_MODULE to the PGlite module' }, async t => {
  const { db, rpc, clean, yes, no } = await setup();
  t.after(async () => db.close());
  let listing;
  let original;
  let started;
  let edited;

  await t.test('default closure, membership roles and per-game categories', async () => {
    assert.equal((await rpc(OUTSIDER, 'access')).allowed, false);
    const owner = await yes(OWNER, 'access');
    assert.equal(owner.api, 9);
    assert.deepEqual(owner.settings, { enabled: false, public_enabled: false });
    assert.equal(owner.categories.length, 12);
    assert.ok(owner.categories.every(category => !category.enabled));
    await no(OUTSIDER, 'set_settings', { enabled: true }, 'forbidden');
    await yes(OWNER, 'set_settings', { enabled: true, public_enabled: false });
    for (const [telegram_id, role] of [[SELLER, 'tester'], [BUYER, 'tester'], [MOD, 'moderator']]) {
      await yes(OWNER, 'set_user', { telegram_id, role });
    }
    await no(MOD, 'set_user', { telegram_id: BUYER, role: 'moderator' }, 'forbidden');
    await no(MOD, 'set_user', { telegram_id: OWNER, role: 'blocked' }, 'forbidden');
    await no(OWNER, 'set_category', { game: 'global', category: 'account_sale', enabled: true }, 'restricted_category');
    await yes(OWNER, 'set_category', { game: 'global', category: 'other', enabled: true });
    await no(OUTSIDER, 'list', {}, 'disabled');
    await no(SELLER, 'create', {
      request_id: randomUUID(), listing: { ...baseListing, game: 'v1' }, image_count: 0,
    }, 'category_disabled');
  });

  await t.test('five images, idempotency and private draft', async () => {
    const input = {
      request_id: randomUUID(), listing: baseListing, image_count: 5, image_digests: Array(5).fill('a'.repeat(64)),
    };
    await no(SELLER, 'create', { ...input, image_count: 6 }, 'invalid');
    await no(SELLER, 'create', { ...input, listing: { ...baseListing, description: 'Contact https://fixture.invalid/' } }, 'invalid');
    const draft = await yes(SELLER, 'create', input);
    listing = draft.id;
    original = draft.revision_id;
    assert.equal(draft.paths.length, 5);
    assert.deepEqual(await yes(SELLER, 'create', input), draft);
    await no(SELLER, 'create', { ...input, listing: { ...baseListing, title: 'Changed payload' } }, 'conflict');
    for (const action of ['detail', 'images', 'contact']) {
      await no(BUYER, action, { id: listing, revision_id: original }, 'not_found');
    }
    await yes(SELLER, 'finalize_upload', { id: listing, revision_id: original });
    await no(BUYER, 'moderate', { id: listing, revision_id: original, decision: 'approve' }, 'forbidden');
    const pending = (await yes(MOD, 'admin')).pending;
    assert.equal(pending[0].id, listing);
    assert.equal(pending[0].author_id, String(SELLER));
    await yes(MOD, 'moderate', { id: listing, revision_id: original, decision: 'approve' });
    const notice = (await yes(SELLER, 'notifications')).notifications[0];
    assert.equal(notice.kind, 'approved');
    await yes(BUYER, 'read_notifications', { id: notice.id });
    assert.equal((await yes(SELLER, 'notifications')).notifications[0].read_at, null);
    await yes(SELLER, 'read_notifications', { id: notice.id });
    assert.ok((await yes(SELLER, 'notifications')).notifications[0].read_at);
  });

  await t.test('feed filters, cursor, photo expiry and contact visibility', async () => {
    const item = (await yes(BUYER, 'detail', { id: listing })).listing;
    started = item.published_at;
    assert.equal(Date.parse(item.expires_at) - Date.parse(started), 30 * 86_400_000);
    assert.equal(item.title, baseListing.title);
    assert.equal(Object.hasOwn(item, 'author_id'), false);
    assert.equal(Object.hasOwn(item, 'image_paths'), false);
    assert.equal((await yes(BUYER, 'contact', { id: listing })).username, `fixture_${SELLER}`);
    assert.equal((await yes(BUYER, 'images', { id: listing, revision_id: original })).expires_at, item.expires_at);
    const feed = await yes(BUYER, 'list', {
      game: 'global', category: 'other', world: '205', q: 'trade', currency: 'USD',
      price_min: 40, price_max: 45, level_min: 27, power_max: 47000,
    });
    assert.deepEqual(feed.listings.map(item => item.id), [listing]);
    assert.deepEqual((await yes(BUYER, 'list', { currency: 'EUR', price_max: 50 })).listings, []);
    assert.deepEqual((await yes(BUYER, 'list', { level_min: 28 })).listings, []);
    await no(BUYER, 'list', { price_max: 50 }, 'invalid');
    const nextDraft = await yes(SELLER, 'create', {
      request_id: randomUUID(), listing: { ...baseListing, title: 'Another listing' }, image_count: 0,
    });
    await yes(SELLER, 'finalize_upload', { id: nextDraft.id, revision_id: nextDraft.revision_id });
    await yes(MOD, 'moderate', { id: nextDraft.id, revision_id: nextDraft.revision_id, decision: 'approve' });
    const page = await yes(BUYER, 'list', { limit: 1 });
    assert.equal(page.listings.length, 1);
    assert.ok(page.next);
    const secondPage = await yes(BUYER, 'list', { limit: 1, cursor: page.next });
    assert.equal(secondPage.listings.length, 1);
    assert.notEqual(secondPage.listings[0].id, page.listings[0].id);
    assert.equal(secondPage.next, null);
  });

  await t.test('edit stays private until moderation and preserves original expiry', async () => {
    const revision = await yes(SELLER, 'edit', {
      id: listing, request_id: randomUUID(), listing: { ...baseListing, title: 'Updated listing', contact: false },
      keep_images: true, image_count: 0,
    });
    edited = revision.revision_id;
    await yes(SELLER, 'finalize_upload', { id: listing, revision_id: edited });
    const own = (await yes(SELLER, 'mine')).listings.find(item => item.id === listing);
    assert.equal(own.draft.title, 'Updated listing');
    assert.equal((await yes(BUYER, 'detail', { id: listing })).listing.title, baseListing.title);
    await no(BUYER, 'contact', { id: listing }, 'not_found');
    await yes(MOD, 'moderate', { id: listing, revision_id: edited, decision: 'approve' });
    const chosen = (await yes(BUYER, 'detail', { id: listing })).listing;
    assert.equal(chosen.title, 'Updated listing');
    assert.equal(chosen.published_at, started);
    assert.equal(chosen.image_count, 5);
  });

  await t.test('reports, duplicate prevention and moderation block visibility', async () => {
    await yes(BUYER, 'report', { id: listing, reason: 'spam', note: 'Synthetic review' });
    await no(BUYER, 'report', { id: listing, reason: 'spam' }, 'already_reported');
    const report = (await yes(MOD, 'admin')).reports[0];
    assert.equal(report.revision_id, edited);
    await no(BUYER, 'resolve_report', { report_id: report.id, status: 'resolved' }, 'forbidden');
    await yes(MOD, 'resolve_report', { report_id: report.id, status: 'resolved' });
    assert.equal((await yes(BUYER, 'notifications')).notifications[0].kind, 'report_resolved');
    await yes(MOD, 'set_user', { telegram_id: SELLER, role: 'blocked' });
    await no(SELLER, 'mine', {}, 'blocked');
    await no(BUYER, 'detail', { id: listing }, 'not_found');
    await yes(OWNER, 'set_user', { telegram_id: SELLER, role: 'tester' });
  });

  await t.test('expiry hides immediately, renewal remoderates and deletion queues media', async () => {
    await db.query("UPDATE board09.listings SET published_at=now()-interval '31 days',expires_at=now()-interval '1 day' WHERE id=$1", [listing]);
    await no(BUYER, 'detail', { id: listing }, 'not_found');
    assert.equal((await clean('claim')).ok, true);
    assert.equal((await yes(SELLER, 'notifications')).notifications[0].kind, 'expired');
    const renewed = await yes(SELLER, 'renew', { id: listing, request_id: randomUUID(), keep_images: true, image_count: 0 });
    await yes(SELLER, 'finalize_upload', { id: listing, revision_id: renewed.revision_id });
    await yes(MOD, 'moderate', { id: listing, revision_id: renewed.revision_id, decision: 'approve' });
    assert.equal((await yes(BUYER, 'detail', { id: listing })).listing.image_count, 5);
    await yes(SELLER, 'delete', { id: listing });
    await no(BUYER, 'detail', { id: listing }, 'not_found');
    assert.equal((await clean('claim')).paths.length, 0);
    await db.exec("UPDATE board09.cleanup SET created_at=now()-interval '6 minutes'");
    const claimed = await clean('claim', { limit: 20 });
    assert.equal(claimed.paths.length, 5);
    assert.equal((await clean('claim')).paths.length, 0);
    assert.equal((await clean('finish', { lease_id: claimed.lease_id, paths: claimed.paths })).ok, true);
    const { rows } = await db.query('SELECT count(*)::integer AS n FROM board09.cleanup');
    assert.equal(rows[0].n, 0);
  });

  await t.test('public roles cannot execute board RPCs or read board tables', async () => {
    await db.exec('RESET ROLE');
    const { rows } = await db.query(`
      SELECT has_function_privilege('anon','public.aoz_board_v09(bigint,text,text,jsonb)','EXECUTE') AS anon_rpc,
        has_function_privilege('authenticated','public.aoz_board_v09_cleanup(text,jsonb)','EXECUTE') AS client_cleanup,
        has_table_privilege('authenticated','board09.revisions','SELECT') AS client_table
    `);
    assert.deepEqual(rows[0], { anon_rpc: false, client_cleanup: false, client_table: false });
  });
});
