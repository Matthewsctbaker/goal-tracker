const { useState, useEffect, useMemo, useRef } = React;

const MONTHS = ["", "Jan", "Feb", "Mar", "Apr", "May", "Jun",
                "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const STATUSES = [
  { id: "done", label: "Done", icon: "✓" },
  { id: "active", label: "Active", icon: "◐" },
  { id: "planned", label: "Planned", icon: "○" },
  { id: "missed", label: "Missed", icon: "✕" },
];
const STORE_KEY = "goals-app-v1";

// ---------- Firebase (optional — active only when configured) ----------
const CFG = (typeof window !== "undefined" && window.FIREBASE_CONFIG) || null;
const USE_FB = !!(CFG && typeof firebase !== "undefined");
let fbAuth = null, fbDb = null;
if (USE_FB) {
  firebase.initializeApp(CFG);
  fbAuth = firebase.auth();
  fbDb = firebase.firestore();
}
const goalsDoc = () => fbDb.collection("trackers").doc("main");

// ---------- local cache ----------
// The synced document is { goals: [...], whoami: {...}, whywork: {...}, quotes: {...} }.
function loadLocalDoc() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (raw) {
      const s = JSON.parse(raw);
      return { goals: Array.isArray(s.goals) ? s.goals : window.SEED_GOALS.slice(),
               whoami: s.whoami || {}, whywork: s.whywork || {}, quotes: s.quotes || {}, retro: s.retro || {}, books: s.books || {}, plan: s.plan || {} };
    }
  } catch (e) { /* ignore */ }
  return { goals: window.SEED_GOALS.slice(), whoami: {}, whywork: {}, quotes: {}, retro: {}, books: {}, plan: {} };
}
function saveLocalDoc(data) {
  try { localStorage.setItem(STORE_KEY, JSON.stringify({ goals: data.goals, whoami: data.whoami, whywork: data.whywork, quotes: data.quotes, retro: data.retro, books: data.books, plan: data.plan, seedVersion: window.SEED_VERSION })); }
  catch (e) { /* ignore */ }
}

// ---------- store: Firestore when signed in, else localStorage ----------
function useCloudDoc(user) {
  const [data, setData] = useState(() => (USE_FB ? { goals: [], whoami: {}, whywork: {}, quotes: {}, retro: {}, books: {}, plan: {} } : loadLocalDoc()));
  const [sync, setSync] = useState(USE_FB ? "loading" : "local"); // loading|synced|saving|offline|local
  const skipWrite = useRef(false);
  const ready = useRef(false);

  // subscribe to the cloud document
  useEffect(() => {
    if (!USE_FB || !user) return;
    ready.current = false;
    setSync("loading");
    const unsub = goalsDoc().onSnapshot(
      (snap) => {
        if (snap.exists) {
          const d = snap.data();
          skipWrite.current = true;
          setData({ goals: d.goals || [], whoami: d.whoami || {}, whywork: d.whywork || {}, quotes: d.quotes || {}, retro: d.retro || {}, books: d.books || {}, plan: d.plan || {} });
          ready.current = true;
          setSync("synced");
        } else {
          goalsDoc().set({ goals: loadLocalDoc().goals, whoami: {}, whywork: {}, quotes: {}, retro: {}, books: {}, plan: {}, updatedAt: Date.now() });
        }
      },
      () => setSync("offline")
    );
    return unsub;
  }, [user]);

  // write local changes back to the cloud (debounced), and always cache locally
  useEffect(() => {
    saveLocalDoc(data);
    if (!USE_FB || !user) return;
    if (skipWrite.current) { skipWrite.current = false; return; }
    if (!ready.current) return;
    setSync("saving");
    const t = setTimeout(() => {
      goalsDoc().set({ goals: data.goals, whoami: data.whoami, whywork: data.whywork, quotes: data.quotes || {}, retro: data.retro || {}, books: data.books || {}, plan: data.plan || {}, updatedAt: Date.now() })
        .then(() => setSync("synced"))
        .catch(() => setSync("offline"));
    }, 400);
    return () => clearTimeout(t);
  }, [data, user]);

  return [data, setData, sync];
}

const horizonOf = (g) => g.horizon || "12m";

function App({ user, onSignOut }) {
  const cats = window.SEED_CATEGORIES;
  const people = window.SEED_PEOPLE;

  const [data, setData, sync] = useCloudDoc(user);
  const goals = data.goals;
  function setGoals(updater) {
    setData((d) => ({ ...d, goals: typeof updater === "function" ? updater(d.goals) : updater }));
  }

  const [person, setPerson] = useState("matthew");
  // People who get every tab (goals, plan, review, My Why, My Passion, Quotes, Books).
  const fullTabs = !!(people.find((p) => p.id === person) || {}).fullTabs;
  // Kids get age-appropriate questionnaires and no My Passion tab.
  const kid = !!(people.find((p) => p.id === person) || {}).kid;
  const [section, setSection] = useState("12m"); // 12m | 5y | whoami (Matthew only)
  const [catFilter, setCatFilter] = useState("all");
  const [editing, setEditing] = useState(null);
  const [importing, setImporting] = useState(false);

  // Sub-tabs are Matthew-only; force the goals view for anyone else.
  useEffect(() => { if ((!fullTabs && section !== "12m") || (kid && section === "work")) setSection("12m"); }, [person]);
  const goalSection = section === "5y" ? "5y" : "12m";
  // 5-year goals are yearly → timeline is category × year (all years at once);
  // twelve-month goals are monthly → timeline is category × month (per year).
  const timelineMode = goalSection === "5y" ? "year" : "month";

  const years = useMemo(() => {
    const s = new Set(goals.filter((x) => horizonOf(x) === goalSection).map((x) => x.year || window.SEED_YEAR));
    if (!s.size) s.add(window.SEED_YEAR);
    return Array.from(s).sort((a, b) => a - b);
  }, [goals, goalSection]);
  const [year, setYear] = useState(() => Math.max.apply(null, years));
  useEffect(() => {
    if (!years.includes(year)) setYear(Math.max.apply(null, years));
  }, [years]); // keep selected year valid as data / section loads

  const mine = useMemo(
    () => goals.filter((x) => x.person === person && horizonOf(x) === goalSection
      && (timelineMode === "year" || (x.year || window.SEED_YEAR) === year)),
    [goals, person, year, goalSection, timelineMode]
  );
  const presentCats = useMemo(
    () => cats.filter((c) => mine.some((x) => x.category === c.id)),
    [cats, mine]
  );
  useEffect(() => { setCatFilter("all"); }, [person, year]);

  const visible = useMemo(
    () => (catFilter === "all" ? mine : mine.filter((x) => x.category === catFilter)),
    [mine, catFilter]
  );

  const counts = useMemo(() => {
    const c = { done: 0, missed: 0, planned: 0, active: 0, total: mine.length };
    mine.forEach((x) => { c[x.status] = (c[x.status] || 0) + 1; });
    return c;
  }, [mine]);
  const pctDone = counts.total ? Math.round((counts.done / counts.total) * 100) : 0;

  function setStatus(id, status) {
    setGoals((gs) => gs.map((x) => {
      if (x.id !== id) return x;
      let progress = x.progress || 0;
      if (x.target > 0) { if (status === "done") progress = x.target; else if (status === "planned") progress = 0; }
      return { ...x, status, progress };
    }));
  }
  function setProgress(id, next) {
    setGoals((gs) => gs.map((x) => {
      if (x.id !== id) return x;
      const target = x.target || 0;
      const progress = Math.max(0, Math.min(target, next));
      let status = x.status;
      if (target > 0) {
        if (progress >= target) status = "done";
        else if (progress > 0) status = "active";
        else if (status === "done" || status === "active") status = "planned";
      }
      return { ...x, progress, status };
    }));
  }
  // Bulk import: append pasted goals to the current person + section, skipping any
  // that already exist (same year, category and title), so re-importing is safe.
  function importGoals(list) {
    const key = (g) => [g.person, horizonOf(g), g.year || window.SEED_YEAR, g.category,
      String(g.title).trim().toLowerCase()].join("|");
    const have = new Set(goals.map(key));
    const stamp = Date.now();
    const add = [];
    list.forEach((g, i) => {
      const target = Math.max(0, Number(g.target) || 0);
      const goal = {
        person, horizon: goalSection, category: g.category, title: String(g.title).trim(),
        note: g.note || "", year: Number(g.year) || year,
        month: goalSection === "5y" ? 0 : (Number(g.month) || 1),
        status: g.status || "planned", target, progress: 0,
        id: "g-" + stamp + "-" + i + "-" + Math.floor(Math.random() * 1e4),
      };
      if (!have.has(key(goal))) { have.add(key(goal)); add.push(goal); }
    });
    if (add.length) setGoals((gs) => [...gs, ...add]);
    return { added: add.length, skipped: list.length - add.length };
  }
  function removeGoal(id) { setGoals((gs) => gs.filter((x) => x.id !== id)); }
  function saveGoal(data) {
    const target = data.target || 0;
    const clean = { ...data, target, progress: target > 0 ? Math.max(0, Math.min(target, data.progress || 0)) : 0 };
    if (clean.id) setGoals((gs) => gs.map((x) => (x.id === clean.id ? { ...x, ...clean } : x)));
    else setGoals((gs) => [...gs, { ...clean, id: "g-" + Date.now() + "-" + Math.floor(Math.random() * 1e4) }]);
    setEditing(null);
  }

  const catById = (id) => cats.find((c) => c.id === id);
  const personCount = (pid) =>
    goals.filter((x) => x.person === pid && horizonOf(x) === "12m" && (x.year || window.SEED_YEAR) === year).length;

  // Who-am-I answers are keyed per section (q1..q9 + notes). Legacy single-string
  // values are migrated into the "notes" field on first edit.
  const rawWa = data.whoami && data.whoami[person];
  const answers = rawWa && typeof rawWa === "object" ? rawWa : (typeof rawWa === "string" ? { notes: rawWa } : {});
  const setWhoamiField = (key, value) => setData((d) => {
    const cur = d.whoami || {};
    const ex = cur[person] && typeof cur[person] === "object" ? cur[person]
      : (typeof cur[person] === "string" ? { notes: cur[person] } : {});
    return { ...d, whoami: { ...cur, [person]: { ...ex, [key]: value } } };
  });

  const workAnswers = (data.whywork && data.whywork[person]) || {};
  const setWorkField = (key, value) => setData((d) => {
    const cur = d.whywork || {};
    const ex = (cur[person] && typeof cur[person] === "object") ? cur[person] : {};
    return { ...d, whywork: { ...cur, [person]: { ...ex, [key]: value } } };
  });

  // Year-in-review answers: retro[person][year] = { s1_q0: "...", ... }.
  const [view12, setView12] = useState("goals"); // goals | plan | review (Twelve Month Goals, full-tab people only)
  useEffect(() => { if (!fullTabs) setView12("goals"); }, [person]);
  const retroAnswers = (data.retro && data.retro[person] && data.retro[person][year]) || {};
  const setRetroField = (key, value) => setData((d) => {
    const cur = d.retro || {};
    const mineR = (cur[person] && typeof cur[person] === "object") ? cur[person] : {};
    const yr = (mineR[year] && typeof mineR[year] === "object") ? mineR[year] : {};
    return { ...d, retro: { ...cur, [person]: { ...mineR, [year]: { ...yr, [key]: value } } } };
  });

  // Goal plan per person per year: plan[person][year] = { answers: {...}, goals: [...], updatedAt }.
  const myPlan = (data.plan && data.plan[person] && data.plan[person][year]) || {};
  const setMyPlan = (updater) => setData((d) => {
    const cur = d.plan || {};
    const mineP = (cur[person] && typeof cur[person] === "object") ? cur[person] : {};
    const yr = (mineP[year] && typeof mineP[year] === "object") ? mineP[year] : {};
    return { ...d, plan: { ...cur, [person]: { ...mineP, [year]: { ...updater(yr), updatedAt: Date.now() } } } };
  });
  const setMyRewards = (fn) => setMyPlan((p) => ({ ...p, rewards: fn(p.rewards || {}) }));
  const prevReview = (data.retro && data.retro[person] && data.retro[person][year - 1]) || {};
  const prevGoals = goals.filter((x) => x.person === person && horizonOf(x) === "12m" && (x.year || window.SEED_YEAR) === year - 1);
  const openPrevReview = years.includes(year - 1) ? () => { setYear(year - 1); setView12("review"); window.scrollTo({ top: 0, behavior: "smooth" }); } : null;

  const myBooks = (data.books && Array.isArray(data.books[person])) ? data.books[person] : [];
  const setMyBooks = (updater) => setData((d) => {
    const cur = d.books || {};
    const list = Array.isArray(cur[person]) ? cur[person] : [];
    return { ...d, books: { ...cur, [person]: updater(list) } };
  });
  const myQuotes = (data.quotes && Array.isArray(data.quotes[person])) ? data.quotes[person] : [];
  const setMyQuotes = (updater) => setData((d) => {
    const cur = d.quotes || {};
    const list = Array.isArray(cur[person]) ? cur[person] : [];
    return { ...d, quotes: { ...cur, [person]: updater(list) } };
  });

  const SUBTABS = [
    { id: "12m", label: "Twelve Month Goals" },
    { id: "5y", label: "Five Year Goals" },
    { id: "whoami", label: "My Why" },
    { id: "work", label: "My Passion" },
    { id: "quotes", label: "Quotes" },
    { id: "books", label: "Books" },
  ].filter((t) => !(kid && t.id === "work"));

  return (
    <div>
      <header className="app-head">
        <div className="head-row">
          <h1 className="app-title">🎯 <span className="accent">Goal Tracker</span></h1>
          <div className="people">
            {people.map((p) => (
              <button key={p.id} className={"person-tab" + (person === p.id ? " active" : "")}
                data-p={p.id} onClick={() => setPerson(p.id)}>
                <span className="emoji">{p.emoji}</span>{p.name}
                <span className="count">{personCount(p.id)}</span>
              </button>
            ))}
          </div>
          <span className="spacer" />
          {section === "12m" && (
            <div className="seg year-seg">
              {years.map((y) => (
                <button key={y} className={year === y ? "active" : ""} onClick={() => setYear(y)}>{y}</button>
              ))}
            </div>
          )}
        </div>
        <div className="sub-row">
          <p className="app-sub">Goals, plans and reflections for Matthew, Violette and Della.</p>
          <SyncBadge sync={sync} user={user} onSignOut={onSignOut} />
        </div>
      </header>

      {fullTabs && (
        <div className="subtabs">
          {SUBTABS.map((t) => (
            <button key={t.id} className={"subtab" + (section === t.id ? " active" : "")}
              onClick={() => setSection(t.id)}>{t.label}</button>
          ))}
        </div>
      )}

      {section === "whoami" ? (
        <WhoAmI content={kid ? window.KIDS_LIFE_CONTENT : window.LIFE_CONTENT} legacy={kid ? null : window.OS_CONTENT} answers={answers} onChange={setWhoamiField}
          name={people.find((p) => p.id === person).name} />
      ) : section === "work" ? (
        <WhyIWork content={person === "matthew" ? window.WORK_CONTENT : genericWork()}
          answers={workAnswers} onChange={setWorkField} />
      ) : section === "quotes" ? (
        <Quotes quotes={myQuotes} setQuotes={setMyQuotes} />
      ) : section === "books" ? (
        <Books books={myBooks} setBooks={setMyBooks} />
      ) : section === "12m" && fullTabs && view12 === "plan" ? (
        <React.Fragment>
          <YearViews year={year} view={view12} setView={setView12} />
          <PlanView year={year} cats={cats} kid={kid} plan={myPlan} setPlan={setMyPlan} prevReview={prevReview}
            prevGoals={prevGoals} openPrevReview={openPrevReview} onAddGoals={importGoals} existing={mine}
            rewardsCard={<Rewards year={year} cats={cats} goals={mine} rewards={myPlan.rewards || {}} setRewards={setMyRewards} editable />} />
        </React.Fragment>
      ) : section === "12m" && fullTabs && view12 === "review" ? (
        <React.Fragment>
          <YearViews year={year} view={view12} setView={setView12} />
          <WhyIWork content={(kid ? window.KIDS_RETRO_CONTENT : window.RETRO_CONTENT)(year, cats)} answers={retroAnswers} onChange={setRetroField}
            top={<YearGlance year={year} goals={mine} cats={cats} />} />
        </React.Fragment>
      ) : (
      <React.Fragment>
      {section === "12m" && fullTabs ? <YearViews year={year} view={view12} setView={setView12} /> : null}
      {section === "12m" && fullTabs ? (
        <Rewards year={year} cats={cats} goals={mine} rewards={myPlan.rewards || {}} setRewards={setMyRewards}
          onSetUp={() => { setView12("plan"); setTimeout(() => { const el = document.getElementById("plan-rewards"); if (el) el.scrollIntoView({ behavior: "smooth" }); }, 50); }} />
      ) : null}
      <div className="summary">
        <div className="stat">
          <div className="k">Completion</div>
          <div className="v">{pctDone}%</div>
          <div className="bar"><i style={{ width: pctDone + "%", background: "var(--done)" }} /></div>
        </div>
        <div className="stat"><div className="k">Done</div><div className="v" style={{ color: "var(--done)" }}>{counts.done}</div></div>
        <div className="stat"><div className="k">Missed</div><div className="v" style={{ color: "var(--missed)" }}>{counts.missed}</div></div>
        <div className="stat"><div className="k">Open</div><div className="v" style={{ color: "var(--active)" }}>{counts.active + counts.planned}</div></div>
      </div>

      <div className="toolbar">
        <button className={"chip" + (catFilter === "all" ? " active" : "")} onClick={() => setCatFilter("all")}>All</button>
        {presentCats.map((c) => (
          <button key={c.id} className={"chip" + (catFilter === c.id ? " active" : "")} onClick={() => setCatFilter(c.id)}>
            <span className="dot" style={{ background: c.color }} />{c.name}
          </button>
        ))}
        <span className="spacer" />
        <button className="btn-import" onClick={() => setImporting(true)}>Import</button>
        <button className="btn-add" onClick={() => setEditing({ person, category: catFilter === "all" ? "personal" : catFilter, month: timelineMode === "year" ? 0 : 1, status: "planned", title: "", note: "", year, target: 0, progress: 0, horizon: goalSection })}>+ Add goal</button>
      </div>

      {sync === "loading" ? (
        <div className="empty"><div className="big">☁️</div><div>Loading your goals…</div></div>
      ) : visible.length === 0 ? (
        <div className="empty">
          <div className="big">🌱</div>
          <div><strong>No goals yet</strong></div>
          <div>Add your first {section === "5y" ? "five-year" : ""} goal to get started.</div>
        </div>
      ) : (
        <TimelineView cats={cats} visible={visible} mode={timelineMode} onEdit={setEditing} />
      )}
      </React.Fragment>
      )}

      {editing && (
        <GoalModal goal={editing} cats={cats} people={people}
          onSave={saveGoal} onDelete={removeGoal} onCancel={() => setEditing(null)} />
      )}

      {importing && (
        <ImportModal cats={cats} horizon={goalSection}
          personName={people.find((p) => p.id === person).name}
          onImport={importGoals} onClose={() => setImporting(false)} />
      )}

      <p className="footnote">
        {USE_FB ? "Synced to your private cloud — open it on any device signed in as you." :
          "Saved in this browser."} Tap the status buttons to update a goal, or use the − / + steppers
        on goals that track a count.
      </p>
    </div>
  );
}

function SyncBadge({ sync, user, onSignOut }) {
  const map = {
    synced: { t: "Synced", c: "var(--done)" },
    saving: { t: "Saving…", c: "var(--active)" },
    loading: { t: "Loading…", c: "var(--muted)" },
    offline: { t: "Offline", c: "var(--missed)" },
    local: { t: "Local only", c: "var(--muted)" },
  };
  const s = map[sync] || map.local;
  return (
    <div className="sync">
      <span className="sync-dot" style={{ background: s.c }} />
      <span className="sync-t">{s.t}</span>
      {user && !user.local ? (
        <button className="signout" title={user.email} onClick={onSignOut}>Sign out</button>
      ) : null}
    </div>
  );
}

function BoardView({ cats, catFilter, visible, setStatus, setProgress, onEdit, onDelete }) {
  const shown = catFilter === "all" ? cats : cats.filter((c) => c.id === catFilter);
  return (
    <div>
      {shown.map((c) => {
        const items = visible.filter((x) => x.category === c.id).sort((a, b) => a.month - b.month);
        if (items.length === 0) return null;
        const done = items.filter((x) => x.status === "done").length;
        return (
          <section className="cat-group" key={c.id}>
            <div className="cat-head">
              <span className="swatch" style={{ background: c.color }} />
              <h2>{c.name}</h2>
              <span className="frac">{done}/{items.length}</span>
            </div>
            <div className="goal-grid">
              {items.map((goal) => (
                <GoalCard key={goal.id} goal={goal} color={c.color}
                  setStatus={setStatus} setProgress={setProgress} onEdit={onEdit} onDelete={onDelete} />
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}

function GoalCard({ goal, color, setStatus, setProgress, onEdit, onDelete }) {
  const target = goal.target || 0;
  const progress = goal.progress || 0;
  const pct = target > 0 ? Math.round((progress / target) * 100) : 0;
  return (
    <div className={"goal " + goal.status} style={{ borderLeftColor: color }}>
      <div className="top">
        <div className="title">{goal.title}</div>
        <div className="actions">
          <button className="icon-btn" title="Edit" onClick={() => onEdit(goal)}>✎</button>
          <button className="icon-btn" title="Delete" onClick={() => { if (confirm("Delete this goal?")) onDelete(goal.id); }}>🗑</button>
        </div>
      </div>
      {goal.note ? <div className="note">{goal.note}</div> : null}
      {target > 0 && (
        <div className="counter">
          <button className="step" title="−1" onClick={() => setProgress(goal.id, progress - 1)}>−</button>
          <div className="count-mid">
            <div className="count-num">{progress} / {target}</div>
            <div className="count-bar"><i style={{ width: pct + "%", background: color }} /></div>
          </div>
          <button className="step" title="+1" onClick={() => setProgress(goal.id, progress + 1)}>+</button>
        </div>
      )}
      <div className="row">
        <span className="month">{MONTHS[goal.month]}</span>
        <span className={"badge " + goal.status}>{goal.status}</span>
      </div>
      <div className="status-pick">
        {STATUSES.map((s) => (
          <button key={s.id} data-s={s.id} title={s.label}
            className={goal.status === s.id ? "on" : ""}
            onClick={() => setStatus(goal.id, s.id)}>{s.icon}</button>
        ))}
      </div>
    </div>
  );
}

function TimelineView({ cats, visible, mode, onEdit }) {
  const rows = cats.filter((c) => visible.some((x) => x.category === c.id));
  if (rows.length === 0) return null;

  let cols;
  if (mode === "year") {
    const ys = Array.from(new Set(visible.map((x) => x.year || window.SEED_YEAR))).sort((a, b) => a - b);
    cols = ys.map((y) => ({ key: "y" + y, label: String(y), match: (x) => (x.year || window.SEED_YEAR) === y }));
  } else {
    cols = MONTHS.slice(1).map((m, i) => ({ key: m, label: m, match: (x) => x.month === i + 1 }));
  }
  const minWidth = 170 + cols.length * 110;

  return (
    <div className="tl-wrap">
      <div className="tl-grid"
        style={{ gridTemplateColumns: "170px repeat(" + cols.length + ", minmax(110px, 1fr))", minWidth: minWidth + "px" }}>
        <div className="tl-corner" />
        {cols.map((col) => <div key={col.key} className="tl-col-head">{col.label}</div>)}
        {rows.map((c) => (
          <React.Fragment key={c.id}>
            <div className="tl-row-head" style={{ borderLeftColor: c.color }}>
              <span className="swatch" style={{ background: c.color }} />
              <span>{c.name}</span>
            </div>
            {cols.map((col) => {
              const items = visible.filter((x) => x.category === c.id && col.match(x));
              return (
                <div className="tl-cell" key={col.key}>
                  {items.map((x) => (
                    <button key={x.id} className={"tl-chip " + x.status} style={{ borderLeftColor: c.color }}
                      title={c.name + " · " + x.status + " — click to edit"}
                      onClick={() => onEdit(x)}>{x.title}</button>
                  ))}
                </div>
              );
            })}
          </React.Fragment>
        ))}
      </div>
    </div>
  );
}

function GoalModal({ goal, cats, people, onSave, onDelete, onCancel }) {
  const [form, setForm] = useState({ ...goal });
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));
  const isNew = !goal.id;
  return (
    <div className="overlay" onClick={onCancel}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <h3>{isNew ? "Add goal" : "Edit goal"}</h3>
        <div className="field">
          <label>Goal</label>
          <input autoFocus value={form.title} placeholder="e.g. 3 x Bubba Bushwalks"
            onChange={(e) => set("title", e.target.value)} />
        </div>
        <div className="field">
          <label>Person</label>
          <select value={form.person} onChange={(e) => set("person", e.target.value)}>
            {people.map((p) => <option key={p.id} value={p.id}>{p.emoji} {p.name}</option>)}
          </select>
        </div>
        <div style={{ display: "flex", gap: 10 }}>
          <div className="field" style={{ flex: 1 }}>
            <label>Category</label>
            <select value={form.category} onChange={(e) => set("category", e.target.value)}>
              {cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
          <div className="field" style={{ width: 90 }}>
            <label>Month</label>
            <select value={form.month} onChange={(e) => set("month", Number(e.target.value))}>
              {MONTHS.slice(1).map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
            </select>
          </div>
          <div className="field" style={{ width: 84 }}>
            <label>Year</label>
            <input type="number" value={form.year} onChange={(e) => set("year", Number(e.target.value))} />
          </div>
        </div>
        <div style={{ display: "flex", gap: 10 }}>
          <div className="field" style={{ flex: 1 }}>
            <label>Status</label>
            <select value={form.status} onChange={(e) => set("status", e.target.value)}>
              {STATUSES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
            </select>
          </div>
          <div className="field" style={{ width: 130 }}>
            <label>Target count</label>
            <input type="number" min="0" value={form.target || 0}
              onChange={(e) => set("target", Math.max(0, Number(e.target.value)))} />
          </div>
        </div>
        {form.target > 0 && (
          <div className="field">
            <label>Progress (of {form.target})</label>
            <input type="number" min="0" max={form.target} value={form.progress || 0}
              onChange={(e) => set("progress", Math.max(0, Math.min(form.target, Number(e.target.value))))} />
          </div>
        )}
        <div className="field">
          <label>Note (optional)</label>
          <textarea value={form.note} onChange={(e) => set("note", e.target.value)} placeholder="Any detail or target…" />
        </div>
        <div className="modal-actions">
          {!isNew && (
            <button className="danger"
              onClick={() => { if (confirm("Delete this goal?")) { onDelete(goal.id); onCancel(); } }}>Delete</button>
          )}
          <span className="spacer" />
          <button onClick={onCancel}>Cancel</button>
          <button className="primary" disabled={!form.title.trim()}
            onClick={() => onSave({ ...form, title: form.title.trim() })}>
            {isNew ? "Add" : "Save"}
          </button>
        </div>
      </div>
    </div>
  );
}

// Paste a JSON array of goals, e.g.
//   [{"year":2027,"category":"personal","title":"Go to Japan"},
//    {"year":2027,"category":"personal","title":"Read 12 Books","target":12}]
// Optional fields: note, target, status, month (12-month goals only).
function ImportModal({ cats, horizon, personName, onImport, onClose }) {
  const [text, setText] = useState("");
  const [result, setResult] = useState(null);
  const catIds = cats.map((c) => c.id);

  let list = null, error = "";
  if (text.trim()) {
    try {
      const v = JSON.parse(text);
      if (!Array.isArray(v)) error = "Expected a list: [ {...}, {...} ]";
      else {
        const bad = v.findIndex((g) => !g || !String(g.title || "").trim() || !catIds.includes(g.category));
        if (bad >= 0) error = "Goal #" + (bad + 1) + " needs a title and a category (" + catIds.join(", ") + ").";
        else list = v;
      }
    } catch (e) { error = "That isn't valid JSON — check for a missing comma or quote."; }
  }

  return (
    <div className="overlay" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <h3>Import {horizon === "5y" ? "five-year" : "twelve-month"} goals for {personName}</h3>
        {result ? (
          <p>Added {result.added} goal{result.added === 1 ? "" : "s"}
            {result.skipped ? " (" + result.skipped + " already existed and were skipped)" : ""}.</p>
        ) : (
          <div className="field">
            <label>Paste goals (JSON list)</label>
            <textarea className="import-text" value={text} onChange={(e) => setText(e.target.value)}
              placeholder='[{"year": 2027, "category": "personal", "title": "Go to Japan"}]' />
            {error && <div className="import-err">{error}</div>}
            {list && <div className="import-ok">Ready to import {list.length} goal{list.length === 1 ? "" : "s"}.</div>}
          </div>
        )}
        <div className="modal-actions">
          <span className="spacer" />
          <button onClick={onClose}>{result ? "Close" : "Cancel"}</button>
          {!result && (
            <button className="primary" disabled={!list} onClick={() => setResult(onImport(list))}>Import</button>
          )}
        </div>
      </div>
    </div>
  );
}

// "Who am I?": the life-story questionnaire (same layout as Why I work; answers are
// stored under "l_" keys), plus any answers saved against the previous Personal
// Operating System questions, kept in a collapsible panel so nothing is lost.
function WhoAmI({ content, legacy, answers, onChange, name }) {
  return (
    <React.Fragment>
      <WhyIWork content={content} answers={answers} onChange={onChange} prefix="l_" />
      <LegacyWhoAmI content={legacy} answers={answers} onChange={onChange} name={name} />
    </React.Fragment>
  );
}

function LegacyWhoAmI({ content, answers, onChange, name }) {
  if (!content) return null;
  const items = [];
  content.layers.forEach((layer) => layer.sections.forEach((s) => {
    items.push({ key: "q" + s.n, label: s.n + ". " + s.title + " — " + s.question });
    s.questions.forEach((q, i) => { if (!(s.dropFirst && i === 0)) items.push({ key: "s" + s.n + "_q" + i, label: s.n + ". " + q }); });
  }));
  items.push({ key: "notes", label: "Anything else" });
  const filled = items.filter((it) => String(answers[it.key] || "").trim());
  if (!filled.length) return null;
  return (
    <details className="whoami legacy-answers">
      <summary>{name}'s earlier answers ({filled.length}), from the previous “Personal Operating System” questions</summary>
      <p className="legacy-note">Kept so nothing is lost. Copy anything useful into the new sections above; edits here still save.</p>
      {filled.map((it) => (
        <div className="ww-sub" key={it.key}>
          <label className="ww-sub-label">{it.label}</label>
          <textarea className="wa-input ww-input" value={answers[it.key] || ""}
            onChange={(e) => onChange(it.key, e.target.value)} />
        </div>
      ))}
    </details>
  );
}

// A summary card built from the person's own answers (nothing personal lives in the repo).
// cfg.blocks: [{ key, label, empty, style: "chips" | "quote" | "list" | "text" }]; cfg.extras: [{ key, label }].
function LiveSummary({ cfg, answers, prefix }) {
  const get = (k) => String(answers[prefix + k] || "").trim();
  const items = (t, sep) => t.split(sep).map((v) => v.replace(/^\s*(\d+[.)]|[-•*])\s*/, "").trim()).filter(Boolean);
  const extras = (cfg.extras || []).map((x) => ({ ...x, text: get(x.key) })).filter((x) => x.text);
  const block = (b) => {
    const t = get(b.key);
    let body;
    if (!t) body = <p className="ls-empty">{b.empty}</p>;
    else if (b.style === "chips") body = <div className="ls-values">{items(t, /[\n,;]+/).map((v, i) => <span className="ls-value" key={i}>{v}</span>)}</div>;
    else if (b.style === "list") body = <ol className="ls-list">{items(t, /\n+/).map((v, i) => <li key={i}>{v}</li>)}</ol>;
    else if (b.style === "quote") body = <div className="ls-quote">“{t}”</div>;
    else body = <p className="ls-text">{t}</p>;
    return <div className="ls-block" key={b.key}><div className="ls-label">{b.label}</div>{body}</div>;
  };
  return (
    <section className="ww-summary live-summary">
      <h3>{cfg.title}</h3>
      <p className="ww-summary-intro">{cfg.intro}</p>
      {cfg.blocks.map(block)}
      {extras.length ? (
        <ul className="ww-summary-list ls-extras">
          {extras.map((x) => <li key={x.key}><strong>{x.label}</strong> — {x.text}</li>)}
        </ul>
      ) : null}
    </section>
  );
}

// Goals | Plan | Year-in-review switch under the Twelve Month Goals for the selected year.
function YearViews({ year, view, setView }) {
  return (
    <div className="year-views">
      <button className={view === "goals" ? "active" : ""} onClick={() => setView("goals")}>{year} Goals</button>
      <button className={view === "plan" ? "active" : ""} onClick={() => setView("plan")}>Plan {year}</button>
      <button className={view === "review" ? "active" : ""} onClick={() => setView("review")}>{year} in Review</button>
    </div>
  );
}

// Scoreboard of the year's goals by pillar, shown at the top of the review.
function YearGlance({ year, goals, cats }) {
  const rows = cats.map((c) => {
    const g = goals.filter((x) => x.category === c.id);
    return { c, total: g.length, done: g.filter((x) => x.status === "done").length,
      missed: g.filter((x) => x.status === "missed").length };
  }).filter((r) => r.total);
  const total = goals.length, done = goals.filter((x) => x.status === "done").length;
  return (
    <section className="ww-summary year-glance">
      <h3>{year} scoreboard</h3>
      {total ? (
        <React.Fragment>
          <p className="ww-summary-intro">{done} of {total} goals done ({Math.round((done / total) * 100)}%). Use this as a prompt, not a verdict.</p>
          <div className="yg-rows">
            {rows.map((r) => (
              <div className="yg-row" key={r.c.id}>
                <span className="yg-name"><span className="dot" style={{ background: r.c.color }} />{r.c.name}</span>
                <span className="yg-bar"><i style={{ width: (r.done / r.total) * 100 + "%", background: r.c.color }} /></span>
                <span className="yg-num">{r.done}/{r.total} done{r.missed ? " · " + r.missed + " missed" : ""}</span>
              </div>
            ))}
          </div>
        </React.Fragment>
      ) : <p className="ww-summary-intro">No goals recorded for {year}. You can still reflect on the year.</p>}
    </section>
  );
}

function WhyIWork({ content, answers, onChange, prefix = "", top = null }) {
  const [importing, setImporting] = useState(false);
  const [raw, setRaw] = useState("");
  const [msg, setMsg] = useState("");
  if (!content) return null;
  // Paste answers written elsewhere as JSON: { "s1_q0": "…", "s1_name": "…", "closing": "…" }.
  const validKeys = new Set(["closing"]);
  content.parts.forEach((part) => part.sections.forEach((s) => {
    const id = s.id || s.n;
    s.subs.forEach((_, i) => validKeys.add("s" + id + "_q" + i));
    validKeys.add("s" + id + "_name");
  }));
  function doImport() {
    let obj;
    try { obj = JSON.parse(raw); } catch (e) { setMsg("That isn't valid JSON."); return; }
    if (!obj || typeof obj !== "object" || Array.isArray(obj)) { setMsg("Paste answers as { \"s1_q0\": \"…\" }."); return; }
    const entries = Object.entries(obj).filter(([k, v]) => validKeys.has(k) && typeof v === "string" && v.trim());
    const unknown = Object.keys(obj).filter((k) => !validKeys.has(k));
    if (!entries.length) { setMsg("No answers matched this questionnaire."); return; }
    const overwrite = entries.filter(([k, v]) => String(answers[prefix + k] || "").trim() && answers[prefix + k] !== v);
    if (overwrite.length && !confirm(overwrite.length + " answer" + (overwrite.length === 1 ? " already has" : "s already have") + " different text. Replace " + (overwrite.length === 1 ? "it" : "them") + " with the imported answers?")) return;
    entries.forEach(([k, v]) => onChange(prefix + k, v));
    onChange(prefix + "updatedAt", Date.now());
    setMsg("Imported " + entries.length + " answer" + (entries.length === 1 ? "" : "s") + "." + (unknown.length ? " Skipped " + unknown.length + " that didn't match a question." : ""));
    setRaw("");
  }
  const field = (key, placeholder) => (
    <textarea className="wa-input ww-input" value={answers[prefix + key] || ""}
      onChange={(e) => { onChange(prefix + key, e.target.value); onChange(prefix + "updatedAt", Date.now()); }}
      placeholder={placeholder || "Your answer…"} />
  );
  // Falls back to when the questionnaire was first completed, for answers saved before stamps existed.
  const stamp = answers[prefix + "updatedAt"] || (content.completedOn ? Date.parse(content.completedOn) : 0);
  const stampText = stamp
    ? new Date(stamp).toLocaleString(undefined, { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" })
    : "Not dated yet";
  return (
    <React.Fragment>
    <div className="whoami whywork ww-top">
      <div className="whoami-head">
        <div className="ww-head-row">
          <h2>{content.title}</h2>
          <span className="ww-stamp" title={stamp ? "Last time you edited an answer in this questionnaire" : "The date appears the next time you edit an answer"}>
            Last updated<strong>{stampText}</strong>
          </span>
        </div>
        <p>{content.intro}</p>
        <p className="ww-howto"><strong>How to use:</strong> {content.howto}</p>
        <div className="ww-import-row">
          <button className="btn-import" onClick={() => { setImporting((v) => !v); setMsg(""); }}>{importing ? "Close import" : "Import answers"}</button>
          {!importing && msg ? <span className="b-import-note">{msg}</span> : null}
        </div>
        {importing && (
          <div className="b-import ww-import">
            <textarea className="wa-input" value={raw} placeholder='{ "s1_q0": "Your answer…", "s1_name": "…" }' onChange={(e) => setRaw(e.target.value)} />
            <div className="q-form-row">
              <span className="b-import-note">{msg || "Paste answers as JSON. Blank answers are skipped; you'll be asked before any existing answer is replaced."}</span>
              <button className="btn-add" disabled={!raw.trim()} onClick={() => { doImport(); }}>Import</button>
            </div>
          </div>
        )}
      </div>

      {content.summary ? (
        <section className="ww-summary">
          <h3>{content.summary.title}</h3>
          <p className="ww-summary-intro">{content.summary.intro}</p>
          <ul className="ww-summary-list">
            {content.summary.points.map((p, i) => <li key={i}><strong>{p.label}</strong> — {p.text}</li>)}
          </ul>
          <div className="ww-summary-compass">
            <span>Your compass, in your words</span>“{content.summary.compass}”
          </div>
        </section>
      ) : null}

      {top}
      {content.liveSummary ? <LiveSummary cfg={content.liveSummary} answers={answers} prefix={prefix} /> : null}
    </div>

    <div className="whoami whywork ww-questions">
      {content.parts.map((part) => (
        <section className="ww-part" key={part.title}>
          <h3 className="ww-part-title">{part.title}</h3>
          {part.sections.map((s) => { const id = s.id || s.n; return (
            <div className="wa-item ww-section" key={id}>
              <div className="wa-sec"><span className="os-num">{s.n}</span><span className="wa-title">{s.title}</span></div>
              <div className="ww-primary">{s.primary}</div>
              {s.subs.map((sub, i) => (
                <div className="ww-sub" key={i}>
                  <label className="ww-sub-label">{sub}</label>
                  {field("s" + id + "_q" + i)}
                </div>
              ))}
              {s.nameit ? (
                <div className="ww-sub">
                  <label className="ww-sub-label ww-nameit-label">Name it: {s.nameit}</label>
                  {field("s" + id + "_name", "Name it…")}
                </div>
              ) : null}
            </div>
          ); })}
        </section>
      ))}

      <div className="wa-item ww-section ww-closing">
        <div className="ww-primary">{content.closing}</div>
        {field("closing", content.closingPlaceholder || "One sentence — no job title…")}
      </div>

      <section className="wordbank">
        <h3 className="ww-part-title">Word bank</h3>
        {content.wordbank.map((g) => (
          <div className="wb-row" key={g.label}>
            <span className="wb-label">{g.label}</span>
            <div className="wb-chips">{g.words.map((w) => <span className="wb-chip" key={w}>{w}</span>)}</div>
          </div>
        ))}
      </section>
    </div>
    </React.Fragment>
  );
}

function Quotes({ quotes, setQuotes }) {
  const blank = { text: "", author: "" };
  const [form, setForm] = useState(blank);
  const [editId, setEditId] = useState(null);
  const canSave = form.text.trim().length > 0;

  function save() {
    if (!canSave) return;
    const q = { text: form.text.trim(), author: form.author.trim() };
    if (editId) setQuotes((list) => list.map((x) => (x.id === editId ? { ...x, ...q } : x)));
    else setQuotes((list) => [{ ...q, id: "q-" + Date.now() + "-" + Math.floor(Math.random() * 1e4), added: Date.now() }, ...list]);
    setForm(blank); setEditId(null);
  }
  function edit(q) { setForm({ text: q.text, author: q.author || "" }); setEditId(q.id); window.scrollTo({ top: 0, behavior: "smooth" }); }
  function remove(id) { if (confirm("Delete this quote?")) setQuotes((list) => list.filter((x) => x.id !== id)); }

  return (
    <div className="whoami quotes">
      <div className="whoami-head">
        <h2>Quotes</h2>
        <p>Words worth keeping — the lines that shape how you think, work and live.</p>
      </div>

      <div className="q-form">
        <textarea className="wa-input" value={form.text} placeholder="Type or paste a quote…"
          onChange={(e) => setForm((f) => ({ ...f, text: e.target.value }))} />
        <div className="q-form-row">
          <input className="wa-input q-author-input" value={form.author} placeholder="Who said it? (optional)"
            onChange={(e) => setForm((f) => ({ ...f, author: e.target.value }))}
            onKeyDown={(e) => { if (e.key === "Enter") save(); }} />
          {editId && <button className="btn-import" onClick={() => { setForm(blank); setEditId(null); }}>Cancel</button>}
          <button className="btn-add" disabled={!canSave} onClick={save}>{editId ? "Save" : "+ Add quote"}</button>
        </div>
      </div>

      {quotes.length === 0 ? (
        <div className="empty"><div className="big">💬</div><div>No quotes yet — add your first one above.</div></div>
      ) : (
        <div className="q-list">
          {quotes.map((q) => (
            <figure className={"q-card" + (q.id === editId ? " editing" : "")} key={q.id}>
              <blockquote>“{q.text}”</blockquote>
              {q.author && <figcaption>— {q.author}</figcaption>}
              <div className="q-actions">
                <button onClick={() => edit(q)}>Edit</button>
                <button className="q-del" onClick={() => remove(q.id)}>Delete</button>
              </div>
            </figure>
          ))}
        </div>
      )}
    </div>
  );
}

// My Passion for anyone but Matthew: no completion date or summary of his, and
// prompts that name his employer made general.
let _genericWork = null;
function genericWork() {
  if (_genericWork) return _genericWork;
  const swaps = [
    [/Before Dynatrace:/g, "Early working years:"],
    [/Early Dynatrace: Remember when everything was new\. What excited you, and what did you believe the company could become\?/g,
      "A fresh start: Remember a job or role when everything was new. What excited you, and what did you believe it could become?"],
    [/what Dynatrace stood for/g, "what a workplace stood for"],
    [/Dynatrace/g, "your workplace"],
  ];
  const walk = (v) => typeof v === "string" ? swaps.reduce((t, [a, b]) => t.replace(a, b), v)
    : Array.isArray(v) ? v.map(walk) : (v && typeof v === "object") ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x)])) : v;
  _genericWork = { ...walk(window.WORK_CONTENT), completedOn: null, summary: null };
  return _genericWork;
}

// ---------- Quarterly rewards ----------
// One small reward per pillar per quarter, earned only when every goal in that pillar
// due that quarter is done. Stored in plan[person][year].rewards["Q1|fitness"] = { text, claimed }.
const QUARTERS = [{ q: 1, label: "Q1", months: "Jan–Mar" }, { q: 2, label: "Q2", months: "Apr–Jun" }, { q: 3, label: "Q3", months: "Jul–Sep" }, { q: 4, label: "Q4", months: "Oct–Dec" }];
const quarterOf = (m) => Math.min(4, Math.max(1, Math.ceil((Number(m) || 1) / 3)));
function rewardState(goals, catId, q) {
  const g = goals.filter((x) => x.category === catId && quarterOf(x.month) === q);
  const done = g.filter((x) => x.status === "done").length;
  return { total: g.length, done, earned: g.length > 0 && done === g.length };
}
function Rewards({ year, cats, goals, rewards, setRewards, editable, onSetUp }) {
  const rows = editable ? cats : cats.filter((c) => goals.some((x) => x.category === c.id) || QUARTERS.some((Q) => (rewards[Q.label + "|" + c.id] || {}).text));
  const setCell = (key, patch) => setRewards((r) => ({ ...r, [key]: { ...(r[key] || {}), ...patch } }));
  let set = 0, earned = 0, claimed = 0;
  rows.forEach((c) => QUARTERS.forEach((Q) => {
    const r = rewards[Q.label + "|" + c.id] || {}; const st = rewardState(goals, c.id, Q.q);
    if (String(r.text || "").trim()) set++;
    if (st.earned) earned++;
    if (r.claimed) claimed++;
  }));
  if (!editable && !set) {
    return (
      <div className="rw-card rw-empty">
        <span>🎁 <strong>Rewards for {year}:</strong> earn a small treat each quarter for every pillar you complete.</span>
        {onSetUp ? <button className="btn-import" onClick={onSetUp}>Set up rewards</button> : null}
      </div>
    );
  }
  return (
    <section className={"rw-card" + (editable ? " rw-edit" : "")}>
      <div className="rw-head">
        <h3>🎁 {year} rewards</h3>
        <span className="rw-tally">{claimed} claimed · {earned} earned · {set} set</span>
      </div>
      <p className="rw-intro">
        {editable
          ? "Pick a small treat for each pillar, each quarter. You only get it when every goal in that pillar due that quarter is ticked done, so the reward is earned, not just bought."
          : "Tick every goal in a pillar for the quarter to unlock its reward."}
      </p>
      <div className="rw-grid" style={{ gridTemplateColumns: "minmax(120px, 180px) repeat(4, minmax(120px, 1fr))" }}>
        <div />
        {QUARTERS.map((Q) => <div className="rw-qhead" key={Q.q}>{Q.label}<span>{Q.months}</span></div>)}
        {rows.map((c) => (
          <React.Fragment key={c.id}>
            <div className="rw-pillar"><span className="dot" style={{ background: c.color }} />{c.name}</div>
            {QUARTERS.map((Q) => {
              const key = Q.label + "|" + c.id;
              const r = rewards[key] || {};
              const st = rewardState(goals, c.id, Q.q);
              const text = String(r.text || "").trim();
              const status = r.claimed ? "claimed" : st.earned ? "earned" : st.total ? "locked" : "none";
              return (
                <div className={"rw-cell rw-" + status} key={key}>
                  {editable
                    ? <input className="rw-input" value={r.text || ""} placeholder="A small treat…" onChange={(e) => setCell(key, { text: e.target.value })} />
                    : <div className="rw-text">{text || <em>No reward set</em>}</div>}
                  <div className="rw-status">
                    {status === "claimed" ? <React.Fragment>✓ Claimed <button className="rw-undo" onClick={() => setCell(key, { claimed: false })}>Undo</button></React.Fragment>
                      : status === "earned" ? (text ? <button className="rw-claim" onClick={() => setCell(key, { claimed: true, claimedAt: Date.now() })}>🎉 Earned — claim it</button> : "🎉 Earned")
                      : status === "locked" ? "🔒 " + st.done + "/" + st.total + " goals done"
                      : "No goals this quarter"}
                  </div>
                </div>
              );
            })}
          </React.Fragment>
        ))}
      </div>
    </section>
  );
}

// ---------- Plan {year}: yearly goals broken into milestones ----------
const QUARTER_ENDS = [3, 6, 9, 12];
// Milestones for one planned goal: [{ month, cum, final }]. A goal with a number
// (e.g. beach 5 times) is spread cumulatively; one without becomes quarterly steps.
function planMilestones(g) {
  const start = Math.min(12, Math.max(1, Number(g.start) || 1));
  const end = Math.max(start, Math.min(12, Number(g.end) || 12));
  const span = end - start + 1;
  const target = Math.max(0, Math.floor(Number(g.target) || 0));
  let months;
  const rhythm = target ? (g.rhythm || "spread") : (g.rhythm === "monthly" ? "monthly" : "quarterly");
  if (rhythm === "monthly") months = Array.from({ length: span }, (_, i) => start + i);
  else if (rhythm === "quarterly") {
    months = QUARTER_ENDS.filter((m) => m >= start && m <= end);
    if (!months.length || months[months.length - 1] !== end) months.push(end);
  } else {
    const k = Math.max(1, Math.min(target, span));
    months = Array.from({ length: k }, (_, i) => start - 1 + Math.ceil(((i + 1) * span) / k));
  }
  months = Array.from(new Set(months)).sort((a, b) => a - b);
  return months.map((m, i) => ({
    month: m, final: i === months.length - 1,
    cum: target ? (rhythm === "spread" && target <= span ? i + 1 : Math.round((target * (m - start + 1)) / span)) : 0,
  }));
}
function milestoneTitle(g, ms, i) {
  const custom = g.labels && String(g.labels[ms.month] || "").trim();
  if (custom) return custom;
  const t = String(g.title || "").trim();
  const target = Math.floor(Number(g.target) || 0);
  if (target) return t + ": " + ms.cum.toLocaleString() + " of " + target.toLocaleString() + (g.unit ? " " + g.unit : "");
  return ms.final ? t : t + ": step " + (i + 1);
}

function PlanView({ year, cats, kid, plan, setPlan, prevReview, prevGoals, openPrevReview, onAddGoals, existing, rewardsCard }) {
  const content = (kid ? window.KIDS_PLAN_CONTENT : window.PLAN_CONTENT)(year, cats);
  const answers = plan.answers || {};
  const goals = Array.isArray(plan.goals) ? plan.goals : [];
  const [result, setResult] = useState(null);
  const setAnswer = (key, value) => setPlan((p) => ({ ...p, answers: { ...(p.answers || {}), [key]: value } }));
  const setGoalsP = (fn) => setPlan((p) => ({ ...p, goals: fn(Array.isArray(p.goals) ? p.goals : []) }));
  const updateGoal = (id, patch) => setGoalsP((gs) => gs.map((g) => (g.id === id ? { ...g, ...patch } : g)));
  // A drafted goal like "Go to the beach 6 times" becomes title "Go to the beach", 6, "times".
  const parseDraft = (t) => {
    const m = String(t || "").match(/^(.*\S)\s+(\d[\d,]*)\s+([A-Za-z]+)$/);
    if (m) return { title: m[1], target: m[2].replace(/,/g, ""), unit: m[3] };
    // Otherwise leave the number in the title ("Run 5 km every week" is not 5 of something).
    return { title: t || "", target: "", unit: "" };
  };
  const addGoal = (category, title) => setGoalsP((gs) => [...gs, { id: "p-" + Date.now() + "-" + Math.floor(Math.random() * 1e4), category, target: "", unit: "", ...parseDraft(title), draft: title || "", rhythm: "spread", start: 1, end: 12, labels: {} }]);
  const removeGoal = (id) => { if (confirm("Remove this goal from the plan? Goals already added to your " + year + " timeline stay there.")) setGoalsP((gs) => gs.filter((g) => g.id !== id)); };

  const field = (key, placeholder) => (
    <textarea className="wa-input ww-input" value={answers[key] || ""} placeholder={placeholder || "Your answer…"}
      onChange={(e) => setAnswer(key, e.target.value)} />
  );
  // A past review answer shown under a question, with a button to copy it in.
  const hint = (fieldKey, h) => {
    const t = h && String(h.text || "").trim();
    if (!t) return null;
    const cur = String(answers[fieldKey] || "");
    const used = cur.includes(t);
    return (
      <div className="plan-hint">
        <span className="plan-hint-label">{h.label || "In your " + (year - 1) + " review"}</span>
        <span className="plan-hint-text">{t}</span>
        {!used && <button className="plan-hint-use" onClick={() => setAnswer(fieldKey, cur.trim() ? cur.trim() + "\n" + t : t)}>{cur.trim() ? "Add this" : "Use this"}</button>}
      </div>
    );
  };
  const section = (sec, key, extra, hints, before) => (
    <div className="wa-item ww-section" key={key}>
      <div className="wa-sec"><span className="os-num">{sec.n}</span><span className="wa-title">{sec.title}</span></div>
      <div className="ww-primary">{sec.primary}</div>
      {before}
      {sec.subs.map((sub, i) => (
        <div className="ww-sub" key={i}><label className="ww-sub-label">{sub}</label>{hint(key + "_q" + i, hints && hints[i])}{field(key + "_q" + i)}</div>
      ))}
      <div className="ww-sub">
        <label className="ww-sub-label ww-nameit-label">Name it: {sec.nameit}</label>
        {hint(key + "_name", hints && hints.name)}
        {field(key + "_name", "Name it…")}
      </div>
      {extra}
    </div>
  );
  const R = prevReview || {};
  const hasReview = Object.keys(R).some((k) => k !== "updatedAt" && String(R[k] || "").trim());
  const prevYear = year - 1;
  const prevStats = (cid) => {
    const g = (prevGoals || []).filter((x) => x.category === cid);
    return { total: g.length, done: g.filter((x) => x.status === "done"), missed: g.filter((x) => x.status === "missed"), open: g.filter((x) => x.status !== "done" && x.status !== "missed") };
  };
  const goalLesson = [R.s5_q1 && "What slipped and why: " + String(R.s5_q1).trim(), R.s5_name && "Lesson: " + String(R.s5_name).trim()].filter(Boolean).join("\n");

  const ready = goals.filter((g) => String(g.title || "").trim());
  const toAdd = [];
  ready.forEach((g) => {
    const target = Math.floor(Number(g.target) || 0);
    planMilestones(g).forEach((ms, i) => toAdd.push({
      category: g.category, year, month: ms.month, title: milestoneTitle(g, ms, i),
      target: ms.final && target ? target : 0,
      note: ms.final ? "Yearly goal" : "Milestone toward: " + String(g.title).trim() + (target ? " (" + target + (g.unit ? " " + g.unit : "") + " by " + MONTHS[Number(g.end) || 12] + ")" : ""),
    }));
  });
  const have = new Set(existing.map((x) => x.category + "|" + String(x.title).trim().toLowerCase()));
  const fresh = toAdd.filter((x) => !have.has(x.category + "|" + x.title.trim().toLowerCase())).length;
  const stamp = plan.updatedAt
    ? new Date(plan.updatedAt).toLocaleString(undefined, { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" })
    : "Not started";
  const learnings = [
    [prevYear + " in a word", R.s1_name], [kid ? "Biggest thing I learned" : "Biggest lesson", R.s2_name], [kid ? "How happy I was with the year" : "Overall fulfilment", R.s4_q0],
    [kid ? "Went best / needs more love" : "Strongest pillar / needs care", R.s3_name], [kid ? "What I learned about goals" : "Goal-setting lesson", R.s5_name],
    ["Keep", R.s6_q0], ["Stop", R.s6_q1], ["Start", R.s6_q2], ["The change that matters most", R.s6_name],
  ].filter((x) => String(x[1] || "").trim());
  const prevTotal = (prevGoals || []).length, prevDone = (prevGoals || []).filter((x) => x.status === "done").length;

  return (
    <React.Fragment>
      <div className="whoami whywork ww-top">
        <div className="whoami-head">
          <div className="ww-head-row">
            <h2>{content.title}</h2>
            <span className="ww-stamp">Last updated<strong>{stamp}</strong></span>
          </div>
          <p>{content.intro}</p>
          <p className="ww-howto"><strong>How to use:</strong> {content.howto}</p>
        </div>

        <section className="ww-summary plan-prev">
          <h3>Learnings from {prevYear}</h3>
          {prevTotal ? <p className="ww-summary-intro">{prevYear} goals: {prevDone} of {prevTotal} done ({Math.round((prevDone / prevTotal) * 100)}%). Each pillar below shows how it went.</p> : null}
          {hasReview ? (
            learnings.length ? (
              <div className="plan-learn">{learnings.map(([l, t]) => (
                <div className="plan-learn-item" key={l}><div className="ls-label">{l}</div><div className="plan-pre">{t}</div></div>
              ))}</div>
            ) : null
          ) : (
            <p className="ww-summary-intro">
              You haven't done the {prevYear} review yet. Doing it first means your lessons, pillar scores and draft goals show up here to build on.
              {openPrevReview ? <React.Fragment> <button className="btn-import plan-open-review" onClick={openPrevReview}>Open the {prevYear} review</button></React.Fragment> : null}
            </p>
          )}
          {hasReview ? <p className="ww-summary-intro plan-note">Your review answers also appear under the matching questions below. Tap Use this to bring one in.</p> : null}
        </section>

        <section className="ww-summary live-summary plan-summary">
          <h3>Your {year} plan at a glance</h3>
          {answers.s1_name ? <div className="ls-block"><div className="ls-label">Theme</div><div className="ls-quote">“{answers.s1_name}”</div></div> : null}
          {cats.map((c) => {
            const gs = ready.filter((g) => g.category === c.id);
            return (
              <div className="plan-sum-row" key={c.id}>
                <span className="yg-name"><span className="dot" style={{ background: c.color }} />{c.name}</span>
                <span className="plan-sum-goals">
                  {gs.length ? gs.map((g) => {
                    const t = Math.floor(Number(g.target) || 0);
                    return <span className="plan-sum-goal" key={g.id}>{g.title}{t ? " — " + t + (g.unit ? " " + g.unit : "") : ""} <em>· {planMilestones(g).length} milestones</em></span>;
                  }) : <em className="ls-empty">No goal yet</em>}
                </span>
              </div>
            );
          })}
          <div className="plan-add">
            <button className="btn-add" disabled={!fresh} onClick={() => setResult(onAddGoals(toAdd))}>
              {fresh ? "Add " + fresh + " milestone" + (fresh === 1 ? "" : "s") + " to " + year + " goals" : toAdd.length ? "All milestones added" : "Add goals below first"}
            </button>
            <span className="b-import-note">{result ? "Added " + result.added + (result.skipped ? ", " + result.skipped + " already there" : "") + ". Switch to " + year + " Goals to see them." : "Milestones land in your " + year + " timeline in their months. Already-added ones are skipped."}</span>
          </div>
        </section>
      </div>

      <div className="whoami whywork ww-questions">
        <section className="ww-part"><h3 className="ww-part-title">Part 1 — The Big Picture</h3>{section(content.opening, "s1", null, { 0: { text: R.s7_q1 }, 1: { text: R.s7_q0 }, 2: { text: R.s7_q2 || R.s6_q1, label: R.s7_q2 ? undefined : "Your " + prevYear + " Stop list" }, name: { text: R.s7_name } })}</section>
        <section className="ww-part">
          <h3 className="ww-part-title">Part 2 — Your Pillars: yearly goals and milestones</h3>
          {content.pillars.map((pl, pi) => {
            const c = cats.find((x) => x.id === pl.id);
            const ci = cats.findIndex((x) => x.id === pl.id);
            const st = prevStats(pl.id);
            const draft = String(R["s8_q" + ci] || "").trim();
            const draftLines = draft.split(/\n+/).map((x) => x.replace(/^[-•*\d.)\s]+/, "").trim()).filter(Boolean);
            const planned = new Set(goals.filter((g) => g.category === pl.id).flatMap((g) => [g.title, g.draft]).map((t) => String(t || "").trim().toLowerCase()));
            const recap = (st.total || R["s3_q" + ci] || draft) ? (
              <div className="plan-recap" style={{ borderLeftColor: c.color }}>
                <div className="ls-label">{pl.title} in {prevYear}</div>
                {st.total ? (
                  <div className="plan-recap-goals">
                    <strong>{st.done.length} of {st.total} goals done</strong>
                    {st.done.length ? <span className="plan-recap-done">✓ {st.done.map((x) => x.title).join(" · ")}</span> : null}
                    {st.missed.length ? <span className="plan-recap-missed">✗ {st.missed.map((x) => x.title).join(" · ")}</span> : null}
                    {st.open.length ? <span className="plan-recap-open">○ {st.open.map((x) => x.title).join(" · ")}</span> : null}
                  </div>
                ) : null}
                {R["s3_q" + ci] ? <div><span className="plan-recap-k">Your score and why:</span> <span className="plan-pre">{R["s3_q" + ci]}</span></div> : null}
                {draftLines.length ? (
                  <div className="plan-recap-drafts">
                    <span className="plan-recap-k">Goals you drafted in your review:</span>
                    {draftLines.map((d) => planned.has(d.toLowerCase())
                      ? <span className="plan-draft added" key={d}>✓ {d}</span>
                      : <button className="plan-draft" key={d} onClick={() => addGoal(pl.id, d)}>+ {d}</button>)}
                  </div>
                ) : null}
              </div>
            ) : null;
            return section(pl, "p_" + pl.id, (
              <div className="plan-builder">
                <div className="ls-label">Goals and milestones for {pl.title}</div>
                {goals.filter((g) => g.category === pl.id).map((g) => (
                  <PlanGoal key={g.id} g={g} color={c.color} onChange={(patch) => updateGoal(g.id, patch)} onRemove={() => removeGoal(g.id)} />
                ))}
                <button className="btn-import" onClick={() => addGoal(pl.id)}>+ Add a {pl.title} goal</button>
              </div>
            ), {
              0: { text: R["s3_q" + ci], label: "Your " + prevYear + " score" },
              2: { text: goalLesson, label: "From your " + prevYear + " goal review" },
            }, recap);
          })}
        </section>
        <section className="ww-part" id="plan-rewards">
          <h3 className="ww-part-title">Part 3 — Rewards: earn your treats</h3>
          {rewardsCard}
        </section>
        <section className="ww-part"><h3 className="ww-part-title">Part 4 — Staying on Track</h3>{section(content.closing, "s9", null, { 2: { text: R.s6_q0, label: "What you said to keep doing" }, name: { text: R.s6_name, label: "The change you said matters most" } })}</section>
      </div>
    </React.Fragment>
  );
}

function PlanGoal({ g, color, onChange, onRemove }) {
  const target = Math.floor(Number(g.target) || 0);
  const ms = planMilestones(g);
  const monthSel = (val, key) => (
    <select className="wa-input plan-sel" value={val} onChange={(e) => onChange({ [key]: Number(e.target.value) })}>
      {MONTHS.slice(1).map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
    </select>
  );
  return (
    <div className="plan-goal" style={{ borderLeftColor: color }}>
      <div className="plan-row">
        <input className="wa-input plan-title" value={g.title} placeholder="Yearly goal, e.g. Go to the beach"
          onChange={(e) => onChange({ title: e.target.value })} />
        <input className="wa-input plan-num" value={g.target} inputMode="numeric" placeholder="How many?"
          onChange={(e) => onChange({ target: e.target.value.replace(/[^0-9]/g, "").slice(0, 7) })} />
        <input className="wa-input plan-unit" value={g.unit} placeholder="Unit (optional)"
          onChange={(e) => onChange({ unit: e.target.value })} />
        <button className="q-del plan-x" title="Remove goal" onClick={onRemove}>✕</button>
      </div>
      <div className="plan-row plan-opts">
        <label>Rhythm
          <select className="wa-input plan-sel" value={target ? (g.rhythm || "spread") : (g.rhythm === "monthly" ? "monthly" : "quarterly")}
            onChange={(e) => onChange({ rhythm: e.target.value, labels: {} })}>
            {target ? <option value="spread">Spread {Math.min(target, 12)} through the year</option> : null}
            <option value="monthly">Monthly {target ? "check-ins" : "steps"}</option>
            <option value="quarterly">Quarterly {target ? "check-ins" : "steps"}</option>
          </select>
        </label>
        <label>From {monthSel(g.start || 1, "start")}</label>
        <label>to {monthSel(g.end || 12, "end")}</label>
      </div>
      {String(g.title || "").trim() ? (
        <div className="plan-ms">
          {ms.map((m, i) => (
            <div className={"plan-m" + (m.final ? " final" : "")} key={m.month}>
              <span className="plan-m-month">{MONTHS[m.month]}{m.final ? " · goal" : ""}</span>
              <input className="plan-m-label" value={(g.labels && g.labels[m.month]) || ""} placeholder={milestoneTitle({ ...g, labels: {} }, m, i)}
                onChange={(e) => onChange({ labels: { ...(g.labels || {}), [m.month]: e.target.value } })} />
            </div>
          ))}
        </div>
      ) : <p className="ls-empty">Name the goal to see its milestones.</p>}
    </div>
  );
}

// Books read, grouped by year (newest first). books[person] = [{ id, title, author, year, added }].
function Books({ books, setBooks }) {
  const thisYear = new Date().getFullYear();
  const blank = { title: "", author: "", year: String(thisYear) };
  const [form, setForm] = useState(blank);
  const [editId, setEditId] = useState(null);
  const [importing, setImporting] = useState(false);
  const [raw, setRaw] = useState("");
  const [msg, setMsg] = useState("");
  const yr = parseInt(form.year, 10);
  const canSave = form.title.trim().length > 0 && yr > 1900 && yr < 3000;
  const newId = () => "b-" + Date.now() + "-" + Math.floor(Math.random() * 1e6);
  const keyOf = (b) => b.year + "|" + String(b.title).trim().toLowerCase();

  function save() {
    if (!canSave) return;
    const b = { title: form.title.trim(), author: form.author.trim(), year: yr };
    if (editId) setBooks((list) => list.map((x) => (x.id === editId ? { ...x, ...b } : x)));
    else setBooks((list) => [...list, { ...b, id: newId(), added: Date.now() }]);
    setForm({ ...blank, year: form.year }); setEditId(null);
  }
  function edit(b) { setForm({ title: b.title, author: b.author || "", year: String(b.year) }); setEditId(b.id); window.scrollTo({ top: 0, behavior: "smooth" }); }
  function remove(id) { if (confirm("Delete this book?")) setBooks((list) => list.filter((x) => x.id !== id)); }
  function doImport() {
    let list;
    try { list = JSON.parse(raw); } catch (e) { setMsg("That isn't valid JSON."); return; }
    if (!Array.isArray(list)) { setMsg("Paste a list: [ { \"title\": \"…\", \"year\": 2024 } ]"); return; }
    let added = 0, skipped = 0;
    setBooks((cur) => {
      const seen = new Set(cur.map(keyOf)); const out = cur.slice();
      const now = Date.now();
      list.forEach((x, i) => {
        const b = { title: String((x && x.title) || "").trim(), author: String((x && x.author) || "").trim(), year: parseInt(x && x.year, 10) };
        if (!b.title || !(b.year > 1900)) { skipped++; return; }
        // The same title can be read again in a later year, so duplicates are checked per year.
        if (seen.has(keyOf(b))) { skipped++; return; }
        seen.add(keyOf(b)); out.push({ ...b, id: newId() + "-" + i, added: now, order: i }); added++;
      });
      return out;
    });
    setMsg("Added " + added + (skipped ? ", skipped " + skipped + " (already there or missing a title/year)" : "") + ".");
    setRaw("");
  }

  const years = Array.from(new Set(books.map((b) => b.year))).sort((a, b) => b - a);
  const inYear = (y) => books.filter((b) => b.year === y).sort((a, b) => (a.added || 0) - (b.added || 0) || (a.order || 0) - (b.order || 0));

  return (
    <div className="whoami books">
      <div className="whoami-head">
        <div className="ww-head-row">
          <h2>Books</h2>
          <span className="ww-stamp">Total read<strong>{books.length} {books.length === 1 ? "book" : "books"}</strong></span>
        </div>
        <p>Every book you've read, year by year.</p>
      </div>

      <div className="q-form-row b-form">
        <input className="wa-input b-title-input" value={form.title} placeholder="Book title"
          onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
          onKeyDown={(e) => { if (e.key === "Enter") save(); }} />
        <input className="wa-input b-author-input" value={form.author} placeholder="Author (optional)"
          onChange={(e) => setForm((f) => ({ ...f, author: e.target.value }))}
          onKeyDown={(e) => { if (e.key === "Enter") save(); }} />
        <input className="wa-input b-year-input" value={form.year} inputMode="numeric" aria-label="Year read"
          onChange={(e) => setForm((f) => ({ ...f, year: e.target.value.replace(/[^0-9]/g, "").slice(0, 4) }))}
          onKeyDown={(e) => { if (e.key === "Enter") save(); }} />
        {editId && <button className="btn-import" onClick={() => { setForm(blank); setEditId(null); }}>Cancel</button>}
        <button className="btn-add" disabled={!canSave} onClick={save}>{editId ? "Save" : "+ Add book"}</button>
        {!editId && <button className="btn-import" onClick={() => { setImporting((v) => !v); setMsg(""); }}>Import</button>}
      </div>

      {importing && (
        <div className="b-import">
          <textarea className="wa-input" value={raw} placeholder='[ { "title": "Atomic Habits", "year": 2024 } ]' onChange={(e) => setRaw(e.target.value)} />
          <div className="q-form-row">
            <span className="b-import-note">{msg || "Paste a list of books as JSON. Books already in that year are skipped."}</span>
            <button className="btn-add" disabled={!raw.trim()} onClick={doImport}>Import books</button>
          </div>
        </div>
      )}

      {books.length === 0 ? (
        <div className="empty"><div className="big">📚</div><div>No books yet — add your first one above.</div></div>
      ) : years.map((y) => (
        <section className="b-year" key={y}>
          <h3 className="b-year-title">{y}<span>{inYear(y).length} {inYear(y).length === 1 ? "book" : "books"}</span></h3>
          <ol className="b-list">
            {inYear(y).map((b) => (
              <li className={"b-item" + (b.id === editId ? " editing" : "")} key={b.id}>
                <span className="b-text"><span className="b-title">{b.title}</span>{b.author ? <span className="b-author"> — {b.author}</span> : null}</span>
                <span className="q-actions b-actions">
                  <button onClick={() => edit(b)}>Edit</button>
                  <button className="q-del" onClick={() => remove(b.id)}>Delete</button>
                </span>
              </li>
            ))}
          </ol>
        </section>
      ))}
    </div>
  );
}

// ---------- Auth gate (Google sign-in when Firebase is configured) ----------
function AuthGate() {
  const [ready, setReady] = useState(!USE_FB);
  const [user, setUser] = useState(USE_FB ? null : { local: true });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  useEffect(() => {
    if (!USE_FB) return;
    return fbAuth.onAuthStateChanged((u) => { setUser(u); setReady(true); });
  }, []);

  const signIn = () => {
    setBusy(true); setErr("");
    const provider = new firebase.auth.GoogleAuthProvider();
    fbAuth.signInWithPopup(provider)
      .catch((e) => setErr(e.message || "Sign-in failed."))
      .finally(() => setBusy(false));
  };
  const signOut = () => fbAuth.signOut();

  if (!ready) return <div className="splash"><div className="big">🎯</div><div>Loading…</div></div>;

  if (USE_FB && !user) {
    return (
      <div className="gate">
        <div className="gate-box">
          <div className="gate-emoji">🎯</div>
          <h1>Goal Tracker</h1>
          <p>Sign in to view your goals.</p>
          <button className="gate-btn google" onClick={signIn} disabled={busy}>
            {busy ? "Signing in…" : "Sign in with Google"}
          </button>
          {err ? <div className="gate-err">{err}</div> : null}
        </div>
      </div>
    );
  }

  if (USE_FB && window.ALLOWED_EMAIL && user.email !== window.ALLOWED_EMAIL) {
    return (
      <div className="gate">
        <div className="gate-box">
          <div className="gate-emoji">🚫</div>
          <h1>Not authorised</h1>
          <p>{user.email} doesn’t have access to this tracker.</p>
          <button className="gate-btn" onClick={signOut}>Sign out</button>
        </div>
      </div>
    );
  }

  return <App user={user} onSignOut={signOut} />;
}

ReactDOM.createRoot(document.getElementById("root")).render(<AuthGate />);
