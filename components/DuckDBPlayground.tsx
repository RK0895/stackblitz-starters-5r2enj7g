"use client";

import React, { useEffect, useState } from "react";
import * as duckdb from "@duckdb/duckdb-wasm";

/** ===== DuckDB WASM via CDN → blob (works on StackBlitz/Vercel) ===== */
const CDN_BASE = "https://cdn.jsdelivr.net/npm/@duckdb/duckdb-wasm/dist/";
const WORKER_FILE = "duckdb-browser-mvp.worker.js"; // if init fails, switch both to -eh.*
const WASM_FILE = "duckdb-browser-mvp.wasm";

async function makeModuleWorkerFromCDN(path: string): Promise<Worker> {
  const js = await (await fetch(CDN_BASE + path)).text();
  const url = URL.createObjectURL(new Blob([js], { type: "text/javascript" }));
  return new Worker(url, { type: "module" });
}
async function blobUrlForCDN(path: string): Promise<string> {
  const buf = await (await fetch(CDN_BASE + path)).arrayBuffer();
  return URL.createObjectURL(new Blob([buf], { type: "application/wasm" }));
}

/** ===== Tiny UI helpers (no external UI deps) ===== */
const Card = (p: any) => (
  <div {...p} className={`rounded-2xl border bg-white shadow-sm ${p.className || ""}`}>
    {p.children}
  </div>
);
const CardHeader = ({ children }: { children: React.ReactNode }) => (
  <div className="border-b p-4">{children}</div>
);
const CardTitle = ({ children }: { children: React.ReactNode }) => (
  <h3 className="text-lg font-semibold">{children}</h3>
);
const CardBody = ({ children, className = "" }: { children: React.ReactNode; className?: string }) => (
  <div className={`p-4 ${className}`}>{children}</div>
);

function Table({ rows }: { rows: any[] }) {
  if (!rows?.length) return <div className="text-sm text-zinc-500">No rows.</div>;
  const cols = Object.keys(rows[0] ?? {});
  return (
    <div className="w-full overflow-auto rounded-xl border">
      <table className="w-full text-sm">
        <thead className="bg-zinc-50">
          <tr>{cols.map((c) => <th key={c} className="border-b px-3 py-2 text-left font-medium">{c}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className="even:bg-zinc-50/50">
              {cols.map((c) => (
                <td key={c} className="border-b px-3 py-2 align-top">{String(r[c])}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** ===== Five company-style cases ===== */
type CaseId =
  | "uber_overcharge"
  | "doordash_refund_abuse"
  | "airbnb_party_risk"
  | "ola_multi_accounts"
  | "meta_impersonation";

type CaseDef = {
  title: string;
  color: string; // tailwind class for a soft bg chip
  problem: string;
  schema: { name: string; cols: string[] }[];
  questions: string[];
  seedSQL: string;
  level1: string;
  level2: string;
};

const CASES: Record<CaseId, CaseDef> = {
  uber_overcharge: {
    title: "Airport overcharge when tolls included",
    color: "bg-amber-50",
    problem:
      "A rider is asked to pay more than the app fare on an airport trip. Social posts mention similar incidents. Identify over-collection when tolls are included and confirm if app payment failed while extra cash was collected.",
    schema: [
      { name: "trip_receipts", cols: ["trip_id", "rider_id", "driver_id", "city", "trip_ts", "fare_app", "tolls_included", "payment_method", "paid_amount", "status"] },
      { name: "payments", cols: ["payment_id", "trip_id", "method", "status", "amount_app", "amount_collected"] },
      { name: "driver_profiles", cols: ["driver_id", "name", "rating", "strikes"] },
      { name: "social_posts", cols: ["post_id", "platform", "author", "posted_ts", "text", "link", "city"] },
    ],
    questions: [
      "Flag trips where tolls_included = TRUE and paid_amount > fare_app (return overcharge).",
      "Join payments to bring in app payment status for suspicious trips.",
      "Total overcharge by city; rank drivers by overcharge amount.",
      "Find social posts that mention 'overcharge' or 'cash' (ILIKE).",
      "Recommend ops actions for repeat drivers with issues.",
    ],
    seedSQL: `
      DROP TABLE IF EXISTS trip_receipts; DROP TABLE IF EXISTS payments; DROP TABLE IF EXISTS driver_profiles; DROP TABLE IF EXISTS social_posts;
      CREATE TABLE trip_receipts (trip_id INTEGER, rider_id INTEGER, driver_id INTEGER, city TEXT, trip_ts TIMESTAMP, fare_app DOUBLE, tolls_included BOOLEAN, payment_method TEXT, paid_amount DOUBLE, status TEXT);
      CREATE TABLE payments (payment_id INTEGER, trip_id INTEGER, method TEXT, status TEXT, amount_app DOUBLE, amount_collected DOUBLE);
      CREATE TABLE driver_profiles (driver_id INTEGER, name TEXT, rating DOUBLE, strikes INTEGER DEFAULT 0);
      CREATE TABLE social_posts (post_id INTEGER, platform TEXT, author TEXT, posted_ts TIMESTAMP, text TEXT, link TEXT, city TEXT);
      INSERT INTO driver_profiles VALUES (9001,'Sharanappa',4.2,0),(9002,'Ankit',4.8,0);
      INSERT INTO trip_receipts VALUES
        (50001,1001,9001,'Bengaluru','2025-08-17 13:52',859.00, TRUE, 'Paytm', 1980.00, 'completed'),
        (50002,1002,9002,'Bengaluru','2025-08-16 10:12',420.00, TRUE, 'UPI',   420.00, 'completed'),
        (50003,1003,9002,'Bengaluru','2025-08-18 09:40',650.00, FALSE,'Cash',  650.00, 'completed');
      INSERT INTO payments VALUES
        (70001,50001,'Paytm','failed',859.00,1980.00),
        (70002,50002,'UPI','success',420.00,420.00),
        (70003,50003,'Cash','success',650.00,650.00);
      INSERT INTO social_posts VALUES
        (201,'linkedin','@charu','2025-08-17 14:45','Fare on app 859 but asked to pay 1980 incl tolls; harassment and unsafe.','https://example.com/post/1','Bengaluru'),
        (202,'x','@city_updates','2025-08-17 15:10','Hearing reports of airport route overcharge via cash','https://example.com/post/2','Bengaluru');
    `,
    level1: `SELECT trip_id,rider_id,driver_id,city,fare_app,paid_amount, paid_amount - fare_app AS overcharge
             FROM trip_receipts WHERE tolls_included=TRUE AND paid_amount>fare_app ORDER BY overcharge DESC;`,
    level2: `WITH suspicious AS (
               SELECT trip_id,rider_id,driver_id,city,fare_app,paid_amount, paid_amount - fare_app AS overcharge
               FROM trip_receipts WHERE tolls_included=TRUE AND paid_amount>fare_app
             )
             SELECT s.*, p.status AS app_payment_status
             FROM suspicious s LEFT JOIN payments p ON p.trip_id=s.trip_id
             ORDER BY overcharge DESC;`,
  },

  doordash_refund_abuse: {
    title: "Food delivery 'missing item' refund abuse",
    color: "bg-rose-50",
    problem:
      "Spike in 'missing item' refunds from a subset of customers. Detect repeat claimers and driver/restaurant intersections.",
    schema: [
      { name: "orders", cols: ["order_id", "customer_id", "dasher_id", "restaurant", "city", "ts", "amount"] },
      { name: "refunds", cols: ["refund_id", "order_id", "reason", "status"] },
      { name: "dashers", cols: ["dasher_id", "name", "rating"] },
    ],
    questions: [
      "Find customers with >=2 refunds for reason = 'missing_item'.",
      "Connect refund-heavy customers to common dashers or restaurants.",
      "Compute refund rate by restaurant.",
      "Rank dashers by % orders that ended in refunds.",
    ],
    seedSQL: `
      DROP TABLE IF EXISTS orders; DROP TABLE IF EXISTS refunds; DROP TABLE IF EXISTS dashers;
      CREATE TABLE orders (order_id INTEGER, customer_id INTEGER, dasher_id INTEGER, restaurant TEXT, city TEXT, ts TIMESTAMP, amount DOUBLE);
      CREATE TABLE refunds (refund_id INTEGER, order_id INTEGER, reason TEXT, status TEXT);
      CREATE TABLE dashers (dasher_id INTEGER, name TEXT, rating DOUBLE);
      INSERT INTO dashers VALUES (3001,'Priya',4.7),(3002,'Tom',4.4);
      INSERT INTO orders VALUES
        (80001,2001,3001,'SpicyBowl','Bengaluru','2025-08-10 19:40',520.0),
        (80002,2001,3002,'SpicyBowl','Bengaluru','2025-08-12 19:50',480.0),
        (80003,2002,3001,'WrapHub','Bengaluru','2025-08-13 13:10',300.0),
        (80004,2001,3001,'WrapHub','Bengaluru','2025-08-14 13:10',310.0);
      INSERT INTO refunds VALUES
        (91001,80001,'missing_item','approved'),
        (91002,80002,'missing_item','approved');
    `,
    level1: `SELECT customer_id, COUNT(*) AS refund_cnt
             FROM refunds r JOIN orders o ON o.order_id=r.order_id
             WHERE r.reason='missing_item'
             GROUP BY customer_id HAVING COUNT(*)>=2;`,
    level2: `WITH flagged AS (
               SELECT o.*, r.reason, r.status
               FROM orders o JOIN refunds r ON r.order_id=o.order_id
               WHERE r.reason='missing_item'
             )
             SELECT customer_id, dasher_id, restaurant, COUNT(*) AS cnt
             FROM flagged GROUP BY 1,2,3 ORDER BY cnt DESC;`,
  },

  airbnb_party_risk: {
    title: "Short-term rental party risk",
    color: "bg-emerald-50",
    problem:
      "Hosts report noise/party incidents on first-night bookings. Identify risk signals from booking length, new accounts, and weekend spikes.",
    schema: [
      { name: "bookings", cols: ["booking_id", "guest_id", "host_id", "nights", "start_ts", "city", "amount"] },
      { name: "guests", cols: ["guest_id", "created_ts", "reviews"] },
      { name: "incidents", cols: ["incident_id", "booking_id", "type", "reported_ts"] },
    ],
    questions: [
      "Find bookings with nights=1 on Fri/Sat.",
      "Flag guests with new accounts (age < 30 days) and no reviews.",
      "Join incidents to compute party incident rate by city.",
    ],
    seedSQL: `
      DROP TABLE IF EXISTS bookings; DROP TABLE IF EXISTS guests; DROP TABLE IF EXISTS incidents;
      CREATE TABLE bookings (booking_id INTEGER, guest_id INTEGER, host_id INTEGER, nights INTEGER, start_ts TIMESTAMP, city TEXT, amount DOUBLE);
      CREATE TABLE guests (guest_id INTEGER, created_ts TIMESTAMP, reviews INTEGER);
      CREATE TABLE incidents (incident_id INTEGER, booking_id INTEGER, type TEXT, reported_ts TIMESTAMP);
      INSERT INTO guests VALUES (6001,'2025-07-25',0),(6002,'2024-12-01',5);
      INSERT INTO bookings VALUES
        (70001,6001,8001,1,'2025-08-16 18:00','Goa',4500.0),
        (70002,6002,8002,3,'2025-08-17 15:00','Goa',9000.0);
      INSERT INTO incidents VALUES (99001,70001,'party','2025-08-17 02:00');
    `,
    level1: `SELECT booking_id,guest_id,city,nights,start_ts
             FROM bookings
             WHERE nights=1 AND strftime('%w', start_ts) IN ('5','6');`,
    level2: `SELECT b.city,
                    COUNT(i.incident_id)::INT AS party_incidents,
                    COUNT(*)::INT AS total_bookings,
                    ROUND(100.0*COUNT(i.incident_id)/COUNT(*),2) AS party_rate_pct
             FROM bookings b
             LEFT JOIN incidents i ON i.booking_id=b.booking_id
             GROUP BY b.city
             ORDER BY party_rate_pct DESC;`,
  },

  ola_multi_accounts: {
    title: "Multi-accounting on ride-hail",
    color: "bg-sky-50",
    problem:
      "Multiple rider accounts appear to share the same device and payment instrument. Identify likely linkages.",
    schema: [
      { name: "riders", cols: ["rider_id", "device_id", "payment_fingerprint", "created_ts"] },
      { name: "trips", cols: ["trip_id", "rider_id", "city", "ts", "amount"] },
    ],
    questions: [
      "Group by device_id to find devices used by multiple rider_ids.",
      "Group by payment_fingerprint to find shared instruments.",
      "Intersect results to get strongest linkages.",
    ],
    seedSQL: `
      DROP TABLE IF EXISTS riders; DROP TABLE IF EXISTS trips;
      CREATE TABLE riders (rider_id INTEGER, device_id TEXT, payment_fingerprint TEXT, created_ts TIMESTAMP);
      CREATE TABLE trips (trip_id INTEGER, rider_id INTEGER, city TEXT, ts TIMESTAMP, amount DOUBLE);
      INSERT INTO riders VALUES
        (1001,'devA','payX','2025-08-01'),
        (1002,'devA','payY','2025-08-05'),
        (1003,'devB','payX','2025-08-09');
      INSERT INTO trips VALUES
        (90001,1001,'Pune','2025-08-12 10:00',220.0),
        (90002,1002,'Pune','2025-08-13 10:00',240.0),
        (90003,1003,'Pune','2025-08-14 10:00',260.0);
    `,
    level1: `SELECT device_id, COUNT(DISTINCT rider_id) AS riders
             FROM riders GROUP BY device_id HAVING COUNT(DISTINCT rider_id)>=2;`,
    level2: `WITH by_device AS (
               SELECT device_id, LIST(DISTINCT rider_id) AS rider_list
               FROM riders GROUP BY device_id HAVING COUNT(DISTINCT rider_id)>=2
             ), by_pay AS (
               SELECT payment_fingerprint, LIST(DISTINCT rider_id) AS rider_list
               FROM riders GROUP BY payment_fingerprint HAVING COUNT(DISTINCT rider_id)>=2
             )
             SELECT 'device' AS signal, * FROM by_device
             UNION ALL
             SELECT 'payment' AS signal, * FROM by_pay;`,
  },

  meta_impersonation: {
    title: "Social impersonation cluster",
    color: "bg-violet-50",
    problem:
      "Burst of new accounts using similar display names and reusing profile links. Surface likely impersonation patterns.",
    schema: [
      { name: "profiles", cols: ["user_id", "display_name", "profile_url", "created_ts"] },
      { name: "reports", cols: ["report_id", "user_id", "reason", "ts"] },
    ],
    questions: [
      "Find accounts created in past 7 days whose display_name ILIKE '%brand%'.",
      "Detect repeated profile_url across multiple user_ids.",
      "Join reports to rank users by number of impersonation reports.",
    ],
    seedSQL: `
      DROP TABLE IF EXISTS profiles; DROP TABLE IF EXISTS reports;
      CREATE TABLE profiles (user_id INTEGER, display_name TEXT, profile_url TEXT, created_ts TIMESTAMP);
      CREATE TABLE reports (report_id INTEGER, user_id INTEGER, reason TEXT, ts TIMESTAMP);
      INSERT INTO profiles VALUES
        (1,'Brand Help','https://ex.com/h1','2025-08-18'),
        (2,'brand support','https://ex.com/h1','2025-08-18'),
        (3,'Totally Normal','https://ex.com/h3','2025-07-20');
      INSERT INTO reports VALUES
        (1,1,'impersonation','2025-08-19'),
        (2,2,'impersonation','2025-08-19');
    `,
    level1: `SELECT * FROM profiles
             WHERE created_ts >= now() - INTERVAL '7 days'
               AND display_name ILIKE '%brand%';`,
    level2: `SELECT profile_url, COUNT(DISTINCT user_id) AS users
             FROM profiles GROUP BY profile_url
             HAVING COUNT(DISTINCT user_id)>=2;`,
  },
};

/** ===== Badges (localStorage) ===== */
type LevelKey = "L1" | "L2" | "L3";
const STORE_KEY = "learning-cases";
const loadProg = () => {
  try {
    return JSON.parse(localStorage.getItem(STORE_KEY) || "{}");
  } catch {
    return {};
  }
};
const hasBadge = (id: CaseId, l: LevelKey) => Boolean(loadProg()?.[id]?.[l]);
const setBadge = (id: CaseId, l: LevelKey) => {
  const p: any = loadProg();
  p[id] = p[id] || {};
  p[id][l] = { earnedAt: new Date().toISOString() };
  localStorage.setItem(STORE_KEY, JSON.stringify(p));
};

/** ===== Component ===== */
export default function DuckDBPlayground() {
  const [db, setDb] = useState<duckdb.AsyncDuckDB | null>(null);
  const [rows, setRows] = useState<any[]>([]);
  const [msg, setMsg] = useState("");
  const [loading, setLoading] = useState(false);

  const [caseId, setCaseId] = useState<CaseId>("uber_overcharge");
  const info = CASES[caseId];

  const [tab, setTab] = useState<"overview" | "L1" | "L2" | "L3" | "resources" | "social">("overview");
  const [l1, setL1] = useState<string>(info.level1);
  const [l2, setL2] = useState<string>(info.level2);
  const [l3, setL3] = useState<string>("Ops: ...\nProduct: ...\nSupport: ...\nExecs: ...");

  // Boot the DB
  useEffect(() => {
    (async () => {
      try {
        setMsg("loading duckdb…");
        const worker = await makeModuleWorkerFromCDN(WORKER_FILE);
        const wasmUrl = await blobUrlForCDN(WASM_FILE);
        const adb = new duckdb.AsyncDuckDB(new duckdb.ConsoleLogger(), worker);
        await adb.instantiate(wasmUrl, undefined);
        setDb(adb);
        setMsg("");
      } catch (e: any) {
        console.error(e);
        setMsg("DuckDB init failed. If this persists, switch to the EH build at the top.");
      }
    })();
  }, []);

  // Seed dataset for current case
  const seed = async () => {
    if (!db) return;
    const conn = await db.connect();
    try {
      await conn.query(info.seedSQL);
    } finally {
      await conn.close();
    }
  };

  // Reseed when case changes
  useEffect(() => {
    setL1(info.level1);
    setL2(info.level2);
    setRows([]);
    setMsg("");
    if (db) seed();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [caseId, db]);

  // Run SQL
  const run = async (sql: string) => {
    if (!db) return { ok: false } as const;
    setLoading(true);
    setRows([]);
    setMsg("");
    const conn = await db.connect();
    try {
      const res = await conn.query(sql);
      const arr = res.toArray().map((r: any) => r.toJSON());
      setRows(arr);
      return { ok: true, rows: arr } as const;
    } catch (e: any) {
      setMsg(e?.message || String(e));
      return { ok: false } as const;
    } finally {
      await conn.close();
      setLoading(false);
    }
  };

  // Simple validations (can be made stricter per case)
  const validateL1 = (rs: any[]) => rs.length > 0;
  const validateL2 = async (_: string) => rows.length > 0;

  return (
    <section id="playground" className="mx-auto max-w-7xl px-6">
      <Card className="pop glow">
        <CardHeader>
          <CardTitle>
            Real-time SQL Playground <span className="ml-2 text-xs text-zinc-500">(synthetic data)</span>
          </CardTitle>
        </CardHeader>

        <CardBody className="space-y-5">
          {/* Case selector */}
          <div className="flex flex-wrap items-center gap-3">
            <div className={`rounded-xl ${info.color} px-3 py-1 text-xs font-semibold`}>Case</div>
            <select
              value={caseId}
              onChange={(e) => setCaseId(e.target.value as CaseId)}
              className="rounded-xl border bg-white px-3 py-1 text-sm"
            >
              {Object.entries(CASES).map(([id, c]) => (
                <option key={id} value={id}>
                  {c.title}
                </option>
              ))}
            </select>

            <button onClick={seed} className="ml-auto rounded-xl border px-3 py-1 text-sm">
              Reset Dataset
            </button>
            {msg && <span className="text-xs text-red-600">{msg}</span>}
          </div>

          {/* Tabs */}
          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => setTab("overview")}
              className={`rounded-xl px-3 py-1 text-sm ${tab === "overview" ? "bg-zinc-900 text-white" : "bg-zinc-100"}`}
            >
              Overview
            </button>
            <button
              onClick={() => setTab("L1")}
              className={`rounded-xl px-3 py-1 text-sm ${tab === "L1" ? "bg-zinc-900 text-white" : "bg-zinc-100"}`}
            >
              Level 1
            </button>
            <button
              onClick={() => setTab("L2")}
              className={`rounded-xl px-3 py-1 text-sm ${tab === "L2" ? "bg-zinc-900 text-white" : "bg-zinc-100"}`}
            >
              Level 2
            </button>
            <button
              onClick={() => setTab("L3")}
              className={`rounded-xl px-3 py-1 text-sm ${tab === "L3" ? "bg-zinc-900 text-white" : "bg-zinc-100"}`}
            >
              Level 3
            </button>
            <button
              onClick={() => setTab("resources")}
              className={`rounded-xl px-3 py-1 text-sm ${tab === "resources" ? "bg-emerald-700 text-white" : "bg-emerald-100 text-emerald-900"}`}
            >
              Resources
            </button>
            <button
              onClick={() => setTab("social")}
              className={`rounded-xl px-3 py-1 text-sm ${tab === "social" ? "bg-orange-600 text-white" : "bg-orange-100 text-orange-900"}`}
            >
              Social Exercise
            </button>

            <div className="ml-auto flex items-center gap-2 text-xs">
              {hasBadge(caseId, "L1") && <span className="rounded-full border px-2 py-0.5">🟢 L1</span>}
              {hasBadge(caseId, "L2") && <span className="rounded-full border px-2 py-0.5">🔵 L2</span>}
              {hasBadge(caseId, "L3") && <span className="rounded-full border px-2 py-0.5">🟣 L3</span>}
            </div>
          </div>

          {/* Overview */}
          {tab === "overview" && (
            <div className="grid gap-5 md:grid-cols-12">
              {/* Problem + Questions */}
              <div className="shine md:col-span-7 rounded-2xl border bg-zinc-50 p-4">
                <div className="mb-1 text-[12px] font-semibold uppercase tracking-wide text-zinc-500">
                  Problem Statement
                </div>
                <p className="whitespace-pre-line text-sm leading-relaxed text-zinc-700">{info.problem}</p>
                <div className="mt-3">
                  <div className="mb-1 text-[12px] font-semibold uppercase tracking-wide text-zinc-500">Questions</div>
                  <ul className="list-disc pl-5 text-sm text-zinc-700">
                    {info.questions.map((q, i) => (
                      <li key={i}>{q}</li>
                    ))}
                  </ul>
                </div>
              </div>

              {/* Dataset schema */}
              <div className="md:col-span-5 rounded-2xl border bg-white p-4">
                <div className="mb-1 text-[12px] font-semibold uppercase tracking-wide text-zinc-500">Dataset (schema)</div>
                <div className="space-y-3">
                  {info.schema.map((t) => (
                    <div key={t.name} className="rounded-xl bg-zinc-50 p-3">
                      <div className="text-sm font-semibold">{t.name}</div>
                      <div className="text-xs text-zinc-600">{t.cols.join(", ")}</div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Level 1 */}
          {tab === "L1" && (
            <div className="space-y-3">
              <p className="text-sm text-zinc-700">Write a query for Level 1 of this case.</p>
              <textarea
                value={l1}
                onChange={(e) => setL1(e.target.value)}
                spellCheck={false}
                className="h-48 w-full rounded-xl border bg-zinc-900 p-3 font-mono text-sm text-zinc-100"
              />
              <div className="flex items-center gap-3">
                <button
                  onClick={async () => {
                    const r = await run(l1);
                    if (r.ok && validateL1(r.rows || [])) setBadge(caseId, "L1");
                  }}
                  disabled={!db || loading}
                  className="rounded-xl bg-zinc-900 px-4 py-2 text-sm text-white disabled:opacity-50"
                >
                  {loading ? "Running..." : "Run & Validate L1"}
                </button>
                {msg && <span className="text-xs text-red-600">{msg}</span>}
              </div>
              <Table rows={rows} />
            </div>
          )}

          {/* Level 2 */}
          {tab === "L2" && (
            <div className="space-y-3">
              <p className="text-sm text-zinc-700">Level 2: join/aggregate to deepen the signal.</p>
              <textarea
                value={l2}
                onChange={(e) => setL2(e.target.value)}
                spellCheck={false}
                className="h-48 w-full rounded-xl border bg-zinc-900 p-3 font-mono text-sm text-zinc-100"
              />
              <div className="flex items-center gap-3">
                <button
                  onClick={async () => {
                    const r = await run(l2);
                    if (r.ok && (await validateL2(l2))) setBadge(caseId, "L2");
                  }}
                  disabled={!db || loading}
                  className="rounded-xl bg-zinc-900 px-4 py-2 text-sm text-white disabled:opacity-50"
                >
                  {loading ? "Running..." : "Run & Validate L2"}
                </button>
                {msg && <span className="text-xs text-red-600">{msg}</span>}
              </div>
              <Table rows={rows} />
            </div>
          )}

          {/* Level 3 */}
          {tab === "L3" && (
            <div className="space-y-3">
              <p className="text-sm text-zinc-700">
                ≤80 words; 4 bullets: <strong>Ops</strong>, <strong>Product</strong>, <strong>Support</strong>,{" "}
                <strong>Execs</strong>. Include an action (macro/investigate/audit/throttle).
              </p>
              <textarea
                value={l3}
                onChange={(e) => setL3(e.target.value)}
                spellCheck={false}
                className="h-40 w-full rounded-xl border bg-white p-3 font-sans text-sm text-zinc-900"
              />
              <div className="flex items-center gap-3">
                <button
                  onClick={() => {
                    const ok =
                      /Ops:|Product:|Support:|Execs:/i.test(l3) &&
                      /(macro|investigate|audit|throttle)/i.test(l3) &&
                      l3.trim().split(/\s+/).length <= 80;
                    if (ok) setBadge(caseId, "L3");
                    else setMsg("Need stakeholder labels + one action word and ≤80 words.");
                  }}
                  className="rounded-xl bg-zinc-900 px-4 py-2 text-sm text-white"
                >
                  Validate L3
                </button>
                {msg && <span className="text-xs text-red-600">{msg}</span>}
              </div>
            </div>
          )}

          {/* Resources */}
          {tab === "resources" && (
            <div className="grid gap-4 md:grid-cols-2">
              <a
                className="shine pop rounded-2xl border bg-white p-5 shadow-sm"
                href="https://leetcode.com/problemset/database/"
                target="_blank"
                rel="noreferrer"
              >
                <div className="text-lg font-semibold">LeetCode — SQL</div>
                <p className="mt-1 text-sm text-zinc-600">
                  Practice SELECT, JOIN, GROUP BY, HAVING, windows… then try variants in this playground.
                </p>
              </a>
              <div className="shine pop rounded-2xl border bg-white p-5 shadow-sm">
                <div className="text-lg font-semibold">ChatGPT — “QueryGPT” prompts</div>
                <ul className="mt-2 list-disc pl-5 text-sm text-zinc-700">
                  <li>“Act as a senior analyst. Review this SQL for correctness + performance…”</li>
                  <li>“Give 3 alternative solutions with pros/cons…”</li>
                  <li>“Rewrite findings into 4 bullets (Ops/Product/Support/Execs) with owners + next step.”</li>
                  <li>“Generate edge cases to test my query.”</li>
                </ul>
              </div>
            </div>
          )}

          {/* Social Exercise */}
          {tab === "social" && (
            <div className="rounded-2xl border bg-white p-6 space-y-4">
              <h3 className="text-lg font-semibold text-orange-600">Social Media Investigation</h3>
              <p className="text-sm text-zinc-700 leading-relaxed">
                Many Trust &amp; Safety signals first appear on social media before they’re reflected in platform data.
                This exercise asks you to search real platforms for issues, then simulate how you’d investigate them with SQL.
              </p>

              <ol className="list-decimal pl-6 space-y-2 text-sm text-zinc-700">
                <li>
                  Go to <span className="font-mono">X (Twitter)</span>, <span className="font-mono">Linkedin</span>, or{" "}
                  <span className="font-mono">Facebook</span>.
                </li>
                <li>
                  Search for keywords related to this case (e.g. <em>"{info.title}"</em> or specific terms like “overcharge” /
                  “missing item” / “party incident” / “multi account” / “impersonation”).
                </li>
                <li>Pick one public post that describes an incident or complaint.</li>
                <li>
                  Break down the clues:
                  <ul className="list-disc pl-6">
                    <li>Which entity is mentioned? (driver, restaurant, guest, device, user, city)</li>
                    <li>Which table/column could hold that clue?</li>
                    <li>What join/filters would link it to this dataset?</li>
                  </ul>
                </li>
                <li>Write a query (Level 1 or 2 style) that could surface similar issues at scale.</li>
              </ol>

              <p className="text-xs text-zinc-500">
                ⚠️ Use public posts only. Do not copy PII. All data in this playground is synthetic; this step is for practice
                mapping <em>unstructured → structured</em> signals.
              </p>
            </div>
          )}

          <p className="text-xs text-zinc-500">All data is synthetic. Public posts are inspiration only.</p>
        </CardBody>
      </Card>
    </section>
  );
}
