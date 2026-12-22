/*
 * Database layer.
 * Every page talks to SQL Server only through the three helpers at the bottom:
 *   proc(name, params)    -> runs a Milestone 2 procedure and returns its RETURN code
 *   query(sql, params)    -> SELECT from a Milestone 2 view / table-valued function
 *   scalar(sql, params)   -> value of a Milestone 2 scalar function
 * No business rule of Milestone 2 is re-implemented here.
 */
const cfg = require('./config');

let sql = null;          // the mssql module (tedious or msnodesqlv8 flavour)
let pool = null;         // live connection pool
let dateMode = 'utc';    // how the driver hands back DATETIME values (see normaliseDates)
let info = { server: '', database: '', auth: '' };

const SERVERS = ['localhost\\SQLEXPRESS', 'localhost', '(localdb)\\MSSQLLocalDB', '.\\SQLEXPRESS'];
const DRIVERS = ['ODBC Driver 18 for SQL Server', 'ODBC Driver 17 for SQL Server',
  'SQL Server Native Client 11.0', 'SQL Server'];

function windowsConnString(driver, server, database) {
  return `Driver={${driver}};Server=${server};Database=${database};Trusted_Connection=yes;` +
    'Encrypt=no;TrustServerCertificate=yes;';
}

async function tryWindowsAuth(database) {
  try { sql = require('mssql/msnodesqlv8'); } catch (e) {
    throw new Error('Windows sign-in needs the "msnodesqlv8" package. Run "npm install" again on Windows, ' +
      'or set DB_USER and DB_PASSWORD in config.js to use SQL Server authentication.');
  }
  const servers = cfg.DB_SERVER ? [cfg.DB_SERVER] : SERVERS;
  const errors = [];
  for (const driver of DRIVERS) {
    for (const server of servers) {
      const p = new sql.ConnectionPool({
        connectionString: windowsConnString(driver, server, database),
        connectionTimeout: 6000, requestTimeout: 30000, options: { useUTC: true }
      });
      try {
        await p.connect();
        return { p, server, driver };
      } catch (e) {
        const m = String(e && e.message || e);
        errors.push(`${driver} @ ${server}: ${m.split('\n')[0]}`);
        try { await p.close(); } catch (_) { /* ignore */ }
        // driver not installed: no need to try the other servers with it
        if (/Data source name not found|IM002/i.test(m)) break;
      }
    }
  }
  const err = new Error('Could not reach SQL Server with your Windows login.\n  ' + errors.join('\n  '));
  throw err;
}

async function trySqlAuth(database) {
  sql = require('mssql');
  let server = cfg.DB_SERVER || 'localhost';
  let instanceName;
  if (server.includes('\\')) { [server, instanceName] = server.split('\\'); }
  const p = new sql.ConnectionPool({
    user: cfg.DB_USER, password: cfg.DB_PASSWORD, server, database,
    port: instanceName ? undefined : cfg.DB_PORT,
    connectionTimeout: 8000, requestTimeout: 30000,
    options: { instanceName, encrypt: false, trustServerCertificate: true, useUTC: true }
  });
  await p.connect();
  return { p, server: cfg.DB_SERVER || 'localhost', driver: 'tedious' };
}

const useSqlAuth = () => !!cfg.DB_USER;

async function open(database) {
  return useSqlAuth() ? trySqlAuth(database) : tryWindowsAuth(database);
}

/* Finds the Milestone 2 database on the server (the one that has Checkout_Cart). */
async function findDatabase(masterPool) {
  if (cfg.DB_NAME) return cfg.DB_NAME;
  const r = await masterPool.request().batch(
    "SET LOCK_TIMEOUT 5000; SELECT name FROM sys.databases WHERE name LIKE 'LocalDeliveryMarketplace%' AND state_desc = 'ONLINE' ORDER BY create_date DESC");
  const candidates = [];
  for (const row of r.recordset) {
    const safe = row.name.replace(/]/g, ']]');
    try {
      // NOLOCK: only counting, so an open transaction elsewhere cannot make this wait
      const c = await masterPool.request().batch(
        `SET LOCK_TIMEOUT 5000; SELECT OBJECT_ID(N'[${safe}].dbo.Checkout_Cart') AS has_proc,
                (SELECT COUNT(*) FROM [${safe}].dbo.Users WITH (NOLOCK)) AS users`);
      if (c.recordset[0].has_proc) candidates.push({ name: row.name, users: c.recordset[0].users });
    } catch (_) { /* database without the tables */ }
  }
  if (!candidates.length) {
    throw new Error('No database named LocalDeliveryMarketplace_... with the Milestone 2 objects was found. ' +
      'Run the given database script, then seed_data.sql (and Team_56.sql), then start the website again.');
  }
  candidates.sort((a, b) => b.users - a.users);
  if (candidates.length > 1) {
    console.log('  Several databases found: ' + candidates.map(c => c.name).join(', ') +
      `. Using ${candidates[0].name} (set DB_NAME in config.js to choose another).`);
  }
  return candidates[0].name;
}

/* Splits a script on its GO lines, like SQL Server Management Studio does. */
function batches(text) {
  return text.replace(/\r\n/g, '\n').split(/^[ \t]*GO[ \t]*(?:--[^\n]*)?$/im).map(b => b.trim()).filter(Boolean);
}

/*
 * First run only: builds the database from the given scripts in the sql folder
 * (MS3_Database_Solution.sql, then seed_data.sql), exactly as running them in SSMS would.
 * Uses ONE connection so the USE statements inside the scripts apply to the following batches.
 */
async function setupDatabase(first) {
  const fs = require('fs');
  const path = require('path');
  const dir = path.join(__dirname, 'sql');
  const files = ['MS3_Database_Solution.sql', 'seed_data.sql'];
  const one = { connectionTimeout: 8000, requestTimeout: 120000, pool: { max: 1, min: 1 }, options: { useUTC: true } };
  let p;
  if (useSqlAuth()) {
    let server = cfg.DB_SERVER || 'localhost', instanceName;
    if (server.includes('\\')) { [server, instanceName] = server.split('\\'); }
    p = new sql.ConnectionPool({ ...one, user: cfg.DB_USER, password: cfg.DB_PASSWORD, server, database: 'master',
      port: instanceName ? undefined : cfg.DB_PORT, options: { ...one.options, instanceName, encrypt: false, trustServerCertificate: true } });
  } else {
    p = new sql.ConnectionPool({ ...one, connectionString: windowsConnString(first.driver, first.server, 'master') });
  }
  await p.connect();
  try {
    for (const f of files) {
      console.log(`  Running ${f}...`);
      for (const b of batches(fs.readFileSync(path.join(dir, f), 'utf8'))) await p.request().batch(b);
    }
  } finally {
    await p.close();
  }
}

async function init() {
  const first = await open(cfg.DB_NAME || 'master');
  let database;
  try {
    database = await findDatabase(first.p);
  } catch (e) {
    if (cfg.DB_NAME || !/No database named/.test(e.message)) throw e;
    console.log('  The database does not exist yet. Creating it from the sql folder (one time only)...');
    await setupDatabase(first);
    database = await findDatabase(first.p);
    console.log(`  Created ${database} and loaded the seed data.`);
  }
  if (cfg.DB_NAME) {
    pool = first.p;
  } else {
    const server = first.server;
    await first.p.close();
    if (useSqlAuth()) {
      pool = (await trySqlAuth(database)).p;
    } else {
      pool = new sql.ConnectionPool({
        connectionString: windowsConnString(first.driver, server, database),
        connectionTimeout: 8000, requestTimeout: 30000, options: { useUTC: true }
      });
      await pool.connect();
    }
  }
  info = { server: first.server, database, auth: useSqlAuth() ? 'SQL Server login' : `Windows login (${first.driver})` };

  // Find out how this driver returns DATETIME values, so times show exactly as stored.
  const t = (await pool.request().batch("SELECT CAST('2000-01-01 12:00' AS DATETIME) AS t")).recordset[0].t;
  dateMode = (t instanceof Date && t.getUTCHours() === 12) ? 'utc' : 'local';
  return info;
}

/* Turns every Date in the rows into a "wall-clock as UTC" Date (read it with getUTC...). */
function normaliseDates(rows) {
  if (dateMode === 'utc' || !rows) return rows;
  for (const row of rows) {
    for (const k of Object.keys(row)) {
      const d = row[k];
      if (d instanceof Date) {
        row[k] = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate(),
          d.getHours(), d.getMinutes(), d.getSeconds(), d.getMilliseconds()));
      }
    }
  }
  return rows;
}

/*
 * Values are sent as typed T-SQL variables declared at the top of the batch
 * (DECLARE @name TYPE = literal). Strings are escaped by doubling quotes, the
 * SQL Server rule, so user input can never break out of its string literal.
 * This avoids driver-specific parameter binding, which hangs with some
 * Windows ODBC driver versions.
 */
function literal(value) {
  if (value === undefined || value === '' || value === null) return { type: 'NVARCHAR(4000)', sql: 'NULL' };
  if (typeof value === 'boolean') return { type: 'BIT', sql: value ? '1' : '0' };
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return { type: 'NVARCHAR(4000)', sql: 'NULL' };
    if (Number.isInteger(value)) return { type: 'INT', sql: String(value) };
    return { type: 'DECIMAL(18,2)', sql: value.toFixed(2) };
  }
  const str = String(value).replace(/\u0000/g, '');
  return { type: 'NVARCHAR(MAX)', sql: "N'" + str.replace(/'/g, "''") + "'" };
}

function prelude(params) {
  const names = Object.keys(params || {});
  if (!names.length) return '';
  return 'DECLARE ' + names.map(n => {
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(n)) throw new Error('Bad parameter name');
    const l = literal(params[n]);
    return `@${n} ${l.type} = ${l.sql}`;
  }).join(', ') + ';\n';
}

async function run(text, params) {
  // NOCOUNT stops "rows affected" messages, which some ODBC drivers mistake for extra results.
  // A batch without values is sent as it is (CREATE VIEW must be the first statement of its batch).
  const pre = prelude(params);
  if (!pre && /\b(CREATE|ALTER)\s+(FUNCTION|VIEW|PROCEDURE|PROC|TRIGGER)\b/i.test(text)) return pool.request().batch(text);
  return pool.request().batch('SET NOCOUNT ON; SET LOCK_TIMEOUT 15000;\n' + pre + text);
}

/* SELECT ... FROM a view or table-valued function. Returns the rows. */
async function query(text, params) {
  const r = await run(text, params);
  const sets = r.recordsets || [];
  return normaliseDates(sets.length ? sets[sets.length - 1] : (r.recordset || []));
}

/* SELECT dbo.ScalarFunction(...) AS v. Returns v. */
async function scalar(text, params) {
  const rows = await query(`SELECT ${text} AS v`, params);
  return rows.length ? rows[0].v : null;
}

/*
 * Runs a stored procedure with named parameters and returns its RETURN code.
 * Example: proc('Approve_Business', { business_id: 5, admin_id: 1 })  ->  0
 */
async function proc(name, params) {
  if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(name)) throw new Error('Bad procedure name');
  const names = Object.keys(params || {});
  const args = names.map(n => `@${n} = @${n}`).join(', ');
  const text = `SET NOCOUNT ON; SET XACT_ABORT ON; DECLARE @__rc INT; BEGIN TRAN; EXEC @__rc = dbo.${name} ${args}; IF @@TRANCOUNT > 0 COMMIT; SELECT @__rc AS rc;`;
  const r = await run(text, params);
  const sets = r.recordsets || [];
  const last = sets[sets.length - 1] || [];
  return last.length ? Number(last[0].rc) : 0;
}

/*
 * When something times out, find out who is holding the lock: another program with an open transaction
 * (an SSMS or Visual Studio query window, or an old copy of this website still running).
 */
async function whoBlocks() {
  let c;
  try {
    c = await open('master');
    const r = await c.p.request().batch(`
      SET LOCK_TIMEOUT 3000;
      SELECT DISTINCT s.session_id, s.program_name, s.host_name, s.login_name, DB_NAME(s.database_id) AS db,
             (SELECT COUNT(*) FROM sys.dm_tran_session_transactions t WHERE t.session_id = s.session_id) AS open_tran
      FROM sys.dm_exec_sessions s
      WHERE s.session_id IN (SELECT blocking_session_id FROM sys.dm_exec_requests WHERE blocking_session_id <> 0)
         OR (s.is_user_process = 1 AND s.session_id <> @@SPID
             AND EXISTS (SELECT 1 FROM sys.dm_tran_session_transactions t WHERE t.session_id = s.session_id)
             AND DB_NAME(s.database_id) LIKE 'LocalDeliveryMarketplace%')`);
    return r.recordset || [];
  } catch (e) {
    return null;
  } finally {
    if (c) { try { await c.p.close(); } catch (_) { /* ignore */ } }
  }
}

module.exports = { whoBlocks, init, query, scalar, proc, info: () => info, _prelude: prelude };
