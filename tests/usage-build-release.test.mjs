import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';

const load = path => readFile(new URL(path, import.meta.url), 'utf8');
const origin = 'https://c1365imperatorlsk.github.io';
const pgliteModule = process.env.AOZ_PGLITE_MODULE || '@electric-sql/pglite';
let PGlite;
try {
  ({PGlite} = await import(pgliteModule));
} catch (error) {
  if (process.env.AOZ_PGLITE_MODULE || error.code !== 'ERR_MODULE_NOT_FOUND') throw error;
}

test('legacy and release-aware usage POST contracts', async () => {
  const savedDeno = globalThis.Deno;
  const savedFetch = globalThis.fetch;
  let handler;
  const calls = [];
  let status = 204;
  try {
    globalThis.Deno = {
      serve(fn) { handler = fn; },
      env: {get(name) {return name === 'SUPABASE_URL' ? 'https://fixture.invalid' : 'fixture-role';}}
    };
    globalThis.fetch = async (url, options) => {
      calls.push([new URL(url).pathname, JSON.parse(options.body)]);
      return new Response(null, {status});
    };
    const source = await load('../backend/aoz-usage/index.ts');
    await import('data:text/javascript;base64,' + Buffer.from(source).toString('base64'));
    const send = async payload => (await handler(new Request('https://fixture.invalid', {
      method: 'POST', headers: {origin}, body: JSON.stringify(payload)
    }))).status;
    assert.equal(await send({app_open: 2, lang_pt: 1}), 204);
    assert.equal(await send({section_city: 1}), 204);
    for (const build of ['0.8.3-beta.8', '0.8.3-beta.9', '1.0.0']) {
      assert.equal(await send({app_open: 3, lang_pt: 1, build_version: build}), 204);
    }
    assert.deepEqual(calls, [
      ['/rest/v1/rpc/aoz_usage_increment', {p_counts: {app_open: 2, lang_pt: 1}}],
      ['/rest/v1/rpc/aoz_usage_increment', {p_counts: {section_city: 1}}],
      ...['0.8.3-beta.8','0.8.3-beta.9','1.0.0'].map(build => [
        '/rest/v1/rpc/aoz_usage_increment_build', {p_counts: {app_open: 3, lang_pt: 1}, p_build_version: build}
      ])
    ]);
    for (const payload of [
      {app_open: 1, build_version: '0.8.3-beta.6'},
      {app_open: 1, build_version: null},
      {section_city: 1, build_version: '1.0.0'},
      {app_open: 0, build_version: '1.0.0'},
      {app_open: 21, build_version: '1.0.0'},
      {app_open: 1, unexpected_field: 1}
    ]) assert.equal(await send(payload), 400);
    assert.equal(calls.length, 5);
    status = 503;
    assert.equal(await send({app_open: 1, build_version: '1.0.0'}), 503);
    assert.equal(calls.length, 6, 'no extra RPC on failure');
  } finally {
    globalThis.Deno = savedDeno;
    globalThis.fetch = savedFetch;
  }
});

test('SQL build RPC writes both aggregates atomically, with service-only access', {skip: !PGlite && 'Install @electric-sql/pglite or set AOZ_PGLITE_MODULE'}, async () => {
  const db = await PGlite.create();
  try {
    await db.exec(`
      CREATE ROLE anon;
      CREATE ROLE authenticated;
      CREATE ROLE service_role;
      CREATE TABLE public.aoz_usage_daily (
        day date, metric text CONSTRAINT aoz_usage_daily_metric_check CHECK (metric <> ''),
        count integer, PRIMARY KEY(day,metric)
      );
      GRANT SELECT, INSERT, UPDATE ON public.aoz_usage_daily TO service_role;
    `);
    await db.exec(await load('../backend/sql/usage_city_release_080.sql'));
    await db.exec(await load('../backend/sql/usage_build_release.sql'));
    await db.exec(await load('../backend/sql/usage_hub_locales_and_build.sql'));
    const increment = (counts, build) => db.query(
      build === undefined ?
        'SELECT public.aoz_usage_increment($1::jsonb)' :
        'SELECT public.aoz_usage_increment_build($1::jsonb,$2::text)',
      build === undefined ? [counts] : [counts, build]
    );
    for (const role of ['anon', 'authenticated']) {
      const {rows: [permissions]} = await db.query(`
        SELECT
          has_function_privilege($1,'public.aoz_usage_increment_build(jsonb,text)','EXECUTE') AS run,
          has_table_privilege($1,'public.aoz_usage_build_daily','SELECT,INSERT,UPDATE') AS table_access
      `, [role]);
      assert.deepEqual(permissions, {run: false, table_access: false});
    }
    await db.exec('SET ROLE service_role');
    await increment({app_open: 2});
    await increment({app_open: 3, section_city: 1}, '0.8.3-beta.8');
    await increment({app_open: 4}, '1.0.0');
    await increment({app_open: 1, 'lang_zh-hans': 1}, '0.8.3-beta.9');
    await increment({app_open: 5}, '0.8.3-beta.8');
    await assert.rejects(increment({section_city: 1}, '1.0.0'), /invalid app_open/);
    await assert.rejects(increment({app_open: 1}, '0.8.3-beta.6'), /invalid build version/);
    await db.exec('RESET ROLE');
    // Force only the per-build write to fail and assert the first increment rolls back too.
    await db.exec('ALTER TABLE public.aoz_usage_build_daily ADD CONSTRAINT test_failure CHECK (app_open <= 8)');
    await db.exec('SET ROLE service_role');
    await assert.rejects(increment({app_open: 1}, '0.8.3-beta.8'), /test_failure/);
    const {rows: total} = await db.query('SELECT metric,count FROM public.aoz_usage_daily ORDER BY metric');
    const {rows: builds} = await db.query('SELECT build_version,app_open FROM public.aoz_usage_build_daily ORDER BY build_version');
    assert.deepEqual(total, [{metric: 'app_open', count: 15}, {metric: 'lang_zh-hans', count: 1}, {metric: 'section_city', count: 1}]);
    assert.deepEqual(builds, [{build_version: '0.8.3-beta.8', app_open: 8}, {build_version: '0.8.3-beta.9', app_open: 1}, {build_version: '1.0.0', app_open: 4}]);
  } finally {
    await db.close();
  }
});

test('client keeps current counts intact and announces builds only when enabled', async () => {
  const home=await load('../hub-app.html');
  const source = home.match(/function analyticsUsagePayload\([\s\S]+?\n\}/)?.[0];
  assert(source);
  const payload=Function(source+';return analyticsUsagePayload;')();
  const counts=Object.freeze({app_open:1,section_city:2});
  assert.equal(payload(counts,'0.8.3-beta.8',false),counts);
  assert.deepEqual(payload(counts,'0.8.3-beta.8',true),{...counts,build_version:'0.8.3-beta.8'});
  assert.equal(payload(counts,'0.8.3-beta.6',true),counts);
  assert.deepEqual(payload(counts,'0.8.3-beta.9',true),{...counts,build_version:'0.8.3-beta.9'});
  const section={section_city:1};
  assert.equal(payload(section,'1.0.0',true),section);
});
