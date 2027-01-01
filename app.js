const {
  useState,
  useEffect,
  useMemo,
  useRef
} = React;
const MONTHS = ["", "Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const STATUSES = [{
  id: "done",
  label: "Done",
  icon: "✓"
}, {
  id: "active",
  label: "Active",
  icon: "◐"
}, {
  id: "planned",
  label: "Planned",
  icon: "○"
}, {
  id: "missed",
  label: "Missed",
  icon: "✕"
}];
const STORE_KEY = "goals-app-v1";

// ---------- Firebase (optional — active only when configured) ----------
const CFG = typeof window !== "undefined" && window.FIREBASE_CONFIG || null;
const USE_FB = !!(CFG && typeof firebase !== "undefined");
let fbAuth = null,
  fbDb = null;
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
      return {
        goals: Array.isArray(s.goals) ? s.goals : window.SEED_GOALS.slice(),
        whoami: s.whoami || {},
        whywork: s.whywork || {},
        quotes: s.quotes || {},
        retro: s.retro || {},
        books: s.books || {},
        plan: s.plan || {}
      };
    }
  } catch (e) {/* ignore */}
  return {
    goals: window.SEED_GOALS.slice(),
    whoami: {},
    whywork: {},
    quotes: {},
    retro: {},
    books: {},
    plan: {}
  };
}
function saveLocalDoc(data) {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify({
      goals: data.goals,
      whoami: data.whoami,
      whywork: data.whywork,
      quotes: data.quotes,
      retro: data.retro,
      books: data.books,
      plan: data.plan,
      seedVersion: window.SEED_VERSION
    }));
  } catch (e) {/* ignore */}
}

// ---------- store: Firestore when signed in, else localStorage ----------
function useCloudDoc(user) {
  const [data, setData] = useState(() => USE_FB ? {
    goals: [],
    whoami: {},
    whywork: {},
    quotes: {},
    retro: {},
    books: {},
    plan: {}
  } : loadLocalDoc());
  const [sync, setSync] = useState(USE_FB ? "loading" : "local"); // loading|synced|saving|offline|local
  const skipWrite = useRef(false);
  const ready = useRef(false);

  // subscribe to the cloud document
  useEffect(() => {
    if (!USE_FB || !user) return;
    ready.current = false;
    setSync("loading");
    const unsub = goalsDoc().onSnapshot(snap => {
      if (snap.exists) {
        const d = snap.data();
        skipWrite.current = true;
        setData({
          goals: d.goals || [],
          whoami: d.whoami || {},
          whywork: d.whywork || {},
          quotes: d.quotes || {},
          retro: d.retro || {},
          books: d.books || {},
          plan: d.plan || {}
        });
        ready.current = true;
        setSync("synced");
      } else {
        goalsDoc().set({
          goals: loadLocalDoc().goals,
          whoami: {},
          whywork: {},
          quotes: {},
          retro: {},
          books: {},
          plan: {},
          updatedAt: Date.now()
        });
      }
    }, () => setSync("offline"));
    return unsub;
  }, [user]);

  // write local changes back to the cloud (debounced), and always cache locally
  useEffect(() => {
    saveLocalDoc(data);
    if (!USE_FB || !user) return;
    if (skipWrite.current) {
      skipWrite.current = false;
      return;
    }
    if (!ready.current) return;
    setSync("saving");
    const t = setTimeout(() => {
      goalsDoc().set({
        goals: data.goals,
        whoami: data.whoami,
        whywork: data.whywork,
        quotes: data.quotes || {},
        retro: data.retro || {},
        books: data.books || {},
        plan: data.plan || {},
        updatedAt: Date.now()
      }).then(() => setSync("synced")).catch(() => setSync("offline"));
    }, 400);
    return () => clearTimeout(t);
  }, [data, user]);
  return [data, setData, sync];
}
const horizonOf = g => g.horizon || "12m";
function App({
  user,
  onSignOut
}) {
  const cats = window.SEED_CATEGORIES;
  const people = window.SEED_PEOPLE;
  const [data, setData, sync] = useCloudDoc(user);
  const goals = data.goals;
  function setGoals(updater) {
    setData(d => ({
      ...d,
      goals: typeof updater === "function" ? updater(d.goals) : updater
    }));
  }
  const [person, setPerson] = useState("matthew");
  // People who get every tab (goals, plan, review, My Why, My Passion, Quotes, Books).
  const fullTabs = !!(people.find(p => p.id === person) || {}).fullTabs;
  // Kids get age-appropriate questionnaires and no My Passion tab.
  const kid = !!(people.find(p => p.id === person) || {}).kid;
  const [section, setSection] = useState("12m"); // 12m | 5y | whoami (Matthew only)
  const [catFilter, setCatFilter] = useState("all");
  const [editing, setEditing] = useState(null);
  const [importing, setImporting] = useState(false);

  // Sub-tabs are Matthew-only; force the goals view for anyone else.
  useEffect(() => {
    if (!fullTabs && section !== "12m" || kid && section === "work") setSection("12m");
  }, [person]);
  const goalSection = section === "5y" ? "5y" : "12m";
  // 5-year goals are yearly → timeline is category × year (all years at once);
  // twelve-month goals are monthly → timeline is category × month (per year).
  const timelineMode = goalSection === "5y" ? "year" : "month";
  const years = useMemo(() => {
    const s = new Set(goals.filter(x => horizonOf(x) === goalSection).map(x => x.year || window.SEED_YEAR));
    if (!s.size) s.add(window.SEED_YEAR);
    return Array.from(s).sort((a, b) => a - b);
  }, [goals, goalSection]);
  const [year, setYear] = useState(() => Math.max.apply(null, years));
  useEffect(() => {
    if (!years.includes(year)) setYear(Math.max.apply(null, years));
  }, [years]); // keep selected year valid as data / section loads

  const mine = useMemo(() => goals.filter(x => x.person === person && horizonOf(x) === goalSection && (timelineMode === "year" || (x.year || window.SEED_YEAR) === year)), [goals, person, year, goalSection, timelineMode]);
  const presentCats = useMemo(() => cats.filter(c => mine.some(x => x.category === c.id)), [cats, mine]);
  useEffect(() => {
    setCatFilter("all");
  }, [person, year]);
  const visible = useMemo(() => catFilter === "all" ? mine : mine.filter(x => x.category === catFilter), [mine, catFilter]);
  const counts = useMemo(() => {
    const c = {
      done: 0,
      missed: 0,
      planned: 0,
      active: 0,
      total: mine.length
    };
    mine.forEach(x => {
      c[x.status] = (c[x.status] || 0) + 1;
    });
    return c;
  }, [mine]);
  const pctDone = counts.total ? Math.round(counts.done / counts.total * 100) : 0;
  function setStatus(id, status) {
    setGoals(gs => gs.map(x => {
      if (x.id !== id) return x;
      let progress = x.progress || 0;
      if (x.target > 0) {
        if (status === "done") progress = x.target;else if (status === "planned") progress = 0;
      }
      return {
        ...x,
        status,
        progress
      };
    }));
  }
  function setProgress(id, next) {
    setGoals(gs => gs.map(x => {
      if (x.id !== id) return x;
      const target = x.target || 0;
      const progress = Math.max(0, Math.min(target, next));
      let status = x.status;
      if (target > 0) {
        if (progress >= target) status = "done";else if (progress > 0) status = "active";else if (status === "done" || status === "active") status = "planned";
      }
      return {
        ...x,
        progress,
        status
      };
    }));
  }
  // Bulk import: append pasted goals to the current person + section, skipping any
  // that already exist (same year, category and title), so re-importing is safe.
  function importGoals(list) {
    const key = g => [g.person, horizonOf(g), g.year || window.SEED_YEAR, g.category, String(g.title).trim().toLowerCase()].join("|");
    const have = new Set(goals.map(key));
    const stamp = Date.now();
    const add = [];
    list.forEach((g, i) => {
      const target = Math.max(0, Number(g.target) || 0);
      const goal = {
        person,
        horizon: goalSection,
        category: g.category,
        title: String(g.title).trim(),
        note: g.note || "",
        year: Number(g.year) || year,
        month: goalSection === "5y" ? 0 : Number(g.month) || 1,
        status: g.status || "planned",
        target,
        progress: 0,
        id: "g-" + stamp + "-" + i + "-" + Math.floor(Math.random() * 1e4)
      };
      if (!have.has(key(goal))) {
        have.add(key(goal));
        add.push(goal);
      }
    });
    if (add.length) setGoals(gs => [...gs, ...add]);
    return {
      added: add.length,
      skipped: list.length - add.length
    };
  }
  function removeGoal(id) {
    setGoals(gs => gs.filter(x => x.id !== id));
  }
  function saveGoal(data) {
    const target = data.target || 0;
    const clean = {
      ...data,
      target,
      progress: target > 0 ? Math.max(0, Math.min(target, data.progress || 0)) : 0
    };
    if (clean.id) setGoals(gs => gs.map(x => x.id === clean.id ? {
      ...x,
      ...clean
    } : x));else setGoals(gs => [...gs, {
      ...clean,
      id: "g-" + Date.now() + "-" + Math.floor(Math.random() * 1e4)
    }]);
    setEditing(null);
  }
  const catById = id => cats.find(c => c.id === id);
  const personCount = pid => goals.filter(x => x.person === pid && horizonOf(x) === "12m" && (x.year || window.SEED_YEAR) === year).length;

  // Who-am-I answers are keyed per section (q1..q9 + notes). Legacy single-string
  // values are migrated into the "notes" field on first edit.
  const rawWa = data.whoami && data.whoami[person];
  const answers = rawWa && typeof rawWa === "object" ? rawWa : typeof rawWa === "string" ? {
    notes: rawWa
  } : {};
  const setWhoamiField = (key, value) => setData(d => {
    const cur = d.whoami || {};
    const ex = cur[person] && typeof cur[person] === "object" ? cur[person] : typeof cur[person] === "string" ? {
      notes: cur[person]
    } : {};
    return {
      ...d,
      whoami: {
        ...cur,
        [person]: {
          ...ex,
          [key]: value
        }
      }
    };
  });
  const workAnswers = data.whywork && data.whywork[person] || {};
  const setWorkField = (key, value) => setData(d => {
    const cur = d.whywork || {};
    const ex = cur[person] && typeof cur[person] === "object" ? cur[person] : {};
    return {
      ...d,
      whywork: {
        ...cur,
        [person]: {
          ...ex,
          [key]: value
        }
      }
    };
  });

  // Year-in-review answers: retro[person][year] = { s1_q0: "...", ... }.
  const [view12, setView12] = useState("goals"); // goals | plan | review (Twelve Month Goals, full-tab people only)
  useEffect(() => {
    if (!fullTabs) setView12("goals");
  }, [person]);
  const retroAnswers = data.retro && data.retro[person] && data.retro[person][year] || {};
  const setRetroField = (key, value) => setData(d => {
    const cur = d.retro || {};
    const mineR = cur[person] && typeof cur[person] === "object" ? cur[person] : {};
    const yr = mineR[year] && typeof mineR[year] === "object" ? mineR[year] : {};
    return {
      ...d,
      retro: {
        ...cur,
        [person]: {
          ...mineR,
          [year]: {
            ...yr,
            [key]: value
          }
        }
      }
    };
  });

  // Goal plan per person per year: plan[person][year] = { answers: {...}, goals: [...], updatedAt }.
  const myPlan = data.plan && data.plan[person] && data.plan[person][year] || {};
  const setMyPlan = updater => setData(d => {
    const cur = d.plan || {};
    const mineP = cur[person] && typeof cur[person] === "object" ? cur[person] : {};
    const yr = mineP[year] && typeof mineP[year] === "object" ? mineP[year] : {};
    return {
      ...d,
      plan: {
        ...cur,
        [person]: {
          ...mineP,
          [year]: {
            ...updater(yr),
            updatedAt: Date.now()
          }
        }
      }
    };
  });
  const setMyRewards = fn => setMyPlan(p => ({
    ...p,
    rewards: fn(p.rewards || {})
  }));
  const prevReview = data.retro && data.retro[person] && data.retro[person][year - 1] || {};
  const prevGoals = goals.filter(x => x.person === person && horizonOf(x) === "12m" && (x.year || window.SEED_YEAR) === year - 1);
  const openPrevReview = years.includes(year - 1) ? () => {
    setYear(year - 1);
    setView12("review");
    window.scrollTo({
      top: 0,
      behavior: "smooth"
    });
  } : null;
  const myBooks = data.books && Array.isArray(data.books[person]) ? data.books[person] : [];
  const setMyBooks = updater => setData(d => {
    const cur = d.books || {};
    const list = Array.isArray(cur[person]) ? cur[person] : [];
    return {
      ...d,
      books: {
        ...cur,
        [person]: updater(list)
      }
    };
  });
  const myQuotes = data.quotes && Array.isArray(data.quotes[person]) ? data.quotes[person] : [];
  const setMyQuotes = updater => setData(d => {
    const cur = d.quotes || {};
    const list = Array.isArray(cur[person]) ? cur[person] : [];
    return {
      ...d,
      quotes: {
        ...cur,
        [person]: updater(list)
      }
    };
  });
  const SUBTABS = [{
    id: "12m",
    label: "Twelve Month Goals"
  }, {
    id: "5y",
    label: "Five Year Goals"
  }, {
    id: "whoami",
    label: "My Why"
  }, {
    id: "work",
    label: "My Passion"
  }, {
    id: "quotes",
    label: "Quotes"
  }, {
    id: "books",
    label: "Books"
  }].filter(t => !(kid && t.id === "work"));
  return /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("header", {
    className: "app-head"
  }, /*#__PURE__*/React.createElement("div", {
    className: "head-row"
  }, /*#__PURE__*/React.createElement("h1", {
    className: "app-title"
  }, "\uD83C\uDFAF ", /*#__PURE__*/React.createElement("span", {
    className: "accent"
  }, "Goal Tracker")), /*#__PURE__*/React.createElement("div", {
    className: "people"
  }, people.map(p => /*#__PURE__*/React.createElement("button", {
    key: p.id,
    className: "person-tab" + (person === p.id ? " active" : ""),
    "data-p": p.id,
    onClick: () => setPerson(p.id)
  }, /*#__PURE__*/React.createElement("span", {
    className: "emoji"
  }, p.emoji), p.name, /*#__PURE__*/React.createElement("span", {
    className: "count"
  }, personCount(p.id))))), /*#__PURE__*/React.createElement("span", {
    className: "spacer"
  }), section === "12m" && /*#__PURE__*/React.createElement("div", {
    className: "seg year-seg"
  }, years.map(y => /*#__PURE__*/React.createElement("button", {
    key: y,
    className: year === y ? "active" : "",
    onClick: () => setYear(y)
  }, y)))), /*#__PURE__*/React.createElement("div", {
    className: "sub-row"
  }, /*#__PURE__*/React.createElement("p", {
    className: "app-sub"
  }, "Goals, plans and reflections for Matthew, Violette and Della."), /*#__PURE__*/React.createElement(SyncBadge, {
    sync: sync,
    user: user,
    onSignOut: onSignOut
  }))), fullTabs && /*#__PURE__*/React.createElement("div", {
    className: "subtabs"
  }, SUBTABS.map(t => /*#__PURE__*/React.createElement("button", {
    key: t.id,
    className: "subtab" + (section === t.id ? " active" : ""),
    onClick: () => setSection(t.id)
  }, t.label))), section === "whoami" ? /*#__PURE__*/React.createElement(WhoAmI, {
    content: kid ? window.KIDS_LIFE_CONTENT : window.LIFE_CONTENT,
    legacy: kid ? null : window.OS_CONTENT,
    answers: answers,
    onChange: setWhoamiField,
    name: people.find(p => p.id === person).name
  }) : section === "work" ? /*#__PURE__*/React.createElement(WhyIWork, {
    content: person === "matthew" ? window.WORK_CONTENT : genericWork(),
    answers: workAnswers,
    onChange: setWorkField
  }) : section === "quotes" ? /*#__PURE__*/React.createElement(Quotes, {
    quotes: myQuotes,
    setQuotes: setMyQuotes
  }) : section === "books" ? /*#__PURE__*/React.createElement(Books, {
    books: myBooks,
    setBooks: setMyBooks
  }) : section === "12m" && fullTabs && view12 === "plan" ? /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement(YearViews, {
    year: year,
    view: view12,
    setView: setView12
  }), /*#__PURE__*/React.createElement(PlanView, {
    year: year,
    cats: cats,
    kid: kid,
    plan: myPlan,
    setPlan: setMyPlan,
    prevReview: prevReview,
    prevGoals: prevGoals,
    openPrevReview: openPrevReview,
    onAddGoals: importGoals,
    existing: mine,
    rewardsCard: /*#__PURE__*/React.createElement(Rewards, {
      year: year,
      cats: cats,
      goals: mine,
      rewards: myPlan.rewards || {},
      setRewards: setMyRewards,
      editable: true
    })
  })) : section === "12m" && fullTabs && view12 === "review" ? /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement(YearViews, {
    year: year,
    view: view12,
    setView: setView12
  }), /*#__PURE__*/React.createElement(WhyIWork, {
    content: (kid ? window.KIDS_RETRO_CONTENT : window.RETRO_CONTENT)(year, cats),
    answers: retroAnswers,
    onChange: setRetroField,
    top: /*#__PURE__*/React.createElement(YearGlance, {
      year: year,
      goals: mine,
      cats: cats
    })
  })) : /*#__PURE__*/React.createElement(React.Fragment, null, section === "12m" && fullTabs ? /*#__PURE__*/React.createElement(YearViews, {
    year: year,
    view: view12,
    setView: setView12
  }) : null, section === "12m" && fullTabs ? /*#__PURE__*/React.createElement(Rewards, {
    year: year,
    cats: cats,
    goals: mine,
    rewards: myPlan.rewards || {},
    setRewards: setMyRewards,
    onSetUp: () => {
      setView12("plan");
      setTimeout(() => {
        const el = document.getElementById("plan-rewards");
        if (el) el.scrollIntoView({
          behavior: "smooth"
        });
      }, 50);
    }
  }) : null, /*#__PURE__*/React.createElement("div", {
    className: "summary"
  }, /*#__PURE__*/React.createElement("div", {
    className: "stat"
  }, /*#__PURE__*/React.createElement("div", {
    className: "k"
  }, "Completion"), /*#__PURE__*/React.createElement("div", {
    className: "v"
  }, pctDone, "%"), /*#__PURE__*/React.createElement("div", {
    className: "bar"
  }, /*#__PURE__*/React.createElement("i", {
    style: {
      width: pctDone + "%",
      background: "var(--done)"
    }
  }))), /*#__PURE__*/React.createElement("div", {
    className: "stat"
  }, /*#__PURE__*/React.createElement("div", {
    className: "k"
  }, "Done"), /*#__PURE__*/React.createElement("div", {
    className: "v",
    style: {
      color: "var(--done)"
    }
  }, counts.done)), /*#__PURE__*/React.createElement("div", {
    className: "stat"
  }, /*#__PURE__*/React.createElement("div", {
    className: "k"
  }, "Missed"), /*#__PURE__*/React.createElement("div", {
    className: "v",
    style: {
      color: "var(--missed)"
    }
  }, counts.missed)), /*#__PURE__*/React.createElement("div", {
    className: "stat"
  }, /*#__PURE__*/React.createElement("div", {
    className: "k"
  }, "Open"), /*#__PURE__*/React.createElement("div", {
    className: "v",
    style: {
      color: "var(--active)"
    }
  }, counts.active + counts.planned))), /*#__PURE__*/React.createElement("div", {
    className: "toolbar"
  }, /*#__PURE__*/React.createElement("button", {
    className: "chip" + (catFilter === "all" ? " active" : ""),
    onClick: () => setCatFilter("all")
  }, "All"), presentCats.map(c => /*#__PURE__*/React.createElement("button", {
    key: c.id,
    className: "chip" + (catFilter === c.id ? " active" : ""),
    onClick: () => setCatFilter(c.id)
  }, /*#__PURE__*/React.createElement("span", {
    className: "dot",
    style: {
      background: c.color
    }
  }), c.name)), /*#__PURE__*/React.createElement("span", {
    className: "spacer"
  }), /*#__PURE__*/React.createElement("button", {
    className: "btn-import",
    onClick: () => setImporting(true)
  }, "Import"), /*#__PURE__*/React.createElement("button", {
    className: "btn-add",
    onClick: () => setEditing({
      person,
      category: catFilter === "all" ? "personal" : catFilter,
      month: timelineMode === "year" ? 0 : 1,
      status: "planned",
      title: "",
      note: "",
      year,
      target: 0,
      progress: 0,
      horizon: goalSection
    })
  }, "+ Add goal")), sync === "loading" ? /*#__PURE__*/React.createElement("div", {
    className: "empty"
  }, /*#__PURE__*/React.createElement("div", {
    className: "big"
  }, "\u2601\uFE0F"), /*#__PURE__*/React.createElement("div", null, "Loading your goals\u2026")) : visible.length === 0 ? /*#__PURE__*/React.createElement("div", {
    className: "empty"
  }, /*#__PURE__*/React.createElement("div", {
    className: "big"
  }, "\uD83C\uDF31"), /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("strong", null, "No goals yet")), /*#__PURE__*/React.createElement("div", null, "Add your first ", section === "5y" ? "five-year" : "", " goal to get started.")) : /*#__PURE__*/React.createElement(TimelineView, {
    cats: cats,
    visible: visible,
    mode: timelineMode,
    onEdit: setEditing
  })), editing && /*#__PURE__*/React.createElement(GoalModal, {
    goal: editing,
    cats: cats,
    people: people,
    onSave: saveGoal,
    onDelete: removeGoal,
    onCancel: () => setEditing(null)
  }), importing && /*#__PURE__*/React.createElement(ImportModal, {
    cats: cats,
    horizon: goalSection,
    personName: people.find(p => p.id === person).name,
    onImport: importGoals,
    onClose: () => setImporting(false)
  }), /*#__PURE__*/React.createElement("p", {
    className: "footnote"
  }, USE_FB ? "Synced to your private cloud — open it on any device signed in as you." : "Saved in this browser.", " Tap the status buttons to update a goal, or use the \u2212 / + steppers on goals that track a count."));
}
function SyncBadge({
  sync,
  user,
  onSignOut
}) {
  const map = {
    synced: {
      t: "Synced",
      c: "var(--done)"
    },
    saving: {
      t: "Saving…",
      c: "var(--active)"
    },
    loading: {
      t: "Loading…",
      c: "var(--muted)"
    },
    offline: {
      t: "Offline",
      c: "var(--missed)"
    },
    local: {
      t: "Local only",
      c: "var(--muted)"
    }
  };
  const s = map[sync] || map.local;
  return /*#__PURE__*/React.createElement("div", {
    className: "sync"
  }, /*#__PURE__*/React.createElement("span", {
    className: "sync-dot",
    style: {
      background: s.c
    }
  }), /*#__PURE__*/React.createElement("span", {
    className: "sync-t"
  }, s.t), user && !user.local ? /*#__PURE__*/React.createElement("button", {
    className: "signout",
    title: user.email,
    onClick: onSignOut
  }, "Sign out") : null);
}
function BoardView({
  cats,
  catFilter,
  visible,
  setStatus,
  setProgress,
  onEdit,
  onDelete
}) {
  const shown = catFilter === "all" ? cats : cats.filter(c => c.id === catFilter);
  return /*#__PURE__*/React.createElement("div", null, shown.map(c => {
    const items = visible.filter(x => x.category === c.id).sort((a, b) => a.month - b.month);
    if (items.length === 0) return null;
    const done = items.filter(x => x.status === "done").length;
    return /*#__PURE__*/React.createElement("section", {
      className: "cat-group",
      key: c.id
    }, /*#__PURE__*/React.createElement("div", {
      className: "cat-head"
    }, /*#__PURE__*/React.createElement("span", {
      className: "swatch",
      style: {
        background: c.color
      }
    }), /*#__PURE__*/React.createElement("h2", null, c.name), /*#__PURE__*/React.createElement("span", {
      className: "frac"
    }, done, "/", items.length)), /*#__PURE__*/React.createElement("div", {
      className: "goal-grid"
    }, items.map(goal => /*#__PURE__*/React.createElement(GoalCard, {
      key: goal.id,
      goal: goal,
      color: c.color,
      setStatus: setStatus,
      setProgress: setProgress,
      onEdit: onEdit,
      onDelete: onDelete
    }))));
  }));
}
function GoalCard({
  goal,
  color,
  setStatus,
  setProgress,
  onEdit,
  onDelete
}) {
  const target = goal.target || 0;
  const progress = goal.progress || 0;
  const pct = target > 0 ? Math.round(progress / target * 100) : 0;
  return /*#__PURE__*/React.createElement("div", {
    className: "goal " + goal.status,
    style: {
      borderLeftColor: color
    }
  }, /*#__PURE__*/React.createElement("div", {
    className: "top"
  }, /*#__PURE__*/React.createElement("div", {
    className: "title"
  }, goal.title), /*#__PURE__*/React.createElement("div", {
    className: "actions"
  }, /*#__PURE__*/React.createElement("button", {
    className: "icon-btn",
    title: "Edit",
    onClick: () => onEdit(goal)
  }, "\u270E"), /*#__PURE__*/React.createElement("button", {
    className: "icon-btn",
    title: "Delete",
    onClick: () => {
      if (confirm("Delete this goal?")) onDelete(goal.id);
    }
  }, "\uD83D\uDDD1"))), goal.note ? /*#__PURE__*/React.createElement("div", {
    className: "note"
  }, goal.note) : null, target > 0 && /*#__PURE__*/React.createElement("div", {
    className: "counter"
  }, /*#__PURE__*/React.createElement("button", {
    className: "step",
    title: "\u22121",
    onClick: () => setProgress(goal.id, progress - 1)
  }, "\u2212"), /*#__PURE__*/React.createElement("div", {
    className: "count-mid"
  }, /*#__PURE__*/React.createElement("div", {
    className: "count-num"
  }, progress, " / ", target), /*#__PURE__*/React.createElement("div", {
    className: "count-bar"
  }, /*#__PURE__*/React.createElement("i", {
    style: {
      width: pct + "%",
      background: color
    }
  }))), /*#__PURE__*/React.createElement("button", {
    className: "step",
    title: "+1",
    onClick: () => setProgress(goal.id, progress + 1)
  }, "+")), /*#__PURE__*/React.createElement("div", {
    className: "row"
  }, /*#__PURE__*/React.createElement("span", {
    className: "month"
  }, MONTHS[goal.month]), /*#__PURE__*/React.createElement("span", {
    className: "badge " + goal.status
  }, goal.status)), /*#__PURE__*/React.createElement("div", {
    className: "status-pick"
  }, STATUSES.map(s => /*#__PURE__*/React.createElement("button", {
    key: s.id,
    "data-s": s.id,
    title: s.label,
    className: goal.status === s.id ? "on" : "",
    onClick: () => setStatus(goal.id, s.id)
  }, s.icon))));
}
function TimelineView({
  cats,
  visible,
  mode,
  onEdit
}) {
  const rows = cats.filter(c => visible.some(x => x.category === c.id));
  if (rows.length === 0) return null;
  let cols;
  if (mode === "year") {
    const ys = Array.from(new Set(visible.map(x => x.year || window.SEED_YEAR))).sort((a, b) => a - b);
    cols = ys.map(y => ({
      key: "y" + y,
      label: String(y),
      match: x => (x.year || window.SEED_YEAR) === y
    }));
  } else {
    cols = MONTHS.slice(1).map((m, i) => ({
      key: m,
      label: m,
      match: x => x.month === i + 1
    }));
  }
  const minWidth = 170 + cols.length * 110;
  return /*#__PURE__*/React.createElement("div", {
    className: "tl-wrap"
  }, /*#__PURE__*/React.createElement("div", {
    className: "tl-grid",
    style: {
      gridTemplateColumns: "170px repeat(" + cols.length + ", minmax(110px, 1fr))",
      minWidth: minWidth + "px"
    }
  }, /*#__PURE__*/React.createElement("div", {
    className: "tl-corner"
  }), cols.map(col => /*#__PURE__*/React.createElement("div", {
    key: col.key,
    className: "tl-col-head"
  }, col.label)), rows.map(c => /*#__PURE__*/React.createElement(React.Fragment, {
    key: c.id
  }, /*#__PURE__*/React.createElement("div", {
    className: "tl-row-head",
    style: {
      borderLeftColor: c.color
    }
  }, /*#__PURE__*/React.createElement("span", {
    className: "swatch",
    style: {
      background: c.color
    }
  }), /*#__PURE__*/React.createElement("span", null, c.name)), cols.map(col => {
    const items = visible.filter(x => x.category === c.id && col.match(x));
    return /*#__PURE__*/React.createElement("div", {
      className: "tl-cell",
      key: col.key
    }, items.map(x => /*#__PURE__*/React.createElement("button", {
      key: x.id,
      className: "tl-chip " + x.status,
      style: {
        borderLeftColor: c.color
      },
      title: c.name + " · " + x.status + " — click to edit",
      onClick: () => onEdit(x)
    }, x.title)));
  })))));
}
function GoalModal({
  goal,
  cats,
  people,
  onSave,
  onDelete,
  onCancel
}) {
  const [form, setForm] = useState({
    ...goal
  });
  const set = (k, v) => setForm(f => ({
    ...f,
    [k]: v
  }));
  const isNew = !goal.id;
  return /*#__PURE__*/React.createElement("div", {
    className: "overlay",
    onClick: onCancel
  }, /*#__PURE__*/React.createElement("div", {
    className: "modal",
    onClick: e => e.stopPropagation()
  }, /*#__PURE__*/React.createElement("h3", null, isNew ? "Add goal" : "Edit goal"), /*#__PURE__*/React.createElement("div", {
    className: "field"
  }, /*#__PURE__*/React.createElement("label", null, "Goal"), /*#__PURE__*/React.createElement("input", {
    autoFocus: true,
    value: form.title,
    placeholder: "e.g. 3 x Bubba Bushwalks",
    onChange: e => set("title", e.target.value)
  })), /*#__PURE__*/React.createElement("div", {
    className: "field"
  }, /*#__PURE__*/React.createElement("label", null, "Person"), /*#__PURE__*/React.createElement("select", {
    value: form.person,
    onChange: e => set("person", e.target.value)
  }, people.map(p => /*#__PURE__*/React.createElement("option", {
    key: p.id,
    value: p.id
  }, p.emoji, " ", p.name)))), /*#__PURE__*/React.createElement("div", {
    style: {
      display: "flex",
      gap: 10
    }
  }, /*#__PURE__*/React.createElement("div", {
    className: "field",
    style: {
      flex: 1
    }
  }, /*#__PURE__*/React.createElement("label", null, "Category"), /*#__PURE__*/React.createElement("select", {
    value: form.category,
    onChange: e => set("category", e.target.value)
  }, cats.map(c => /*#__PURE__*/React.createElement("option", {
    key: c.id,
    value: c.id
  }, c.name)))), /*#__PURE__*/React.createElement("div", {
    className: "field",
    style: {
      width: 90
    }
  }, /*#__PURE__*/React.createElement("label", null, "Month"), /*#__PURE__*/React.createElement("select", {
    value: form.month,
    onChange: e => set("month", Number(e.target.value))
  }, MONTHS.slice(1).map((m, i) => /*#__PURE__*/React.createElement("option", {
    key: m,
    value: i + 1
  }, m)))), /*#__PURE__*/React.createElement("div", {
    className: "field",
    style: {
      width: 84
    }
  }, /*#__PURE__*/React.createElement("label", null, "Year"), /*#__PURE__*/React.createElement("input", {
    type: "number",
    value: form.year,
    onChange: e => set("year", Number(e.target.value))
  }))), /*#__PURE__*/React.createElement("div", {
    style: {
      display: "flex",
      gap: 10
    }
  }, /*#__PURE__*/React.createElement("div", {
    className: "field",
    style: {
      flex: 1
    }
  }, /*#__PURE__*/React.createElement("label", null, "Status"), /*#__PURE__*/React.createElement("select", {
    value: form.status,
    onChange: e => set("status", e.target.value)
  }, STATUSES.map(s => /*#__PURE__*/React.createElement("option", {
    key: s.id,
    value: s.id
  }, s.label)))), /*#__PURE__*/React.createElement("div", {
    className: "field",
    style: {
      width: 130
    }
  }, /*#__PURE__*/React.createElement("label", null, "Target count"), /*#__PURE__*/React.createElement("input", {
    type: "number",
    min: "0",
    value: form.target || 0,
    onChange: e => set("target", Math.max(0, Number(e.target.value)))
  }))), form.target > 0 && /*#__PURE__*/React.createElement("div", {
    className: "field"
  }, /*#__PURE__*/React.createElement("label", null, "Progress (of ", form.target, ")"), /*#__PURE__*/React.createElement("input", {
    type: "number",
    min: "0",
    max: form.target,
    value: form.progress || 0,
    onChange: e => set("progress", Math.max(0, Math.min(form.target, Number(e.target.value))))
  })), /*#__PURE__*/React.createElement("div", {
    className: "field"
  }, /*#__PURE__*/React.createElement("label", null, "Note (optional)"), /*#__PURE__*/React.createElement("textarea", {
    value: form.note,
    onChange: e => set("note", e.target.value),
    placeholder: "Any detail or target\u2026"
  })), /*#__PURE__*/React.createElement("div", {
    className: "modal-actions"
  }, !isNew && /*#__PURE__*/React.createElement("button", {
    className: "danger",
    onClick: () => {
      if (confirm("Delete this goal?")) {
        onDelete(goal.id);
        onCancel();
      }
    }
  }, "Delete"), /*#__PURE__*/React.createElement("span", {
    className: "spacer"
  }), /*#__PURE__*/React.createElement("button", {
    onClick: onCancel
  }, "Cancel"), /*#__PURE__*/React.createElement("button", {
    className: "primary",
    disabled: !form.title.trim(),
    onClick: () => onSave({
      ...form,
      title: form.title.trim()
    })
  }, isNew ? "Add" : "Save"))));
}

// Paste a JSON array of goals, e.g.
//   [{"year":2027,"category":"personal","title":"Go to Japan"},
//    {"year":2027,"category":"personal","title":"Read 12 Books","target":12}]
// Optional fields: note, target, status, month (12-month goals only).
function ImportModal({
  cats,
  horizon,
  personName,
  onImport,
  onClose
}) {
  const [text, setText] = useState("");
  const [result, setResult] = useState(null);
  const catIds = cats.map(c => c.id);
  let list = null,
    error = "";
  if (text.trim()) {
    try {
      const v = JSON.parse(text);
      if (!Array.isArray(v)) error = "Expected a list: [ {...}, {...} ]";else {
        const bad = v.findIndex(g => !g || !String(g.title || "").trim() || !catIds.includes(g.category));
        if (bad >= 0) error = "Goal #" + (bad + 1) + " needs a title and a category (" + catIds.join(", ") + ").";else list = v;
      }
    } catch (e) {
      error = "That isn't valid JSON — check for a missing comma or quote.";
    }
  }
  return /*#__PURE__*/React.createElement("div", {
    className: "overlay",
    onClick: onClose
  }, /*#__PURE__*/React.createElement("div", {
    className: "modal",
    onClick: e => e.stopPropagation()
  }, /*#__PURE__*/React.createElement("h3", null, "Import ", horizon === "5y" ? "five-year" : "twelve-month", " goals for ", personName), result ? /*#__PURE__*/React.createElement("p", null, "Added ", result.added, " goal", result.added === 1 ? "" : "s", result.skipped ? " (" + result.skipped + " already existed and were skipped)" : "", ".") : /*#__PURE__*/React.createElement("div", {
    className: "field"
  }, /*#__PURE__*/React.createElement("label", null, "Paste goals (JSON list)"), /*#__PURE__*/React.createElement("textarea", {
    className: "import-text",
    value: text,
    onChange: e => setText(e.target.value),
    placeholder: "[{\"year\": 2027, \"category\": \"personal\", \"title\": \"Go to Japan\"}]"
  }), error && /*#__PURE__*/React.createElement("div", {
    className: "import-err"
  }, error), list && /*#__PURE__*/React.createElement("div", {
    className: "import-ok"
  }, "Ready to import ", list.length, " goal", list.length === 1 ? "" : "s", ".")), /*#__PURE__*/React.createElement("div", {
    className: "modal-actions"
  }, /*#__PURE__*/React.createElement("span", {
    className: "spacer"
  }), /*#__PURE__*/React.createElement("button", {
    onClick: onClose
  }, result ? "Close" : "Cancel"), !result && /*#__PURE__*/React.createElement("button", {
    className: "primary",
    disabled: !list,
    onClick: () => setResult(onImport(list))
  }, "Import"))));
}

// "Who am I?": the life-story questionnaire (same layout as Why I work; answers are
// stored under "l_" keys), plus any answers saved against the previous Personal
// Operating System questions, kept in a collapsible panel so nothing is lost.
function WhoAmI({
  content,
  legacy,
  answers,
  onChange,
  name
}) {
  return /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement(WhyIWork, {
    content: content,
    answers: answers,
    onChange: onChange,
    prefix: "l_"
  }), /*#__PURE__*/React.createElement(LegacyWhoAmI, {
    content: legacy,
    answers: answers,
    onChange: onChange,
    name: name
  }));
}
function LegacyWhoAmI({
  content,
  answers,
  onChange,
  name
}) {
  if (!content) return null;
  const items = [];
  content.layers.forEach(layer => layer.sections.forEach(s => {
    items.push({
      key: "q" + s.n,
      label: s.n + ". " + s.title + " — " + s.question
    });
    s.questions.forEach((q, i) => {
      if (!(s.dropFirst && i === 0)) items.push({
        key: "s" + s.n + "_q" + i,
        label: s.n + ". " + q
      });
    });
  }));
  items.push({
    key: "notes",
    label: "Anything else"
  });
  const filled = items.filter(it => String(answers[it.key] || "").trim());
  if (!filled.length) return null;
  return /*#__PURE__*/React.createElement("details", {
    className: "whoami legacy-answers"
  }, /*#__PURE__*/React.createElement("summary", null, name, "'s earlier answers (", filled.length, "), from the previous \u201CPersonal Operating System\u201D questions"), /*#__PURE__*/React.createElement("p", {
    className: "legacy-note"
  }, "Kept so nothing is lost. Copy anything useful into the new sections above; edits here still save."), filled.map(it => /*#__PURE__*/React.createElement("div", {
    className: "ww-sub",
    key: it.key
  }, /*#__PURE__*/React.createElement("label", {
    className: "ww-sub-label"
  }, it.label), /*#__PURE__*/React.createElement("textarea", {
    className: "wa-input ww-input",
    value: answers[it.key] || "",
    onChange: e => onChange(it.key, e.target.value)
  }))));
}

// A summary card built from the person's own answers (nothing personal lives in the repo).
// cfg.blocks: [{ key, label, empty, style: "chips" | "quote" | "list" | "text" }]; cfg.extras: [{ key, label }].
function LiveSummary({
  cfg,
  answers,
  prefix
}) {
  const get = k => String(answers[prefix + k] || "").trim();
  const items = (t, sep) => t.split(sep).map(v => v.replace(/^\s*(\d+[.)]|[-•*])\s*/, "").trim()).filter(Boolean);
  const extras = (cfg.extras || []).map(x => ({
    ...x,
    text: get(x.key)
  })).filter(x => x.text);
  const block = b => {
    const t = get(b.key);
    let body;
    if (!t) body = /*#__PURE__*/React.createElement("p", {
      className: "ls-empty"
    }, b.empty);else if (b.style === "chips") body = /*#__PURE__*/React.createElement("div", {
      className: "ls-values"
    }, items(t, /[\n,;]+/).map((v, i) => /*#__PURE__*/React.createElement("span", {
      className: "ls-value",
      key: i
    }, v)));else if (b.style === "list") body = /*#__PURE__*/React.createElement("ol", {
      className: "ls-list"
    }, items(t, /\n+/).map((v, i) => /*#__PURE__*/React.createElement("li", {
      key: i
    }, v)));else if (b.style === "quote") body = /*#__PURE__*/React.createElement("div", {
      className: "ls-quote"
    }, "\u201C", t, "\u201D");else body = /*#__PURE__*/React.createElement("p", {
      className: "ls-text"
    }, t);
    return /*#__PURE__*/React.createElement("div", {
      className: "ls-block",
      key: b.key
    }, /*#__PURE__*/React.createElement("div", {
      className: "ls-label"
    }, b.label), body);
  };
  return /*#__PURE__*/React.createElement("section", {
    className: "ww-summary live-summary"
  }, /*#__PURE__*/React.createElement("h3", null, cfg.title), /*#__PURE__*/React.createElement("p", {
    className: "ww-summary-intro"
  }, cfg.intro), cfg.blocks.map(block), extras.length ? /*#__PURE__*/React.createElement("ul", {
    className: "ww-summary-list ls-extras"
  }, extras.map(x => /*#__PURE__*/React.createElement("li", {
    key: x.key
  }, /*#__PURE__*/React.createElement("strong", null, x.label), " \u2014 ", x.text))) : null);
}

// Goals | Plan | Year-in-review switch under the Twelve Month Goals for the selected year.
function YearViews({
  year,
  view,
  setView
}) {
  return /*#__PURE__*/React.createElement("div", {
    className: "year-views"
  }, /*#__PURE__*/React.createElement("button", {
    className: view === "goals" ? "active" : "",
    onClick: () => setView("goals")
  }, year, " Goals"), /*#__PURE__*/React.createElement("button", {
    className: view === "plan" ? "active" : "",
    onClick: () => setView("plan")
  }, "Plan ", year), /*#__PURE__*/React.createElement("button", {
    className: view === "review" ? "active" : "",
    onClick: () => setView("review")
  }, year, " in Review"));
}

// Scoreboard of the year's goals by pillar, shown at the top of the review.
function YearGlance({
  year,
  goals,
  cats
}) {
  const rows = cats.map(c => {
    const g = goals.filter(x => x.category === c.id);
    return {
      c,
      total: g.length,
      done: g.filter(x => x.status === "done").length,
      missed: g.filter(x => x.status === "missed").length
    };
  }).filter(r => r.total);
  const total = goals.length,
    done = goals.filter(x => x.status === "done").length;
  return /*#__PURE__*/React.createElement("section", {
    className: "ww-summary year-glance"
  }, /*#__PURE__*/React.createElement("h3", null, year, " scoreboard"), total ? /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement("p", {
    className: "ww-summary-intro"
  }, done, " of ", total, " goals done (", Math.round(done / total * 100), "%). Use this as a prompt, not a verdict."), /*#__PURE__*/React.createElement("div", {
    className: "yg-rows"
  }, rows.map(r => /*#__PURE__*/React.createElement("div", {
    className: "yg-row",
    key: r.c.id
  }, /*#__PURE__*/React.createElement("span", {
    className: "yg-name"
  }, /*#__PURE__*/React.createElement("span", {
    className: "dot",
    style: {
      background: r.c.color
    }
  }), r.c.name), /*#__PURE__*/React.createElement("span", {
    className: "yg-bar"
  }, /*#__PURE__*/React.createElement("i", {
    style: {
      width: r.done / r.total * 100 + "%",
      background: r.c.color
    }
  })), /*#__PURE__*/React.createElement("span", {
    className: "yg-num"
  }, r.done, "/", r.total, " done", r.missed ? " · " + r.missed + " missed" : ""))))) : /*#__PURE__*/React.createElement("p", {
    className: "ww-summary-intro"
  }, "No goals recorded for ", year, ". You can still reflect on the year."));
}
function WhyIWork({
  content,
  answers,
  onChange,
  prefix = "",
  top = null
}) {
  const [importing, setImporting] = useState(false);
  const [raw, setRaw] = useState("");
  const [msg, setMsg] = useState("");
  if (!content) return null;
  // Paste answers written elsewhere as JSON: { "s1_q0": "…", "s1_name": "…", "closing": "…" }.
  const validKeys = new Set(["closing"]);
  content.parts.forEach(part => part.sections.forEach(s => {
    const id = s.id || s.n;
    s.subs.forEach((_, i) => validKeys.add("s" + id + "_q" + i));
    validKeys.add("s" + id + "_name");
  }));
  function doImport() {
    let obj;
    try {
      obj = JSON.parse(raw);
    } catch (e) {
      setMsg("That isn't valid JSON.");
      return;
    }
    if (!obj || typeof obj !== "object" || Array.isArray(obj)) {
      setMsg("Paste answers as { \"s1_q0\": \"…\" }.");
      return;
    }
    const entries = Object.entries(obj).filter(([k, v]) => validKeys.has(k) && typeof v === "string" && v.trim());
    const unknown = Object.keys(obj).filter(k => !validKeys.has(k));
    if (!entries.length) {
      setMsg("No answers matched this questionnaire.");
      return;
    }
    const overwrite = entries.filter(([k, v]) => String(answers[prefix + k] || "").trim() && answers[prefix + k] !== v);
    if (overwrite.length && !confirm(overwrite.length + " answer" + (overwrite.length === 1 ? " already has" : "s already have") + " different text. Replace " + (overwrite.length === 1 ? "it" : "them") + " with the imported answers?")) return;
    entries.forEach(([k, v]) => onChange(prefix + k, v));
    onChange(prefix + "updatedAt", Date.now());
    setMsg("Imported " + entries.length + " answer" + (entries.length === 1 ? "" : "s") + "." + (unknown.length ? " Skipped " + unknown.length + " that didn't match a question." : ""));
    setRaw("");
  }
  const field = (key, placeholder) => /*#__PURE__*/React.createElement("textarea", {
    className: "wa-input ww-input",
    value: answers[prefix + key] || "",
    onChange: e => {
      onChange(prefix + key, e.target.value);
      onChange(prefix + "updatedAt", Date.now());
    },
    placeholder: placeholder || "Your answer…"
  });
  // Falls back to when the questionnaire was first completed, for answers saved before stamps existed.
  const stamp = answers[prefix + "updatedAt"] || (content.completedOn ? Date.parse(content.completedOn) : 0);
  const stampText = stamp ? new Date(stamp).toLocaleString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit"
  }) : "Not dated yet";
  return /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement("div", {
    className: "whoami whywork ww-top"
  }, /*#__PURE__*/React.createElement("div", {
    className: "whoami-head"
  }, /*#__PURE__*/React.createElement("div", {
    className: "ww-head-row"
  }, /*#__PURE__*/React.createElement("h2", null, content.title), /*#__PURE__*/React.createElement("span", {
    className: "ww-stamp",
    title: stamp ? "Last time you edited an answer in this questionnaire" : "The date appears the next time you edit an answer"
  }, "Last updated", /*#__PURE__*/React.createElement("strong", null, stampText))), /*#__PURE__*/React.createElement("p", null, content.intro), /*#__PURE__*/React.createElement("p", {
    className: "ww-howto"
  }, /*#__PURE__*/React.createElement("strong", null, "How to use:"), " ", content.howto), /*#__PURE__*/React.createElement("div", {
    className: "ww-import-row"
  }, /*#__PURE__*/React.createElement("button", {
    className: "btn-import",
    onClick: () => {
      setImporting(v => !v);
      setMsg("");
    }
  }, importing ? "Close import" : "Import answers"), !importing && msg ? /*#__PURE__*/React.createElement("span", {
    className: "b-import-note"
  }, msg) : null), importing && /*#__PURE__*/React.createElement("div", {
    className: "b-import ww-import"
  }, /*#__PURE__*/React.createElement("textarea", {
    className: "wa-input",
    value: raw,
    placeholder: "{ \"s1_q0\": \"Your answer\u2026\", \"s1_name\": \"\u2026\" }",
    onChange: e => setRaw(e.target.value)
  }), /*#__PURE__*/React.createElement("div", {
    className: "q-form-row"
  }, /*#__PURE__*/React.createElement("span", {
    className: "b-import-note"
  }, msg || "Paste answers as JSON. Blank answers are skipped; you'll be asked before any existing answer is replaced."), /*#__PURE__*/React.createElement("button", {
    className: "btn-add",
    disabled: !raw.trim(),
    onClick: () => {
      doImport();
    }
  }, "Import")))), content.summary ? /*#__PURE__*/React.createElement("section", {
    className: "ww-summary"
  }, /*#__PURE__*/React.createElement("h3", null, content.summary.title), /*#__PURE__*/React.createElement("p", {
    className: "ww-summary-intro"
  }, content.summary.intro), /*#__PURE__*/React.createElement("ul", {
    className: "ww-summary-list"
  }, content.summary.points.map((p, i) => /*#__PURE__*/React.createElement("li", {
    key: i
  }, /*#__PURE__*/React.createElement("strong", null, p.label), " \u2014 ", p.text))), /*#__PURE__*/React.createElement("div", {
    className: "ww-summary-compass"
  }, /*#__PURE__*/React.createElement("span", null, "Your compass, in your words"), "\u201C", content.summary.compass, "\u201D")) : null, top, content.liveSummary ? /*#__PURE__*/React.createElement(LiveSummary, {
    cfg: content.liveSummary,
    answers: answers,
    prefix: prefix
  }) : null), /*#__PURE__*/React.createElement("div", {
    className: "whoami whywork ww-questions"
  }, content.parts.map(part => /*#__PURE__*/React.createElement("section", {
    className: "ww-part",
    key: part.title
  }, /*#__PURE__*/React.createElement("h3", {
    className: "ww-part-title"
  }, part.title), part.sections.map(s => {
    const id = s.id || s.n;
    return /*#__PURE__*/React.createElement("div", {
      className: "wa-item ww-section",
      key: id
    }, /*#__PURE__*/React.createElement("div", {
      className: "wa-sec"
    }, /*#__PURE__*/React.createElement("span", {
      className: "os-num"
    }, s.n), /*#__PURE__*/React.createElement("span", {
      className: "wa-title"
    }, s.title)), /*#__PURE__*/React.createElement("div", {
      className: "ww-primary"
    }, s.primary), s.subs.map((sub, i) => /*#__PURE__*/React.createElement("div", {
      className: "ww-sub",
      key: i
    }, /*#__PURE__*/React.createElement("label", {
      className: "ww-sub-label"
    }, sub), field("s" + id + "_q" + i))), s.nameit ? /*#__PURE__*/React.createElement("div", {
      className: "ww-sub"
    }, /*#__PURE__*/React.createElement("label", {
      className: "ww-sub-label ww-nameit-label"
    }, "Name it: ", s.nameit), field("s" + id + "_name", "Name it…")) : null);
  }))), /*#__PURE__*/React.createElement("div", {
    className: "wa-item ww-section ww-closing"
  }, /*#__PURE__*/React.createElement("div", {
    className: "ww-primary"
  }, content.closing), field("closing", content.closingPlaceholder || "One sentence — no job title…")), /*#__PURE__*/React.createElement("section", {
    className: "wordbank"
  }, /*#__PURE__*/React.createElement("h3", {
    className: "ww-part-title"
  }, "Word bank"), content.wordbank.map(g => /*#__PURE__*/React.createElement("div", {
    className: "wb-row",
    key: g.label
  }, /*#__PURE__*/React.createElement("span", {
    className: "wb-label"
  }, g.label), /*#__PURE__*/React.createElement("div", {
    className: "wb-chips"
  }, g.words.map(w => /*#__PURE__*/React.createElement("span", {
    className: "wb-chip",
    key: w
  }, w))))))));
}
function Quotes({
  quotes,
  setQuotes
}) {
  const blank = {
    text: "",
    author: ""
  };
  const [form, setForm] = useState(blank);
  const [editId, setEditId] = useState(null);
  const canSave = form.text.trim().length > 0;
  function save() {
    if (!canSave) return;
    const q = {
      text: form.text.trim(),
      author: form.author.trim()
    };
    if (editId) setQuotes(list => list.map(x => x.id === editId ? {
      ...x,
      ...q
    } : x));else setQuotes(list => [{
      ...q,
      id: "q-" + Date.now() + "-" + Math.floor(Math.random() * 1e4),
      added: Date.now()
    }, ...list]);
    setForm(blank);
    setEditId(null);
  }
  function edit(q) {
    setForm({
      text: q.text,
      author: q.author || ""
    });
    setEditId(q.id);
    window.scrollTo({
      top: 0,
      behavior: "smooth"
    });
  }
  function remove(id) {
    if (confirm("Delete this quote?")) setQuotes(list => list.filter(x => x.id !== id));
  }
  return /*#__PURE__*/React.createElement("div", {
    className: "whoami quotes"
  }, /*#__PURE__*/React.createElement("div", {
    className: "whoami-head"
  }, /*#__PURE__*/React.createElement("h2", null, "Quotes"), /*#__PURE__*/React.createElement("p", null, "Words worth keeping \u2014 the lines that shape how you think, work and live.")), /*#__PURE__*/React.createElement("div", {
    className: "q-form"
  }, /*#__PURE__*/React.createElement("textarea", {
    className: "wa-input",
    value: form.text,
    placeholder: "Type or paste a quote\u2026",
    onChange: e => setForm(f => ({
      ...f,
      text: e.target.value
    }))
  }), /*#__PURE__*/React.createElement("div", {
    className: "q-form-row"
  }, /*#__PURE__*/React.createElement("input", {
    className: "wa-input q-author-input",
    value: form.author,
    placeholder: "Who said it? (optional)",
    onChange: e => setForm(f => ({
      ...f,
      author: e.target.value
    })),
    onKeyDown: e => {
      if (e.key === "Enter") save();
    }
  }), editId && /*#__PURE__*/React.createElement("button", {
    className: "btn-import",
    onClick: () => {
      setForm(blank);
      setEditId(null);
    }
  }, "Cancel"), /*#__PURE__*/React.createElement("button", {
    className: "btn-add",
    disabled: !canSave,
    onClick: save
  }, editId ? "Save" : "+ Add quote"))), quotes.length === 0 ? /*#__PURE__*/React.createElement("div", {
    className: "empty"
  }, /*#__PURE__*/React.createElement("div", {
    className: "big"
  }, "\uD83D\uDCAC"), /*#__PURE__*/React.createElement("div", null, "No quotes yet \u2014 add your first one above.")) : /*#__PURE__*/React.createElement("div", {
    className: "q-list"
  }, quotes.map(q => /*#__PURE__*/React.createElement("figure", {
    className: "q-card" + (q.id === editId ? " editing" : ""),
    key: q.id
  }, /*#__PURE__*/React.createElement("blockquote", null, "\u201C", q.text, "\u201D"), q.author && /*#__PURE__*/React.createElement("figcaption", null, "\u2014 ", q.author), /*#__PURE__*/React.createElement("div", {
    className: "q-actions"
  }, /*#__PURE__*/React.createElement("button", {
    onClick: () => edit(q)
  }, "Edit"), /*#__PURE__*/React.createElement("button", {
    className: "q-del",
    onClick: () => remove(q.id)
  }, "Delete"))))));
}

// My Passion for anyone but Matthew: no completion date or summary of his, and
// prompts that name his employer made general.
let _genericWork = null;
function genericWork() {
  if (_genericWork) return _genericWork;
  const swaps = [[/Before Dynatrace:/g, "Early working years:"], [/Early Dynatrace: Remember when everything was new\. What excited you, and what did you believe the company could become\?/g, "A fresh start: Remember a job or role when everything was new. What excited you, and what did you believe it could become?"], [/what Dynatrace stood for/g, "what a workplace stood for"], [/Dynatrace/g, "your workplace"]];
  const walk = v => typeof v === "string" ? swaps.reduce((t, [a, b]) => t.replace(a, b), v) : Array.isArray(v) ? v.map(walk) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x)])) : v;
  _genericWork = {
    ...walk(window.WORK_CONTENT),
    completedOn: null,
    summary: null
  };
  return _genericWork;
}

// ---------- Quarterly rewards ----------
// One small reward per pillar per quarter, earned only when every goal in that pillar
// due that quarter is done. Stored in plan[person][year].rewards["Q1|fitness"] = { text, claimed }.
const QUARTERS = [{
  q: 1,
  label: "Q1",
  months: "Jan–Mar"
}, {
  q: 2,
  label: "Q2",
  months: "Apr–Jun"
}, {
  q: 3,
  label: "Q3",
  months: "Jul–Sep"
}, {
  q: 4,
  label: "Q4",
  months: "Oct–Dec"
}];
const quarterOf = m => Math.min(4, Math.max(1, Math.ceil((Number(m) || 1) / 3)));
function rewardState(goals, catId, q) {
  const g = goals.filter(x => x.category === catId && quarterOf(x.month) === q);
  const done = g.filter(x => x.status === "done").length;
  return {
    total: g.length,
    done,
    earned: g.length > 0 && done === g.length
  };
}
function Rewards({
  year,
  cats,
  goals,
  rewards,
  setRewards,
  editable,
  onSetUp
}) {
  const rows = editable ? cats : cats.filter(c => goals.some(x => x.category === c.id) || QUARTERS.some(Q => (rewards[Q.label + "|" + c.id] || {}).text));
  const setCell = (key, patch) => setRewards(r => ({
    ...r,
    [key]: {
      ...(r[key] || {}),
      ...patch
    }
  }));
  let set = 0,
    earned = 0,
    claimed = 0;
  rows.forEach(c => QUARTERS.forEach(Q => {
    const r = rewards[Q.label + "|" + c.id] || {};
    const st = rewardState(goals, c.id, Q.q);
    if (String(r.text || "").trim()) set++;
    if (st.earned) earned++;
    if (r.claimed) claimed++;
  }));
  if (!editable && !set) {
    return /*#__PURE__*/React.createElement("div", {
      className: "rw-card rw-empty"
    }, /*#__PURE__*/React.createElement("span", null, "\uD83C\uDF81 ", /*#__PURE__*/React.createElement("strong", null, "Rewards for ", year, ":"), " earn a small treat each quarter for every pillar you complete."), onSetUp ? /*#__PURE__*/React.createElement("button", {
      className: "btn-import",
      onClick: onSetUp
    }, "Set up rewards") : null);
  }
  return /*#__PURE__*/React.createElement("section", {
    className: "rw-card" + (editable ? " rw-edit" : "")
  }, /*#__PURE__*/React.createElement("div", {
    className: "rw-head"
  }, /*#__PURE__*/React.createElement("h3", null, "\uD83C\uDF81 ", year, " rewards"), /*#__PURE__*/React.createElement("span", {
    className: "rw-tally"
  }, claimed, " claimed \xB7 ", earned, " earned \xB7 ", set, " set")), /*#__PURE__*/React.createElement("p", {
    className: "rw-intro"
  }, editable ? "Pick a small treat for each pillar, each quarter. You only get it when every goal in that pillar due that quarter is ticked done, so the reward is earned, not just bought." : "Tick every goal in a pillar for the quarter to unlock its reward."), /*#__PURE__*/React.createElement("div", {
    className: "rw-grid",
    style: {
      gridTemplateColumns: "minmax(120px, 180px) repeat(4, minmax(120px, 1fr))"
    }
  }, /*#__PURE__*/React.createElement("div", null), QUARTERS.map(Q => /*#__PURE__*/React.createElement("div", {
    className: "rw-qhead",
    key: Q.q
  }, Q.label, /*#__PURE__*/React.createElement("span", null, Q.months))), rows.map(c => /*#__PURE__*/React.createElement(React.Fragment, {
    key: c.id
  }, /*#__PURE__*/React.createElement("div", {
    className: "rw-pillar"
  }, /*#__PURE__*/React.createElement("span", {
    className: "dot",
    style: {
      background: c.color
    }
  }), c.name), QUARTERS.map(Q => {
    const key = Q.label + "|" + c.id;
    const r = rewards[key] || {};
    const st = rewardState(goals, c.id, Q.q);
    const text = String(r.text || "").trim();
    const status = r.claimed ? "claimed" : st.earned ? "earned" : st.total ? "locked" : "none";
    return /*#__PURE__*/React.createElement("div", {
      className: "rw-cell rw-" + status,
      key: key
    }, editable ? /*#__PURE__*/React.createElement("input", {
      className: "rw-input",
      value: r.text || "",
      placeholder: "A small treat\u2026",
      onChange: e => setCell(key, {
        text: e.target.value
      })
    }) : /*#__PURE__*/React.createElement("div", {
      className: "rw-text"
    }, text || /*#__PURE__*/React.createElement("em", null, "No reward set")), /*#__PURE__*/React.createElement("div", {
      className: "rw-status"
    }, status === "claimed" ? /*#__PURE__*/React.createElement(React.Fragment, null, "\u2713 Claimed ", /*#__PURE__*/React.createElement("button", {
      className: "rw-undo",
      onClick: () => setCell(key, {
        claimed: false
      })
    }, "Undo")) : status === "earned" ? text ? /*#__PURE__*/React.createElement("button", {
      className: "rw-claim",
      onClick: () => setCell(key, {
        claimed: true,
        claimedAt: Date.now()
      })
    }, "\uD83C\uDF89 Earned \u2014 claim it") : "🎉 Earned" : status === "locked" ? "🔒 " + st.done + "/" + st.total + " goals done" : "No goals this quarter"));
  })))));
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
  const rhythm = target ? g.rhythm || "spread" : g.rhythm === "monthly" ? "monthly" : "quarterly";
  if (rhythm === "monthly") months = Array.from({
    length: span
  }, (_, i) => start + i);else if (rhythm === "quarterly") {
    months = QUARTER_ENDS.filter(m => m >= start && m <= end);
    if (!months.length || months[months.length - 1] !== end) months.push(end);
  } else {
    const k = Math.max(1, Math.min(target, span));
    months = Array.from({
      length: k
    }, (_, i) => start - 1 + Math.ceil((i + 1) * span / k));
  }
  months = Array.from(new Set(months)).sort((a, b) => a - b);
  return months.map((m, i) => ({
    month: m,
    final: i === months.length - 1,
    cum: target ? rhythm === "spread" && target <= span ? i + 1 : Math.round(target * (m - start + 1) / span) : 0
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
function PlanView({
  year,
  cats,
  kid,
  plan,
  setPlan,
  prevReview,
  prevGoals,
  openPrevReview,
  onAddGoals,
  existing,
  rewardsCard
}) {
  const content = (kid ? window.KIDS_PLAN_CONTENT : window.PLAN_CONTENT)(year, cats);
  const answers = plan.answers || {};
  const goals = Array.isArray(plan.goals) ? plan.goals : [];
  const [result, setResult] = useState(null);
  const setAnswer = (key, value) => setPlan(p => ({
    ...p,
    answers: {
      ...(p.answers || {}),
      [key]: value
    }
  }));
  const setGoalsP = fn => setPlan(p => ({
    ...p,
    goals: fn(Array.isArray(p.goals) ? p.goals : [])
  }));
  const updateGoal = (id, patch) => setGoalsP(gs => gs.map(g => g.id === id ? {
    ...g,
    ...patch
  } : g));
  // A drafted goal like "Go to the beach 6 times" becomes title "Go to the beach", 6, "times".
  const parseDraft = t => {
    const m = String(t || "").match(/^(.*\S)\s+(\d[\d,]*)\s+([A-Za-z]+)$/);
    if (m) return {
      title: m[1],
      target: m[2].replace(/,/g, ""),
      unit: m[3]
    };
    // Otherwise leave the number in the title ("Run 5 km every week" is not 5 of something).
    return {
      title: t || "",
      target: "",
      unit: ""
    };
  };
  const addGoal = (category, title) => setGoalsP(gs => [...gs, {
    id: "p-" + Date.now() + "-" + Math.floor(Math.random() * 1e4),
    category,
    target: "",
    unit: "",
    ...parseDraft(title),
    draft: title || "",
    rhythm: "spread",
    start: 1,
    end: 12,
    labels: {}
  }]);
  const removeGoal = id => {
    if (confirm("Remove this goal from the plan? Goals already added to your " + year + " timeline stay there.")) setGoalsP(gs => gs.filter(g => g.id !== id));
  };
  const field = (key, placeholder) => /*#__PURE__*/React.createElement("textarea", {
    className: "wa-input ww-input",
    value: answers[key] || "",
    placeholder: placeholder || "Your answer…",
    onChange: e => setAnswer(key, e.target.value)
  });
  // A past review answer shown under a question, with a button to copy it in.
  const hint = (fieldKey, h) => {
    const t = h && String(h.text || "").trim();
    if (!t) return null;
    const cur = String(answers[fieldKey] || "");
    const used = cur.includes(t);
    return /*#__PURE__*/React.createElement("div", {
      className: "plan-hint"
    }, /*#__PURE__*/React.createElement("span", {
      className: "plan-hint-label"
    }, h.label || "In your " + (year - 1) + " review"), /*#__PURE__*/React.createElement("span", {
      className: "plan-hint-text"
    }, t), !used && /*#__PURE__*/React.createElement("button", {
      className: "plan-hint-use",
      onClick: () => setAnswer(fieldKey, cur.trim() ? cur.trim() + "\n" + t : t)
    }, cur.trim() ? "Add this" : "Use this"));
  };
  const section = (sec, key, extra, hints, before) => /*#__PURE__*/React.createElement("div", {
    className: "wa-item ww-section",
    key: key
  }, /*#__PURE__*/React.createElement("div", {
    className: "wa-sec"
  }, /*#__PURE__*/React.createElement("span", {
    className: "os-num"
  }, sec.n), /*#__PURE__*/React.createElement("span", {
    className: "wa-title"
  }, sec.title)), /*#__PURE__*/React.createElement("div", {
    className: "ww-primary"
  }, sec.primary), before, sec.subs.map((sub, i) => /*#__PURE__*/React.createElement("div", {
    className: "ww-sub",
    key: i
  }, /*#__PURE__*/React.createElement("label", {
    className: "ww-sub-label"
  }, sub), hint(key + "_q" + i, hints && hints[i]), field(key + "_q" + i))), /*#__PURE__*/React.createElement("div", {
    className: "ww-sub"
  }, /*#__PURE__*/React.createElement("label", {
    className: "ww-sub-label ww-nameit-label"
  }, "Name it: ", sec.nameit), hint(key + "_name", hints && hints.name), field(key + "_name", "Name it…")), extra);
  const R = prevReview || {};
  const hasReview = Object.keys(R).some(k => k !== "updatedAt" && String(R[k] || "").trim());
  const prevYear = year - 1;
  const prevStats = cid => {
    const g = (prevGoals || []).filter(x => x.category === cid);
    return {
      total: g.length,
      done: g.filter(x => x.status === "done"),
      missed: g.filter(x => x.status === "missed"),
      open: g.filter(x => x.status !== "done" && x.status !== "missed")
    };
  };
  const goalLesson = [R.s5_q1 && "What slipped and why: " + String(R.s5_q1).trim(), R.s5_name && "Lesson: " + String(R.s5_name).trim()].filter(Boolean).join("\n");
  const ready = goals.filter(g => String(g.title || "").trim());
  const toAdd = [];
  ready.forEach(g => {
    const target = Math.floor(Number(g.target) || 0);
    planMilestones(g).forEach((ms, i) => toAdd.push({
      category: g.category,
      year,
      month: ms.month,
      title: milestoneTitle(g, ms, i),
      target: ms.final && target ? target : 0,
      note: ms.final ? "Yearly goal" : "Milestone toward: " + String(g.title).trim() + (target ? " (" + target + (g.unit ? " " + g.unit : "") + " by " + MONTHS[Number(g.end) || 12] + ")" : "")
    }));
  });
  const have = new Set(existing.map(x => x.category + "|" + String(x.title).trim().toLowerCase()));
  const fresh = toAdd.filter(x => !have.has(x.category + "|" + x.title.trim().toLowerCase())).length;
  const stamp = plan.updatedAt ? new Date(plan.updatedAt).toLocaleString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit"
  }) : "Not started";
  const learnings = [[prevYear + " in a word", R.s1_name], [kid ? "Biggest thing I learned" : "Biggest lesson", R.s2_name], [kid ? "How happy I was with the year" : "Overall fulfilment", R.s4_q0], [kid ? "Went best / needs more love" : "Strongest pillar / needs care", R.s3_name], [kid ? "What I learned about goals" : "Goal-setting lesson", R.s5_name], ["Keep", R.s6_q0], ["Stop", R.s6_q1], ["Start", R.s6_q2], ["The change that matters most", R.s6_name]].filter(x => String(x[1] || "").trim());
  const prevTotal = (prevGoals || []).length,
    prevDone = (prevGoals || []).filter(x => x.status === "done").length;
  return /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement("div", {
    className: "whoami whywork ww-top"
  }, /*#__PURE__*/React.createElement("div", {
    className: "whoami-head"
  }, /*#__PURE__*/React.createElement("div", {
    className: "ww-head-row"
  }, /*#__PURE__*/React.createElement("h2", null, content.title), /*#__PURE__*/React.createElement("span", {
    className: "ww-stamp"
  }, "Last updated", /*#__PURE__*/React.createElement("strong", null, stamp))), /*#__PURE__*/React.createElement("p", null, content.intro), /*#__PURE__*/React.createElement("p", {
    className: "ww-howto"
  }, /*#__PURE__*/React.createElement("strong", null, "How to use:"), " ", content.howto)), /*#__PURE__*/React.createElement("section", {
    className: "ww-summary plan-prev"
  }, /*#__PURE__*/React.createElement("h3", null, "Learnings from ", prevYear), prevTotal ? /*#__PURE__*/React.createElement("p", {
    className: "ww-summary-intro"
  }, prevYear, " goals: ", prevDone, " of ", prevTotal, " done (", Math.round(prevDone / prevTotal * 100), "%). Each pillar below shows how it went.") : null, hasReview ? learnings.length ? /*#__PURE__*/React.createElement("div", {
    className: "plan-learn"
  }, learnings.map(([l, t]) => /*#__PURE__*/React.createElement("div", {
    className: "plan-learn-item",
    key: l
  }, /*#__PURE__*/React.createElement("div", {
    className: "ls-label"
  }, l), /*#__PURE__*/React.createElement("div", {
    className: "plan-pre"
  }, t)))) : null : /*#__PURE__*/React.createElement("p", {
    className: "ww-summary-intro"
  }, "You haven't done the ", prevYear, " review yet. Doing it first means your lessons, pillar scores and draft goals show up here to build on.", openPrevReview ? /*#__PURE__*/React.createElement(React.Fragment, null, " ", /*#__PURE__*/React.createElement("button", {
    className: "btn-import plan-open-review",
    onClick: openPrevReview
  }, "Open the ", prevYear, " review")) : null), hasReview ? /*#__PURE__*/React.createElement("p", {
    className: "ww-summary-intro plan-note"
  }, "Your review answers also appear under the matching questions below. Tap Use this to bring one in.") : null), /*#__PURE__*/React.createElement("section", {
    className: "ww-summary live-summary plan-summary"
  }, /*#__PURE__*/React.createElement("h3", null, "Your ", year, " plan at a glance"), answers.s1_name ? /*#__PURE__*/React.createElement("div", {
    className: "ls-block"
  }, /*#__PURE__*/React.createElement("div", {
    className: "ls-label"
  }, "Theme"), /*#__PURE__*/React.createElement("div", {
    className: "ls-quote"
  }, "\u201C", answers.s1_name, "\u201D")) : null, cats.map(c => {
    const gs = ready.filter(g => g.category === c.id);
    return /*#__PURE__*/React.createElement("div", {
      className: "plan-sum-row",
      key: c.id
    }, /*#__PURE__*/React.createElement("span", {
      className: "yg-name"
    }, /*#__PURE__*/React.createElement("span", {
      className: "dot",
      style: {
        background: c.color
      }
    }), c.name), /*#__PURE__*/React.createElement("span", {
      className: "plan-sum-goals"
    }, gs.length ? gs.map(g => {
      const t = Math.floor(Number(g.target) || 0);
      return /*#__PURE__*/React.createElement("span", {
        className: "plan-sum-goal",
        key: g.id
      }, g.title, t ? " — " + t + (g.unit ? " " + g.unit : "") : "", " ", /*#__PURE__*/React.createElement("em", null, "\xB7 ", planMilestones(g).length, " milestones"));
    }) : /*#__PURE__*/React.createElement("em", {
      className: "ls-empty"
    }, "No goal yet")));
  }), /*#__PURE__*/React.createElement("div", {
    className: "plan-add"
  }, /*#__PURE__*/React.createElement("button", {
    className: "btn-add",
    disabled: !fresh,
    onClick: () => setResult(onAddGoals(toAdd))
  }, fresh ? "Add " + fresh + " milestone" + (fresh === 1 ? "" : "s") + " to " + year + " goals" : toAdd.length ? "All milestones added" : "Add goals below first"), /*#__PURE__*/React.createElement("span", {
    className: "b-import-note"
  }, result ? "Added " + result.added + (result.skipped ? ", " + result.skipped + " already there" : "") + ". Switch to " + year + " Goals to see them." : "Milestones land in your " + year + " timeline in their months. Already-added ones are skipped.")))), /*#__PURE__*/React.createElement("div", {
    className: "whoami whywork ww-questions"
  }, /*#__PURE__*/React.createElement("section", {
    className: "ww-part"
  }, /*#__PURE__*/React.createElement("h3", {
    className: "ww-part-title"
  }, "Part 1 \u2014 The Big Picture"), section(content.opening, "s1", null, {
    0: {
      text: R.s7_q1
    },
    1: {
      text: R.s7_q0
    },
    2: {
      text: R.s7_q2 || R.s6_q1,
      label: R.s7_q2 ? undefined : "Your " + prevYear + " Stop list"
    },
    name: {
      text: R.s7_name
    }
  })), /*#__PURE__*/React.createElement("section", {
    className: "ww-part"
  }, /*#__PURE__*/React.createElement("h3", {
    className: "ww-part-title"
  }, "Part 2 \u2014 Your Pillars: yearly goals and milestones"), content.pillars.map((pl, pi) => {
    const c = cats.find(x => x.id === pl.id);
    const ci = cats.findIndex(x => x.id === pl.id);
    const st = prevStats(pl.id);
    const draft = String(R["s8_q" + ci] || "").trim();
    const draftLines = draft.split(/\n+/).map(x => x.replace(/^[-•*\d.)\s]+/, "").trim()).filter(Boolean);
    const planned = new Set(goals.filter(g => g.category === pl.id).flatMap(g => [g.title, g.draft]).map(t => String(t || "").trim().toLowerCase()));
    const recap = st.total || R["s3_q" + ci] || draft ? /*#__PURE__*/React.createElement("div", {
      className: "plan-recap",
      style: {
        borderLeftColor: c.color
      }
    }, /*#__PURE__*/React.createElement("div", {
      className: "ls-label"
    }, pl.title, " in ", prevYear), st.total ? /*#__PURE__*/React.createElement("div", {
      className: "plan-recap-goals"
    }, /*#__PURE__*/React.createElement("strong", null, st.done.length, " of ", st.total, " goals done"), st.done.length ? /*#__PURE__*/React.createElement("span", {
      className: "plan-recap-done"
    }, "\u2713 ", st.done.map(x => x.title).join(" · ")) : null, st.missed.length ? /*#__PURE__*/React.createElement("span", {
      className: "plan-recap-missed"
    }, "\u2717 ", st.missed.map(x => x.title).join(" · ")) : null, st.open.length ? /*#__PURE__*/React.createElement("span", {
      className: "plan-recap-open"
    }, "\u25CB ", st.open.map(x => x.title).join(" · ")) : null) : null, R["s3_q" + ci] ? /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("span", {
      className: "plan-recap-k"
    }, "Your score and why:"), " ", /*#__PURE__*/React.createElement("span", {
      className: "plan-pre"
    }, R["s3_q" + ci])) : null, draftLines.length ? /*#__PURE__*/React.createElement("div", {
      className: "plan-recap-drafts"
    }, /*#__PURE__*/React.createElement("span", {
      className: "plan-recap-k"
    }, "Goals you drafted in your review:"), draftLines.map(d => planned.has(d.toLowerCase()) ? /*#__PURE__*/React.createElement("span", {
      className: "plan-draft added",
      key: d
    }, "\u2713 ", d) : /*#__PURE__*/React.createElement("button", {
      className: "plan-draft",
      key: d,
      onClick: () => addGoal(pl.id, d)
    }, "+ ", d))) : null) : null;
    return section(pl, "p_" + pl.id, /*#__PURE__*/React.createElement("div", {
      className: "plan-builder"
    }, /*#__PURE__*/React.createElement("div", {
      className: "ls-label"
    }, "Goals and milestones for ", pl.title), goals.filter(g => g.category === pl.id).map(g => /*#__PURE__*/React.createElement(PlanGoal, {
      key: g.id,
      g: g,
      color: c.color,
      onChange: patch => updateGoal(g.id, patch),
      onRemove: () => removeGoal(g.id)
    })), /*#__PURE__*/React.createElement("button", {
      className: "btn-import",
      onClick: () => addGoal(pl.id)
    }, "+ Add a ", pl.title, " goal")), {
      0: {
        text: R["s3_q" + ci],
        label: "Your " + prevYear + " score"
      },
      2: {
        text: goalLesson,
        label: "From your " + prevYear + " goal review"
      }
    }, recap);
  })), /*#__PURE__*/React.createElement("section", {
    className: "ww-part",
    id: "plan-rewards"
  }, /*#__PURE__*/React.createElement("h3", {
    className: "ww-part-title"
  }, "Part 3 \u2014 Rewards: earn your treats"), rewardsCard), /*#__PURE__*/React.createElement("section", {
    className: "ww-part"
  }, /*#__PURE__*/React.createElement("h3", {
    className: "ww-part-title"
  }, "Part 4 \u2014 Staying on Track"), section(content.closing, "s9", null, {
    2: {
      text: R.s6_q0,
      label: "What you said to keep doing"
    },
    name: {
      text: R.s6_name,
      label: "The change you said matters most"
    }
  }))));
}
function PlanGoal({
  g,
  color,
  onChange,
  onRemove
}) {
  const target = Math.floor(Number(g.target) || 0);
  const ms = planMilestones(g);
  const monthSel = (val, key) => /*#__PURE__*/React.createElement("select", {
    className: "wa-input plan-sel",
    value: val,
    onChange: e => onChange({
      [key]: Number(e.target.value)
    })
  }, MONTHS.slice(1).map((m, i) => /*#__PURE__*/React.createElement("option", {
    key: m,
    value: i + 1
  }, m)));
  return /*#__PURE__*/React.createElement("div", {
    className: "plan-goal",
    style: {
      borderLeftColor: color
    }
  }, /*#__PURE__*/React.createElement("div", {
    className: "plan-row"
  }, /*#__PURE__*/React.createElement("input", {
    className: "wa-input plan-title",
    value: g.title,
    placeholder: "Yearly goal, e.g. Go to the beach",
    onChange: e => onChange({
      title: e.target.value
    })
  }), /*#__PURE__*/React.createElement("input", {
    className: "wa-input plan-num",
    value: g.target,
    inputMode: "numeric",
    placeholder: "How many?",
    onChange: e => onChange({
      target: e.target.value.replace(/[^0-9]/g, "").slice(0, 7)
    })
  }), /*#__PURE__*/React.createElement("input", {
    className: "wa-input plan-unit",
    value: g.unit,
    placeholder: "Unit (optional)",
    onChange: e => onChange({
      unit: e.target.value
    })
  }), /*#__PURE__*/React.createElement("button", {
    className: "q-del plan-x",
    title: "Remove goal",
    onClick: onRemove
  }, "\u2715")), /*#__PURE__*/React.createElement("div", {
    className: "plan-row plan-opts"
  }, /*#__PURE__*/React.createElement("label", null, "Rhythm", /*#__PURE__*/React.createElement("select", {
    className: "wa-input plan-sel",
    value: target ? g.rhythm || "spread" : g.rhythm === "monthly" ? "monthly" : "quarterly",
    onChange: e => onChange({
      rhythm: e.target.value,
      labels: {}
    })
  }, target ? /*#__PURE__*/React.createElement("option", {
    value: "spread"
  }, "Spread ", Math.min(target, 12), " through the year") : null, /*#__PURE__*/React.createElement("option", {
    value: "monthly"
  }, "Monthly ", target ? "check-ins" : "steps"), /*#__PURE__*/React.createElement("option", {
    value: "quarterly"
  }, "Quarterly ", target ? "check-ins" : "steps"))), /*#__PURE__*/React.createElement("label", null, "From ", monthSel(g.start || 1, "start")), /*#__PURE__*/React.createElement("label", null, "to ", monthSel(g.end || 12, "end"))), String(g.title || "").trim() ? /*#__PURE__*/React.createElement("div", {
    className: "plan-ms"
  }, ms.map((m, i) => /*#__PURE__*/React.createElement("div", {
    className: "plan-m" + (m.final ? " final" : ""),
    key: m.month
  }, /*#__PURE__*/React.createElement("span", {
    className: "plan-m-month"
  }, MONTHS[m.month], m.final ? " · goal" : ""), /*#__PURE__*/React.createElement("input", {
    className: "plan-m-label",
    value: g.labels && g.labels[m.month] || "",
    placeholder: milestoneTitle({
      ...g,
      labels: {}
    }, m, i),
    onChange: e => onChange({
      labels: {
        ...(g.labels || {}),
        [m.month]: e.target.value
      }
    })
  })))) : /*#__PURE__*/React.createElement("p", {
    className: "ls-empty"
  }, "Name the goal to see its milestones."));
}

// Books read, grouped by year (newest first). books[person] = [{ id, title, author, year, added }].
function Books({
  books,
  setBooks
}) {
  const thisYear = new Date().getFullYear();
  const blank = {
    title: "",
    author: "",
    year: String(thisYear)
  };
  const [form, setForm] = useState(blank);
  const [editId, setEditId] = useState(null);
  const [importing, setImporting] = useState(false);
  const [raw, setRaw] = useState("");
  const [msg, setMsg] = useState("");
  const yr = parseInt(form.year, 10);
  const canSave = form.title.trim().length > 0 && yr > 1900 && yr < 3000;
  const newId = () => "b-" + Date.now() + "-" + Math.floor(Math.random() * 1e6);
  const keyOf = b => b.year + "|" + String(b.title).trim().toLowerCase();
  function save() {
    if (!canSave) return;
    const b = {
      title: form.title.trim(),
      author: form.author.trim(),
      year: yr
    };
    if (editId) setBooks(list => list.map(x => x.id === editId ? {
      ...x,
      ...b
    } : x));else setBooks(list => [...list, {
      ...b,
      id: newId(),
      added: Date.now()
    }]);
    setForm({
      ...blank,
      year: form.year
    });
    setEditId(null);
  }
  function edit(b) {
    setForm({
      title: b.title,
      author: b.author || "",
      year: String(b.year)
    });
    setEditId(b.id);
    window.scrollTo({
      top: 0,
      behavior: "smooth"
    });
  }
  function remove(id) {
    if (confirm("Delete this book?")) setBooks(list => list.filter(x => x.id !== id));
  }
  function doImport() {
    let list;
    try {
      list = JSON.parse(raw);
    } catch (e) {
      setMsg("That isn't valid JSON.");
      return;
    }
    if (!Array.isArray(list)) {
      setMsg("Paste a list: [ { \"title\": \"…\", \"year\": 2024 } ]");
      return;
    }
    let added = 0,
      skipped = 0;
    setBooks(cur => {
      const seen = new Set(cur.map(keyOf));
      const out = cur.slice();
      const now = Date.now();
      list.forEach((x, i) => {
        const b = {
          title: String(x && x.title || "").trim(),
          author: String(x && x.author || "").trim(),
          year: parseInt(x && x.year, 10)
        };
        if (!b.title || !(b.year > 1900)) {
          skipped++;
          return;
        }
        // The same title can be read again in a later year, so duplicates are checked per year.
        if (seen.has(keyOf(b))) {
          skipped++;
          return;
        }
        seen.add(keyOf(b));
        out.push({
          ...b,
          id: newId() + "-" + i,
          added: now,
          order: i
        });
        added++;
      });
      return out;
    });
    setMsg("Added " + added + (skipped ? ", skipped " + skipped + " (already there or missing a title/year)" : "") + ".");
    setRaw("");
  }
  const years = Array.from(new Set(books.map(b => b.year))).sort((a, b) => b - a);
  const inYear = y => books.filter(b => b.year === y).sort((a, b) => (a.added || 0) - (b.added || 0) || (a.order || 0) - (b.order || 0));
  return /*#__PURE__*/React.createElement("div", {
    className: "whoami books"
  }, /*#__PURE__*/React.createElement("div", {
    className: "whoami-head"
  }, /*#__PURE__*/React.createElement("div", {
    className: "ww-head-row"
  }, /*#__PURE__*/React.createElement("h2", null, "Books"), /*#__PURE__*/React.createElement("span", {
    className: "ww-stamp"
  }, "Total read", /*#__PURE__*/React.createElement("strong", null, books.length, " ", books.length === 1 ? "book" : "books"))), /*#__PURE__*/React.createElement("p", null, "Every book you've read, year by year.")), /*#__PURE__*/React.createElement("div", {
    className: "q-form-row b-form"
  }, /*#__PURE__*/React.createElement("input", {
    className: "wa-input b-title-input",
    value: form.title,
    placeholder: "Book title",
    onChange: e => setForm(f => ({
      ...f,
      title: e.target.value
    })),
    onKeyDown: e => {
      if (e.key === "Enter") save();
    }
  }), /*#__PURE__*/React.createElement("input", {
    className: "wa-input b-author-input",
    value: form.author,
    placeholder: "Author (optional)",
    onChange: e => setForm(f => ({
      ...f,
      author: e.target.value
    })),
    onKeyDown: e => {
      if (e.key === "Enter") save();
    }
  }), /*#__PURE__*/React.createElement("input", {
    className: "wa-input b-year-input",
    value: form.year,
    inputMode: "numeric",
    "aria-label": "Year read",
    onChange: e => setForm(f => ({
      ...f,
      year: e.target.value.replace(/[^0-9]/g, "").slice(0, 4)
    })),
    onKeyDown: e => {
      if (e.key === "Enter") save();
    }
  }), editId && /*#__PURE__*/React.createElement("button", {
    className: "btn-import",
    onClick: () => {
      setForm(blank);
      setEditId(null);
    }
  }, "Cancel"), /*#__PURE__*/React.createElement("button", {
    className: "btn-add",
    disabled: !canSave,
    onClick: save
  }, editId ? "Save" : "+ Add book"), !editId && /*#__PURE__*/React.createElement("button", {
    className: "btn-import",
    onClick: () => {
      setImporting(v => !v);
      setMsg("");
    }
  }, "Import")), importing && /*#__PURE__*/React.createElement("div", {
    className: "b-import"
  }, /*#__PURE__*/React.createElement("textarea", {
    className: "wa-input",
    value: raw,
    placeholder: "[ { \"title\": \"Atomic Habits\", \"year\": 2024 } ]",
    onChange: e => setRaw(e.target.value)
  }), /*#__PURE__*/React.createElement("div", {
    className: "q-form-row"
  }, /*#__PURE__*/React.createElement("span", {
    className: "b-import-note"
  }, msg || "Paste a list of books as JSON. Books already in that year are skipped."), /*#__PURE__*/React.createElement("button", {
    className: "btn-add",
    disabled: !raw.trim(),
    onClick: doImport
  }, "Import books"))), books.length === 0 ? /*#__PURE__*/React.createElement("div", {
    className: "empty"
  }, /*#__PURE__*/React.createElement("div", {
    className: "big"
  }, "\uD83D\uDCDA"), /*#__PURE__*/React.createElement("div", null, "No books yet \u2014 add your first one above.")) : years.map(y => /*#__PURE__*/React.createElement("section", {
    className: "b-year",
    key: y
  }, /*#__PURE__*/React.createElement("h3", {
    className: "b-year-title"
  }, y, /*#__PURE__*/React.createElement("span", null, inYear(y).length, " ", inYear(y).length === 1 ? "book" : "books")), /*#__PURE__*/React.createElement("ol", {
    className: "b-list"
  }, inYear(y).map(b => /*#__PURE__*/React.createElement("li", {
    className: "b-item" + (b.id === editId ? " editing" : ""),
    key: b.id
  }, /*#__PURE__*/React.createElement("span", {
    className: "b-text"
  }, /*#__PURE__*/React.createElement("span", {
    className: "b-title"
  }, b.title), b.author ? /*#__PURE__*/React.createElement("span", {
    className: "b-author"
  }, " \u2014 ", b.author) : null), /*#__PURE__*/React.createElement("span", {
    className: "q-actions b-actions"
  }, /*#__PURE__*/React.createElement("button", {
    onClick: () => edit(b)
  }, "Edit"), /*#__PURE__*/React.createElement("button", {
    className: "q-del",
    onClick: () => remove(b.id)
  }, "Delete"))))))));
}

// ---------- Auth gate (Google sign-in when Firebase is configured) ----------
function AuthGate() {
  const [ready, setReady] = useState(!USE_FB);
  const [user, setUser] = useState(USE_FB ? null : {
    local: true
  });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  useEffect(() => {
    if (!USE_FB) return;
    return fbAuth.onAuthStateChanged(u => {
      setUser(u);
      setReady(true);
    });
  }, []);
  const signIn = () => {
    setBusy(true);
    setErr("");
    const provider = new firebase.auth.GoogleAuthProvider();
    fbAuth.signInWithPopup(provider).catch(e => setErr(e.message || "Sign-in failed.")).finally(() => setBusy(false));
  };
  const signOut = () => fbAuth.signOut();
  if (!ready) return /*#__PURE__*/React.createElement("div", {
    className: "splash"
  }, /*#__PURE__*/React.createElement("div", {
    className: "big"
  }, "\uD83C\uDFAF"), /*#__PURE__*/React.createElement("div", null, "Loading\u2026"));
  if (USE_FB && !user) {
    return /*#__PURE__*/React.createElement("div", {
      className: "gate"
    }, /*#__PURE__*/React.createElement("div", {
      className: "gate-box"
    }, /*#__PURE__*/React.createElement("div", {
      className: "gate-emoji"
    }, "\uD83C\uDFAF"), /*#__PURE__*/React.createElement("h1", null, "Goal Tracker"), /*#__PURE__*/React.createElement("p", null, "Sign in to view your goals."), /*#__PURE__*/React.createElement("button", {
      className: "gate-btn google",
      onClick: signIn,
      disabled: busy
    }, busy ? "Signing in…" : "Sign in with Google"), err ? /*#__PURE__*/React.createElement("div", {
      className: "gate-err"
    }, err) : null));
  }
  if (USE_FB && window.ALLOWED_EMAIL && user.email !== window.ALLOWED_EMAIL) {
    return /*#__PURE__*/React.createElement("div", {
      className: "gate"
    }, /*#__PURE__*/React.createElement("div", {
      className: "gate-box"
    }, /*#__PURE__*/React.createElement("div", {
      className: "gate-emoji"
    }, "\uD83D\uDEAB"), /*#__PURE__*/React.createElement("h1", null, "Not authorised"), /*#__PURE__*/React.createElement("p", null, user.email, " doesn\u2019t have access to this tracker."), /*#__PURE__*/React.createElement("button", {
      className: "gate-btn",
      onClick: signOut
    }, "Sign out")));
  }
  return /*#__PURE__*/React.createElement(App, {
    user: user,
    onSignOut: signOut
  });
}
ReactDOM.createRoot(document.getElementById("root")).render(/*#__PURE__*/React.createElement(AuthGate, null));