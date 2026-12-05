import assert from 'node:assert/strict';
import {createHmac} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import vm from 'node:vm';
import {PGlite} from '@electric-sql/pglite';

const read = path => readFile(new URL(path, import.meta.url), 'utf8');
const sql = file => read('../backend/sql/' + file + '.sql');
const locales = Array.from(vm.runInNewContext(await read('../data/hub-locales.js') + '\nHubLocales.supported'));
const origin = 'https://c1365imperatorlsk.github.io';
const supabase = 'https://fixture.invalid';
const token = 'fixture-locale-contract';
const key = createHmac('sha256', 'WebAppData').update(token).digest();

function initData(id) {
  const date = Math.floor(Date.now() / 1000);
  const user = JSON.stringify({id});
  const hash = createHmac('sha256', key).update(`auth_date=${date}\nuser=${user}`).digest('hex');
  return new URLSearchParams({auth_date: date, user, hash}).toString();
}

test('Notification Edge, SQL preferences and manual News distinguish all 20 Hub locales', async () => {
  assert.equal(new Set(locales).size, 20);
  assert.ok(locales.includes('zh-hans') && locales.includes('zh'));
  const db = await PGlite.create();
  const previous = {Deno: globalThis.Deno, fetch: globalThis.fetch};
  const unexpected = [];
  try {
    await db.exec(`
      CREATE ROLE anon;
      CREATE ROLE authenticated;
      CREATE ROLE service_role;
      CREATE TABLE public.aoz_subscribers (
        telegram_id bigint PRIMARY KEY, language text NOT NULL
          CHECK (language IN ('ru','en','es','vi','ar','zh','hr','it','pt')),
        v3 boolean, v1 boolean, global_codes boolean, news boolean,
        consent_at timestamptz, updated_at timestamptz, blocked_at timestamptz
      );
      CREATE TABLE public.aoz_campaigns (
        id uuid PRIMARY KEY, category text, promo_code text, status text, created_at timestamptz
      );
      CREATE TABLE public.aoz_deliveries (telegram_id bigint, campaign_id uuid, status text);
      CREATE FUNCTION public.aoz_admin_access(p_actor bigint) RETURNS jsonb LANGUAGE sql
        AS $$ SELECT jsonb_build_object('owner', p_actor = 1) $$;
      INSERT INTO public.aoz_subscribers VALUES (2,'pt',true,false,false,false,now(),now(),NULL);
    `);
    await db.exec(await sql('notification_first_subscription'));
    await db.exec(await sql('notification_news'));
    const old = await db.query('SELECT * FROM public.aoz_welcome_first WHERE telegram_id=2');
    await db.exec(await sql('notification_hub_locales'));
    assert.deepEqual((await db.query('SELECT * FROM public.aoz_welcome_first WHERE telegram_id=2')).rows, old.rows);
    assert.deepEqual((await db.query('SELECT language,v3 FROM public.aoz_subscribers WHERE telegram_id=2')).rows,
      [{language: 'pt', v3: true}]);

    let handle;
    const env = {TELEGRAM_BOT_TOKEN: token, SUPABASE_URL: supabase, SUPABASE_SERVICE_ROLE_KEY: 'fixture'};
    globalThis.Deno = {env: {get: name => env[name]}, serve: handler => { handle = handler; }};
    globalThis.fetch = async (url, init) => {
      const target = new URL(url);
      const body = init.body && JSON.parse(init.body);
      if (target.origin === supabase) {
        if (target.pathname.endsWith('/aoz_admin_access')) {
          const {rows} = await db.query('SELECT public.aoz_admin_access($1) AS value', [body.p_actor]);
          return Response.json(rows[0].value);
        }
        if (target.pathname.endsWith('/aoz_notify_save_first')) {
          const {p_id, p_language, p_v3, p_v1, p_global, p_news, p_consent} = body;
          await db.query('SELECT public.aoz_notify_save_first($1,$2,$3,$4,$5,$6,$7)',
            [p_id, p_language, p_v3, p_v1, p_global, p_news, p_consent]);
          return new Response(null, {status: 204});
        }
        if (target.pathname.endsWith('/aoz_subscribers')) {
          const id = target.searchParams.get('telegram_id').slice(3);
          const {rows} = await db.query('SELECT * FROM public.aoz_subscribers WHERE telegram_id=$1', [id]);
          return Response.json(rows);
        }
      }
      unexpected.push(target.hostname + target.pathname);
      return new Response(null, {status: 503});
    };
    await import('../backend/aoz-notifications/index.ts');
    for (const [index, language] of locales.entries()) {
      const response = await handle(new Request(supabase, {
        method: 'POST', headers: {origin},
        body: JSON.stringify({
          initData: initData(index + 100), action: 'save',
          preferences: {language, v3: false, v1: false, global_codes: false, news: false}
        })
      }));
      assert.equal(response.status, 200, language);
      const payload = await response.json();
      assert.equal(payload.localeContract, 2);
      assert.equal(payload.preferences.language, language);
    }
    assert.deepEqual(unexpected, []);
    await db.exec('UPDATE public.aoz_subscribers SET news=true,consent_at=now() WHERE telegram_id>=100');
    const translations = Object.fromEntries(locales.map(language => [language, 'Fixture ' + language]));
    const preview = async messages => (await db.query(
      "SELECT public.aoz_news_preview(1,'hub',$1::jsonb) AS result", [messages])).rows[0].result;
    const complete = await preview(translations);
    assert.equal(complete.total, 20);
    assert.deepEqual(complete.counts, Object.fromEntries(locales.map(language => [language, 1])));
    assert.deepEqual(complete.missingLanguages, []);
    delete translations['zh-hans'];
    assert.deepEqual((await preview(translations)).missingLanguages, ['zh-hans']);
    assert.deepEqual((await db.query('SELECT count(*)::int AS count FROM public.aoz_news_campaigns')).rows, [{count: 0}]);
  } finally {
    globalThis.Deno = previous.Deno;
    globalThis.fetch = previous.fetch;
    await db.close();
  }
});
