/* =====================================================================
   LUKOS-REVISION — Application (DAP · DQEG · CAT-1/CAT-2 INFANTERIE · CAT-1/CAT-2 BNSP · POLICE)
   Conçu par Gend Julien Dath Yanghane SENE (LUKOS)
   Sécurité : aucune donnée n'est insérée dans la page sans échappement,
   aucun gestionnaire d'événement « inline », toutes les écritures passent
   par des fonctions serveur (RPC) qui revérifient les droits.
   ===================================================================== */
"use strict";
(function () {
  const C = window.LUKOS_CONFIG || {};
  const app = document.getElementById("app");
  const topnav = document.getElementById("topnav");
  const bottomnav = document.getElementById("bottomnav");

  /* ------------------------------------------------------------------ */
  /* Outils                                                             */
  /* ------------------------------------------------------------------ */
  const esc = (s) => String(s ?? "").replace(/[&<>"'`]/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;", "`": "&#96;" }[m]));
  const norm = (s) => String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[’‘`´]/g, "'").toLowerCase();
  const shuffle = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const fmtDate = (d) => d ? new Date(d).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" }) : "—";
  const fmtXof = (n) => Number(n || 0).toLocaleString("fr-FR") + " FCFA";
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  function toast(text, type) {
    const box = document.getElementById("toasts");
    const el = document.createElement("div");
    el.className = "toast" + (type ? " " + type : "");
    el.textContent = text;
    box.appendChild(el);
    setTimeout(() => el.remove(), 4200);
  }
  function errText(e) {
    const m = String((e && (e.message || e.error_description)) || e || "");
    if (/Failed to fetch|NetworkError|network/i.test(m)) return "Connexion Internet indisponible. Réessaie.";
    if (/JWT|token/i.test(m)) return "Session expirée. Reconnecte-toi.";
    if (/permission denied|row-level security/i.test(m)) return "Action non autorisée.";
    return m.length > 200 ? "Une erreur est survenue." : (m || "Une erreur est survenue.");
  }
  function phoneNormalize(raw) {
    const d = String(raw || "").replace(/\D/g, "");
    const n = d.startsWith("221") ? d.slice(3) : d;
    return /^(70|75|76|77|78)\d{7}$/.test(n) ? "+221" + n : null;
  }
  const authEmail = (phone) => phone.replace(/\D/g, "") + "@auth.lukos.sn";
  const phonePretty = (p) => { const d = String(p || "").replace(/\D/g, "").replace(/^221/, ""); return d.length === 9 ? d.replace(/(\d{2})(\d{3})(\d{2})(\d{2})/, "$1 $2 $3 $4") : (p || "—"); };

  /* Mise en forme d'une réponse : lignes « • » => liste, « | » => tableau. */
  function formatAnswer(text, hl) {
    const mark = (s) => { let h = esc(s); if (hl) { const re = new RegExp("(" + hl.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + ")", "gi"); h = h.replace(re, "<mark>$1</mark>"); } return h; };
    const lines = String(text || "").split(/\n/);
    let html = "", inList = false, inTable = false;
    for (const raw of lines) {
      const line = raw.trim();
      if (!line) continue;
      if (/^[•\-–]\s*/.test(line)) {
        if (inTable) { html += "</table>"; inTable = false; }
        if (!inList) { html += "<ul>"; inList = true; }
        html += "<li>" + mark(line.replace(/^[•\-–]\s*/, "")) + "</li>";
      } else if (line.includes(" | ")) {
        if (inList) { html += "</ul>"; inList = false; }
        if (!inTable) { html += '<table class="t">'; inTable = true; }
        html += "<tr>" + line.split(" | ").map((c) => "<td>" + mark(c) + "</td>").join("") + "</tr>";
      } else {
        if (inList) { html += "</ul>"; inList = false; }
        if (inTable) { html += "</table>"; inTable = false; }
        html += "<p>" + mark(line) + "</p>";
      }
    }
    if (inList) html += "</ul>";
    if (inTable) html += "</table>";
    return html;
  }

  /* ------------------------------------------------------------------ */
  /* Supabase                                                           */
  /* ------------------------------------------------------------------ */
  const configured = !!(window.supabase && C.SUPABASE_URL && /^https:\/\/.+\.supabase\.co$/.test(C.SUPABASE_URL) && C.SUPABASE_ANON_KEY && !/VOTRE/.test(C.SUPABASE_ANON_KEY));
  const sb = configured ? window.supabase.createClient(C.SUPABASE_URL, C.SUPABASE_ANON_KEY, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false } }) : null;

  const IC = (d, w) => `<svg width="${w || 22}" height="${w || 22}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const ICONS = {
    book: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/>',
    cap: '<path d="M22 10L12 5 2 10l10 5 10-5z"/><path d="M6 12v5c3 2 9 2 12 0v-5"/>',
    star: '<path d="M12 2l3 6 6 .9-4.5 4.3 1 6.3L12 16.6 6.5 19.5l1-6.3L3 8.9 9 8z"/>',
    target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/>',
    file: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/><path d="M8 13h8"/><path d="M8 17h5"/>',
    home: '<path d="M3 9.5L12 3l9 6.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 4-6 8-6s8 2 8 6"/>',
    shield: '<path d="M12 2l8 4v6c0 5-3.5 8.5-8 10-4.5-1.5-8-5-8-10V6z"/>',
    flame: '<path d="M12 2c1 3.5 5 6 5 11a5 5 0 0 1-10 0c0-2.4 1.2-4.2 2.5-5.5.3 1.6 1.1 2.7 2.3 3.3C11.6 8 11 5 12 2z"/>',
    next: '<path d="M9 18l6-6-6-6"/>',
    back: '<path d="M15 18l-6-6 6-6"/>',
    upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="M17 8l-5-5-5 5"/><path d="M12 3v12"/>',
    info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/>',
    idea: '<path d="M9 18h6"/><path d="M10 22h4"/><path d="M12 2a7 7 0 0 0-4 12.7c.6.5 1 1.3 1 2.1V17h6v-.2c0-.8.4-1.6 1-2.1A7 7 0 0 0 12 2z"/>',
    bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 8 3 8H3s3-1 3-8"/><path d="M10 20a2 2 0 0 0 4 0"/>',
    users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.6 3.4-5.5 6.5-5.5s5.7 1.9 6.5 5.5"/><circle cx="17" cy="9" r="2.5"/><path d="M17 14c2.4 0 4 1.6 4.5 4"/>',
    cash: '<rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/><path d="M6 12h.01M18 12h.01"/>',
    chart: '<path d="M3 3v18h18"/><path d="M7 15l4-4 3 3 5-6"/>',
    key: '<circle cx="8" cy="15" r="4"/><path d="M10.8 12.2 20 3M17 6l3 3M15 8l2 2"/>',
    flag: '<path d="M4 22V4"/><path d="M4 4h12l-2 4 2 4H4"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    gift: '<rect x="3" y="8" width="18" height="4" rx="1"/><path d="M12 8v13M5 12v9h14v-9"/><path d="M12 8c-2-4-6-4-6-1.5S9 8 12 8c3 0 6 1 6-1.5S14 4 12 8z"/>',
    list: '<path d="M8 6h13M8 12h13M8 18h13"/><path d="M3 6h.01M3 12h.01M3 18h.01"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    download: '<path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M5 21h14"/>',
    chat: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
    bolt: '<path d="M13 2 3 14h9l-1 8 10-12h-9z"/>'
  };
  const icon = (k, w) => IC(ICONS[k], w);
  const EXAM_META = {
    DAP:  { icon: "book", tagline: "Prépare ton DAP avec méthode et efficacité." },
    DQEG: { icon: "cap", tagline: "Prépare ton DQEG avec méthode et efficacité." },
    CAT:  { icon: "star", tagline: "Prépare tes CAT-1/CAT-2 Infanterie avec méthode et efficacité." },
    BNSP: { icon: "flame", tagline: "Prépare tes CAT-1/CAT-2 BNSP (sapeurs-pompiers) avec méthode et efficacité." },
    POLICE: { icon: "shield", tagline: "Prépare le concours professionnel des sous-officiers de la Police nationale : cours complet, révision, quiz et examen blanc." }
  };

  /* Service / corps du membre */
  const SERVICES = [["gendarmerie", "Gendarmerie"], ["armee", "Armée"], ["bnsp", "BNSP (Sapeurs-pompiers)"], ["police", "Police nationale"]];
  const serviceLabel = (v) => (SERVICES.find((s) => s[0] === v) || [])[1] || "";
  const serviceOptions = (cur) => `<option value="" ${cur ? "" : "selected"} disabled>Choisis ton service ou corps</option>` + SERVICES.map(([v, l]) => `<option value="${v}" ${cur === v ? "selected" : ""}>${l}</option>`).join("");
  const PROFILE_COLS = "id,first_name,last_name,phone,role,is_blocked,created_at";

  const S = {
    session: null, profile: null, exams: [], enr: {}, payments: [], attempts: {}, exam: null, trialDone: {},
    data: {},          // data[exam] = { subjects:[], questions:[], bySubject:Map }
    authMode: "login", quiz: null, rev: null,
    act: null          // statut d'activation du compte (délai de 15 jours)
  };
  // styles des bandeaux « délai d'activation »
  (function () {
    const st = document.createElement("style");
    st.textContent = ".act-bar{display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px;padding:12px 14px;border-radius:14px;margin:0 0 14px;border:1px solid;line-height:1.45}.act-bar b{display:block;margin-bottom:2px}.act-bar>span{flex:1;min-width:200px}.act-warn{background:#fff7e6;border-color:#f5c26b;color:#7a4b00}.act-bad{background:#fdecec;border-color:#f0a3a3;color:#8a1c1c}.act-wait{background:#eaf3ff;border-color:#9cc3f5;color:#0b3a75}";
    document.head.appendChild(st);
  })();
  (function () {
    const st = document.createElement("style");
    st.textContent = ".badge.trial{background:#fde7f0;color:#a3164a;border:1px solid #f5b5cd}.trial-card{display:flex;align-items:center;gap:12px;margin:0 0 14px;padding:14px 16px;border-radius:16px;background:linear-gradient(135deg,#fff4f8,#ffe6f0);border:2px dashed #e9739e;color:#7a1238;text-decoration:none}.trial-card b{display:block;font-size:1.05rem}.trial-card small{display:block;color:#8a3a57}.trial-card .tc-ico{font-size:2rem}.trial-card .tc-go{margin-left:auto;font-weight:900;font-size:1.3rem}.trial-modes{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin:14px 0}.trial-modes a{display:block;padding:18px 14px;border-radius:16px;background:#fff;border:1px solid var(--line,#e3e8f0);text-align:center;text-decoration:none;color:inherit;box-shadow:0 4px 0 #e3e8f0}.trial-modes a span{display:block;font-size:2rem}.trial-cta{margin-top:14px;padding:18px;border-radius:16px;background:linear-gradient(135deg,#0b1f3a,#1f4fa8);color:#fff;text-align:center}.trial-cta p{color:#dbe6ff}.trial-cta .btn{margin-top:6px}.onb-card ol{margin:8px 0 0;padding-left:0;list-style:none;display:grid;gap:8px}.onb-card li{display:flex;align-items:center;gap:10px;padding:10px 12px;border-radius:12px;background:#f5f8ff;border:1px solid var(--line,#e3e8f0)}.onb-card li.done{background:#ecfdf3;border-color:#a6f4c5}.onb-card li .onb-n{flex:none;width:28px;height:28px;border-radius:50%;display:grid;place-items:center;font-weight:800;background:#1f4fa8;color:#fff}.onb-card li.done .onb-n{background:#13804a}.onb-card li span.onb-t{flex:1}.onb-card li .btn{flex:none}.ex-skipnote{margin:8px 0;padding:8px 12px;border-radius:10px;background:#fff7e6;color:#7a4b00;font-size:.9rem}.ex-grid .skip{background:#fff1d6;border-color:#f5c26b}.ex-self{margin-top:10px;padding:10px 12px;border-radius:12px;background:#f5f8ff;border:1px dashed #9cb4e6}.ex-self small{display:block;margin-bottom:6px;color:#33415e}.ex-selfinfo{background:#eef4ff;border:1px solid #c9d8f5}.trial-bar{display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px;margin:0 0 14px;padding:12px 14px;border-radius:14px;background:linear-gradient(135deg,#fff4f8,#ffe6f0);border:1px solid #f5b5cd;color:#7a1238;line-height:1.45}.trial-bar>span{flex:1;min-width:210px}.trial-bar .btn{background:#c2185b;color:#fff;border:0;white-space:nowrap}.trial-bar.wait{background:#eaf3ff;border-color:#9cc3f5;color:#0b3a75}.trial-bar.wait .btn{background:#1f4fa8}.subject.locked{opacity:.78}.subject.locked .num{background:#e9edf3;color:#5b6b82}.subject.locked .info span{color:#8a3a57}.action.locked{position:relative;opacity:.8}.action.locked::after{content:'🔒';position:absolute;top:8px;right:10px;font-size:1rem}.lk-lock{font-size:.82em;color:#8a3a57;font-weight:700}.trial-lock h2{margin-top:6px}.crs-lib{display:grid;gap:10px}.crs-lib a{display:flex;align-items:center;gap:12px;padding:14px 16px;border-radius:16px;background:#fff;border:1px solid var(--line,#e3e8f0);text-decoration:none;color:inherit;box-shadow:0 3px 0 #e3e8f0}.crs-lib .cl-ico{flex:none;width:44px;height:44px;border-radius:12px;display:grid;place-items:center;font-size:1.5rem;background:#eef3ff}.crs-lib b{display:block}.crs-lib small{display:block;color:#5b6b82}.crs-lib .cl-go{margin-left:auto;font-weight:900;font-size:1.3rem;color:#1f4fa8}.crs-enonce{padding:12px 14px;border-radius:14px;background:#f5f8ff;border:2px solid #9cb4e6;margin-bottom:12px}.crs-lbl{margin:0 0 6px;font-weight:800;color:#1f4fa8}.crs-corr{margin:12px 0;border:1px solid #a6f4c5;border-radius:14px;background:#f3fdf7}.crs-corr summary{cursor:pointer;padding:12px 14px;font-weight:800;color:#13804a}.crs-corr-in{padding:0 14px 12px}.crs-hdr{margin:2px 0;text-align:right;font-style:italic;color:#33415e}.crs-note{margin:4px 0 10px;color:#5b6b82}";
    document.head.appendChild(st);
  })();
  const isAdmin = () => S.profile && S.profile.role === "admin" && !S.profile.is_blocked;
  const examByCode = (c) => S.exams.find((e) => e.code === c);
  const hasAccess = (c) => isAdmin() || (S.enr[c] && S.enr[c].status === "active" && !S.profile.is_blocked);

  /* ------------------------------------------------------------------ */
  /* Mode hors connexion : parcours activés gardés sur le téléphone      */
  /* ------------------------------------------------------------------ */
  const OFF_DAYS = 7;                       // délai max sans vérification de l'accès
  const idb = (() => {
    let p = null;
    const open = () => p || (p = new Promise((res, rej) => {
      if (!window.indexedDB) return rej(new Error("IndexedDB indisponible"));
      const r = indexedDB.open("lukos-offline", 1);
      r.onupgradeneeded = () => r.result.createObjectStore("kv");
      r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
    }));
    const tx = (mode, fn) => open().then((db) => new Promise((res, rej) => {
      const t = db.transaction("kv", mode), r = fn(t.objectStore("kv"));
      t.oncomplete = () => res(r && r.result); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error);
    }));
    const safe = (pr, dflt) => pr.catch(() => dflt);
    return {
      get: (k) => safe(tx("readonly", (s) => s.get(k)), undefined),
      set: (k, v) => safe(tx("readwrite", (s) => s.put(v, k)), undefined),
      del: (k) => safe(tx("readwrite", (s) => s.delete(k)), undefined),
      clear: () => safe(tx("readwrite", (s) => s.clear()), undefined)
    };
  })();
  const isNetErr = (e) => !navigator.onLine || /Failed to fetch|NetworkError|network|Load failed|fetch/i.test(String((e && (e.message || e.error_description)) || e || ""));
  const hasStoredSession = () => { try { return Object.keys(localStorage).some((k) => /^sb-.*-auth-token$/.test(k)); } catch (e) { return false; } };
  S.offline = false; S.verifiedAt = 0; S.offMeta = {};
  const offFresh = () => Date.now() - (S.verifiedAt || 0) < OFF_DAYS * 86400000;

  async function saveAccountCache() {
    if (!S.session || !S.profile) return;
    const uid = S.session.user.id;
    const old = await idb.get("acct");
    if (old && old.uid !== uid) { await idb.clear(); S.offMeta = {}; Object.values(COURSES).forEach((c) => { c.data = null; c.read = null; c.idx = null; }); }
    S.verifiedAt = Date.now();
    await idb.set("acct", { uid, profile: S.profile, enr: S.enr, exams: S.exams, payments: S.payments, verifiedAt: S.verifiedAt });
    // accès retiré ou suspendu : on efface le contenu gardé sur le téléphone
    S.offMeta = (await idb.get("offmeta")) || {};
    for (const code of Object.keys(S.offMeta)) if (!hasAccess(code)) { await idb.del("exam:" + code); delete S.offMeta[code]; }
    await idb.set("offmeta", S.offMeta);
    // cours (RDG-RSA, cours d'un parcours) : retirés du téléphone si l'accès n'est plus actif
    for (const c of Object.values(COURSES)) if (!crsOk(c)) { await idb.del(crsKey(c)); c.data = null; c.idx = null; }
    for (const c of ANN_EXAMS) if (!hasAccess(c)) { await idb.del("annals:" + c); delete ANN.data[c]; }
  }
  async function enterOffline() {
    const acct = await idb.get("acct");
    if (!acct || !hasStoredSession()) return false;
    S.offline = true;
    S.session = { user: { id: acct.uid } };
    S.profile = acct.profile; S.enr = acct.enr || {}; S.exams = acct.exams || []; S.payments = acct.payments || [];
    S.verifiedAt = acct.verifiedAt || 0;
    S.offMeta = (await idb.get("offmeta")) || {};
    return true;
  }
  async function leaveOffline() {
    if (!S.offline || !navigator.onLine) return;
    try {
      await loadExams();
      const { data } = await sb.auth.getSession();
      S.offline = false;
      S.session = data.session || null;
      if (S.session) { await loadAccount(); S.data = {}; await flushPending(); toast("Connexion rétablie ✓", "ok"); }
      route(); prefetchOffline();
    } catch (e) { S.offline = true; }
  }
  window.addEventListener("online", () => setTimeout(leaveOffline, 1500));
  async function queuePending(row) {
    const list = (await idb.get("pending")) || [];
    list.push(row); await idb.set("pending", list);
  }
  async function flushPending() {
    if (S.offline || !S.session) return;
    const list = (await idb.get("pending")) || [];
    if (!list.length) return;
    const rest = []; let sent = 0;
    for (const r of list) {
      if (r.uid !== S.session.user.id) continue;
      try { const fn = r.rpc || "complete_quiz"; const { error } = await sb.rpc(fn, r.args); if (error) throw error; sent++; if (fn === "complete_quiz") delete S.attempts[r.args.p_exam]; }
      catch (e) { if (isNetErr(e)) rest.push(r); }
    }
    await idb.set("pending", rest);
    if (sent) toast(sent + (sent > 1 ? " résultats (quiz ou examens) faits hors connexion ont été envoyés." : " résultat (quiz ou examen) fait hors connexion a été envoyé."), "ok");
  }
  let prefetching = false;
  async function prefetchOffline() {
    // télécharge en arrière-plan les parcours activés absents ou anciens (> 24 h)
    if (prefetching || S.offline || !S.session || !S.profile || isAdmin()) return;
    prefetching = true;
    try {
      for (const e of S.exams) {
        if (!hasAccess(e.code)) continue;
        const m = S.offMeta[e.code];
        if (m && Date.now() - m < 86400000 && S.data[e.code]) continue;
        if (m && Date.now() - m < 86400000) continue;
        await loadExamData(e.code, true).catch(() => {});
      }
      // cours propres à un parcours activé : gardés aussi sur le téléphone
      for (const c of Object.values(COURSES)) if (c.exam && crsOk(c) && !c.data) await crsLoad(c).catch(() => {});
      // lexique : gardé sur le téléphone et transmis à Julien – IA (il comprend alors tous les sigles)
      if (COURSES.LEXIQUE && crsOk(COURSES.LEXIQUE) && !COURSES.LEXIQUE.data) await crsLoad(COURSES.LEXIQUE).catch(() => {});
    } finally { prefetching = false; }
  }

  async function loadExams() {
    const { data, error } = await sb.from("exams").select("code,name,full_name,price_xof,position,is_open").order("position");
    if (error) throw error;
    S.exams = data || [];
  }
  async function loadAccount() {
    const uid = S.session.user.id;
    let p = await sb.from("profiles").select(PROFILE_COLS + ",service").eq("id", uid).maybeSingle();
    // si le script 05_examens.sql n'est pas encore exécuté, la colonne « service » n'existe pas
    if (p.error && /service/i.test(p.error.message || "")) p = await sb.from("profiles").select(PROFILE_COLS).eq("id", uid).maybeSingle();
    if (p.error) throw p.error;
    S.profile = p.data;
    if (S.profile) {      // colonne ajoutée par le script 12 : lecture tolérante
      const m = await sb.from("profiles").select("must_change_password").eq("id", uid).maybeSingle();
      S.profile.must_change_password = !m.error && m.data ? !!m.data.must_change_password : false;
    }
    const payQ = (extra) => sb.from("payments").select("id,exam_code,amount_xof,method,status,transaction_reference,admin_note,created_at,reviewed_at" + extra).eq("user_id", uid).order("created_at", { ascending: false });
    let [e, pay] = await Promise.all([
      sb.from("enrollments").select("exam_code,status,activated_at").eq("user_id", uid),
      payQ(",proof_path")
    ]);
    if (pay.error && /proof_path/i.test(pay.error.message || "")) pay = await payQ("");
    if (e.error) throw e.error;
    S.enr = {}; (e.data || []).forEach((r) => (S.enr[r.exam_code] = r));
    // essais gratuits déjà utilisés (script 15) : lecture tolérante si la table n'existe pas encore
    S.trialDone = {};
    if (S.profile && S.profile.role !== "admin") {
      const td = await sb.from("lk_trial_done").select("exam_code").eq("user_id", uid);
      if (!td.error) (td.data || []).forEach((r) => (S.trialDone[r.exam_code] = true));
    }
    S.payments = pay.data || [];
    // délai d'activation (script comptes_expires.sql) : ignoré si le script n'est pas installé
    S.act = null;
    if (S.profile && S.profile.role !== "admin") {
      const a = await sb.rpc("lk_my_activation_status");
      if (!a.error && Array.isArray(a.data) && a.data.length) S.act = a.data[0];
    }
    await checkDevice();
    await saveAccountCache();
  }
  /* Téléchargement d'un parcours : matières et pages de questions demandées EN MÊME TEMPS
     (le nombre de pages est deviné d'après la copie du téléphone), au lieu d'une page après l'autre. */
  async function fetchExamRaw(code, guess) {
    const PAGE = 1000;
    const page = (from) => sb.from("questions").select(S.noTags ? "id,subject_id,question,answer,position,is_active" : "id,subject_id,question,answer,position,is_active,tags")
      .eq("exam_code", code).order("subject_id").order("position").range(from, from + PAGE - 1);
    const n0 = Math.max(1, Math.min(6, Math.ceil((Number(guess) || 1) / PAGE)));
    const [subj, ...first] = await Promise.all([sb.from("subjects").select("id,name,position").eq("exam_code", code).order("position"), ...Array.from({ length: n0 }, (_, i) => page(i * PAGE))]);
    if (subj.error) throw subj.error;
    if (first.some((r) => r.error && /tags/i.test(r.error.message || "")) && !S.noTags) { S.noTags = true; return fetchExamRaw(code, guess); }   // colonne « tags » pas encore créée
    const questions = [];
    let last = null;
    for (const r of first) { if (r.error) throw r.error; questions.push(...(r.data || [])); last = r; }
    for (let from = n0 * PAGE; last && last.data && last.data.length === PAGE; from += PAGE) {   // le parcours a grandi : pages suivantes
      last = await page(from); if (last.error) throw last.error; questions.push(...(last.data || []));
    }
    return { subjects: subj.data || [], questions };
  }
  /* Mise à jour discrète de la copie du téléphone (la nouvelle version servira à la prochaine ouverture) */
  const examRefreshing = new Set();
  async function refreshExamCache(code, guess) {
    if (examRefreshing.has(code) || S.offline || !hasAccess(code) || isAdmin()) return;
    examRefreshing.add(code);
    try {
      const raw = await fetchExamRaw(code, guess), savedAt = Date.now();
      await idb.set("exam:" + code, { uid: S.session.user.id, savedAt, subjects: raw.subjects, questions: raw.questions.filter((q) => q.is_active) });
      S.offMeta[code] = savedAt; await idb.set("offmeta", S.offMeta);
    } catch (e) { /* réseau : on réessaiera à la prochaine ouverture */ }
    finally { examRefreshing.delete(code); }
  }
  async function loadExamData(code, force) {
    if (!force && S.data[code] && !S.data[code].trial) return S.data[code];
    if (S.data[code] && S.data[code].trial) {          // parcours activé après l'essai : on repart des vraies données
      if (S.rev && String(S.rev.key).startsWith(code + ":")) S.rev = null;
      if (S.quiz && S.quiz.exam === code) S.quiz = null;
      if (S.rv && S.rv.exam === code) S.rv = null;
      delete S.data[code];
    }
    let raw = null, savedAt = null, fromCache = false;
    /* Ouverture rapide : si le parcours est déjà sur le téléphone, on l'affiche tout de suite
       et on le met à jour en arrière-plan (pas de nouveau téléchargement complet à chaque ouverture). */
    if (!force && !S.offline && hasAccess(code) && !isAdmin()) {
      const c = await idb.get("exam:" + code);
      if (c && c.uid === S.session.user.id && Array.isArray(c.questions) && c.questions.length) {
        raw = { subjects: c.subjects, questions: c.questions }; savedAt = c.savedAt;
        if (Date.now() - (c.savedAt || 0) > 10 * 60000) setTimeout(() => refreshExamCache(code, c.questions.length), 1500);
      }
    }
    if (!raw && !S.offline) {
      try {
        const c0 = hasAccess(code) ? await idb.get("exam:" + code) : null;
        raw = await fetchExamRaw(code, c0 && c0.questions ? c0.questions.length : 0);
        savedAt = Date.now();
        if (hasAccess(code) && !isAdmin()) {
          await idb.set("exam:" + code, { uid: S.session.user.id, savedAt, subjects: raw.subjects, questions: raw.questions.filter((q) => q.is_active) });
          S.offMeta[code] = savedAt; await idb.set("offmeta", S.offMeta);
        }
      } catch (e) { if (!isNetErr(e)) throw e; }
    }
    if (!raw) {
      const c = await idb.get("exam:" + code);
      if (!c || c.uid !== S.session.user.id) throw new Error("Ce parcours n'est pas encore téléchargé sur ce téléphone. Ouvre-le une fois avec Internet pour pouvoir l'utiliser hors connexion.");
      if (!offFresh()) throw new Error("Connecte-toi à Internet pour vérifier ton accès (au moins une fois tous les " + OFF_DAYS + " jours).");
      raw = { subjects: c.subjects, questions: c.questions }; savedAt = c.savedAt; fromCache = true;
    }
    const subj = { data: raw.subjects }, questions = raw.questions;
    const active = questions.filter((q) => q.is_active);
    const bySubject = new Map();
    (subj.data || []).forEach((s) => bySubject.set(s.id, []));
    active.forEach((q) => { if (!bySubject.has(q.subject_id)) bySubject.set(q.subject_id, []); bySubject.get(q.subject_id).push(q); });
    S.data[code] = { subjects: (subj.data || []).filter((s) => (bySubject.get(s.id) || []).length), allSubjects: subj.data || [], questions: active, all: questions, bySubject, savedAt, fromCache };
    return S.data[code];
  }
  async function loadAttempts(code) {
    const pend = ((await idb.get("pending")) || []).filter((r) => r.uid === S.session.user.id && r.args.p_exam === code && (!r.rpc || r.rpc === "complete_quiz"))
      .map((r) => ({ id: "p" + r.at, subject_id: r.args.p_subject_id, mode: r.args.p_mode, total: r.args.p_total, correct: r.args.p_correct, created_at: new Date(r.at).toISOString(), pending: true }));
    let list;
    try {
      if (S.offline) throw new Error("Failed to fetch");
      const { data, error } = await sb.from("quiz_attempts").select("id,subject_id,mode,total,correct,created_at").eq("user_id", S.session.user.id).eq("exam_code", code).order("created_at", { ascending: false }).limit(200);
      if (error) throw error;
      list = data || [];
      if (!isAdmin()) idb.set("att:" + code, { uid: S.session.user.id, list });
    } catch (e) {
      if (!isNetErr(e)) throw e;
      const c = await idb.get("att:" + code);
      list = c && c.uid === S.session.user.id ? c.list : [];
    }
    S.attempts[code] = pend.reverse().concat(list);
    return S.attempts[code];
  }

  /* ------------------------------------------------------------------ */
  /* Routage                                                            */
  /* ------------------------------------------------------------------ */
  const go = (h) => { if (location.hash === h) route(); else location.hash = h; };
  function parts() { return (location.hash.replace(/^#\/?/, "") || "").split("/").filter(Boolean).map(decodeURIComponent); }

  let routing = false;
  async function route() {
    if (routing) return; routing = true;
    try {
      document.body.className = "";
      document.documentElement.classList.remove("in-exam");
      offBanner();
      bottomnav.className = "bottomnav"; bottomnav.innerHTML = "";
      if (!configured) return renderNotConfigured();
      if (!S.session) { renderTopnav(); return renderAuth(); }
      if (!S.profile) { renderTopnav(); return renderNoProfile(); }
      renderTopnav();
      if (S.profile.is_blocked) return renderBlocked();
      if (S.deviceBlocked) return renderDeviceBlocked();
      if (S.profile.must_change_password && !S.offline) return renderMustChange();
      const p = parts();
      if (S.offline && !offFresh()) return renderOfflineLocked();
      // examen en cours : impossible de quitter l'épreuve sans remettre sa copie
      if (exRunning() && !(p[0] === "p" && p[1] === S.exam.exam && p[2] === "examen")) { toast("Examen en cours : remets ta copie avant de quitter l'épreuve.", "err"); return go("#/p/" + S.exam.exam + "/examen"); }
      if (S.offline && p[0] === "admin") { app.innerHTML = `<div class="card center"><h2>Hors connexion</h2><p>L'administration nécessite une connexion Internet.</p><a class="btn btn-primary" href="#/">Retour</a></div>`; return; }
      if (p[0] === "p" && examByCode(p[1])) return await renderExam(p[1], p[2] || "accueil", p.slice(3));
      if (p[0] === "cours") { crsUse("RDG-RSA"); if (crsOk(CRS)) track("RDG-RSA", "cours"); return await renderCourse(p[1]); }
      if (p[0] === "culture") { crsUse("CULTURE-GEN"); return await renderCgq("cg"); }
      if (p[0] === "lexique") { crsUse("LEXIQUE"); return await renderCgq("lx"); }
      if (p[0] === "droit" && COURSES[p[1]] && COURSES[p[1]].offered) { crsUse(p[1]); if (crsOk(CRS)) track(p[1], "cours"); return await renderCourse(p[2]); }
      if (p[0] === "profil") return renderProfile();
      if (p[0] === "suggestions") return await renderSuggestions();
      if (p[0] === "envoyer") return await renderContrib(p[1]);
      if (p[0] === "admin") return isAdmin() ? await renderAdmin(p[1] || "tableau") : go("#/");
      return renderHome();
    } catch (e) {
      app.innerHTML = `<div class="card center"><h2>⚠️ Erreur</h2><p>${esc(errText(e))}</p><button class="btn btn-primary" data-act="reload">Réessayer</button></div>`;
    } finally {
      routing = false;
      app.focus({ preventScroll: true });
      try { jRefresh(); } catch (e) { /* assistant facultatif */ }
      try { ping(false); } catch (e) { /* rapport du jour facultatif */ }
    }
  }
  window.addEventListener("hashchange", () => { window.scrollTo(0, 0); route(); });

  let offBar = null;
  function offBanner() {
    const on = !!S.offline;
    document.documentElement.classList.toggle("is-offline", on);
    if (on && !offBar) {
      offBar = document.createElement("div"); offBar.className = "off-bar"; offBar.setAttribute("role", "status");
      document.getElementById("topbar").insertAdjacentElement("afterend", offBar);
    }
    if (offBar) {
      offBar.hidden = !on;
      if (on) offBar.innerHTML = `<b>📴 Mode hors connexion</b> — tes parcours téléchargés restent disponibles. <button type="button" data-act="retry-online">Réessayer</button>`;
    }
  }
  function renderOfflineLocked() {
    app.innerHTML = `<div class="card center" style="max-width:520px;margin:30px auto"><div class="e" style="font-size:2.4rem">🔒</div><h2>Vérification de ton accès nécessaire</h2>
      <p>Tu utilises LUKOS-REVISION hors connexion depuis plus de ${OFF_DAYS} jours. Connecte-toi à Internet quelques secondes pour vérifier que tes parcours sont toujours actifs, puis tu pourras de nouveau réviser hors connexion.</p>
      <button class="btn btn-primary" data-act="retry-online">J'ai de nouveau Internet</button></div>`;
  }
  function renderTopnav() {
    const p = parts()[0] || "";
    if (!S.session || !S.profile) { topnav.innerHTML = ""; return; }
    topnav.innerHTML =
      `<a href="#/" class="${p === "" ? "on" : ""}">Parcours</a>` +
      `<a href="#/profil" class="${p === "profil" ? "on" : ""}">Mon compte</a>` +
      (!isAdmin() ? `<a href="#/suggestions" class="${p === "suggestions" ? "on" : ""}">Suggestions</a>` : "") +
      (isAdmin() ? `<a href="#/admin" class="${p === "admin" ? "on" : ""}">Administration <span class="adbadge zero" data-badge="traiter">0</span></a>` : "") +
      `<button class="out hide-m" data-act="logout">Déconnexion</button>`;
  }
  function setFooter() {
    document.getElementById("foot").textContent = "© " + new Date().getFullYear() + " LUKOS-REVISION — Conçu par " + (C.AUTHOR || "LUKOS") + " • Assistance WhatsApp : " + (C.CONTACT_DISPLAY || "");
    addWhatsAppButton();
  }
  /* Bouton WhatsApp toujours visible (assistance) */
  function addWhatsAppButton() {
    if (document.getElementById("waFab") || !C.WHATSAPP_NUMBER) return;
    const a = document.createElement("a");
    a.id = "waFab"; a.className = "wa-fab"; a.target = "_blank"; a.rel = "noopener noreferrer";
    a.setAttribute("aria-label", "Contacter l'assistance sur WhatsApp");
    a.href = "https://wa.me/" + encodeURIComponent(C.WHATSAPP_NUMBER) + "?text=" + encodeURIComponent("Bonjour LUKOS, j'ai besoin d'aide sur l'application LUKOS-REVISION.");
    a.innerHTML = `<svg viewBox="0 0 32 32" width="26" height="26" aria-hidden="true"><path fill="#fff" d="M16 3C8.8 3 3 8.7 3 15.8c0 2.5.7 4.9 2 7L3 29l6.4-2c2 1.1 4.3 1.7 6.6 1.7 7.2 0 13-5.7 13-12.8S23.2 3 16 3zm0 23.4c-2.1 0-4.1-.6-5.9-1.7l-.4-.2-3.8 1.2 1.2-3.7-.3-.4a10.4 10.4 0 0 1-1.7-5.8C5.1 10 10 5.3 16 5.3S26.9 10 26.9 15.8 22 26.4 16 26.4zm6-7.8c-.3-.2-1.9-.9-2.2-1-.3-.1-.5-.2-.7.2l-1 1.2c-.2.2-.4.2-.7.1-.3-.2-1.4-.5-2.6-1.6-1-.9-1.6-1.9-1.8-2.2-.2-.3 0-.5.1-.7l.5-.6.3-.5v-.5l-1-2.4c-.3-.6-.5-.5-.7-.5h-.6c-.2 0-.6.1-.9.4-.3.3-1.2 1.1-1.2 2.7s1.2 3.2 1.4 3.4c.2.2 2.4 3.6 5.8 5 2.9 1.1 3.5.9 4.1.8.6-.1 1.9-.8 2.2-1.5.3-.8.3-1.4.2-1.5-.1-.2-.3-.3-.6-.4z"/></svg>`;
    document.body.appendChild(a);
  }

  /* ------------------------------------------------------------------ */
  /* Écrans hors connexion                                              */
  /* ------------------------------------------------------------------ */
  function renderNotConfigured() {
    if (!window.supabase) {   // bibliothèque Supabase non chargée : problème de connexion, pas de configuration
      app.innerHTML = `<div class="card" style="max-width:640px;margin:30px auto;text-align:center"><h2>📶 Connexion impossible</h2><p>LUKOS-REVISION n'arrive pas à se connecter. Vérifie ta connexion Internet (données mobiles ou Wi-Fi), puis réessaie.</p><p><button class="btn btn-primary" type="button" id="retryNet">Réessayer</button></p><p class="muted small">Si le problème continue, contacte l'assistance sur WhatsApp : ${esc(C.WHATSAPP_DISPLAY || "")}</p></div>`;
      document.getElementById("retryNet").addEventListener("click", () => location.reload());
      return;
    }
    app.innerHTML = `<div class="card" style="max-width:640px;margin:30px auto"><h2>Configuration requise</h2><p>Renseigne l'adresse et la clé de ton projet Supabase dans le fichier <b>config.js</b>, puis recharge la page.</p><p class="muted small">Voir le guide d'installation fourni avec l'application.</p></div>`;
  }
  function renderAuth() {
    if (S.authMode === "forgot") return renderForgot();
    const login = S.authMode !== "signup";
    app.innerHTML = `<div class="auth-wrap"><div class="auth">
      <div class="auth-head"><img class="big-logo" src="logo512.png" alt="Logo LUKOS-REVISION DAP / DQEG / CAT1-2" width="120" height="120"><h1>LUKOS-REVISION</h1><p class="muted">Ta plateforme de préparation aux examens</p>
      <div class="exam-tags"><span class="badge exam-DAP acc">DAP</span><span class="badge exam-DQEG acc">DQEG</span><span class="badge exam-CAT acc">CAT-1/CAT-2 INFANTERIE</span><span class="badge exam-BNSP acc">CAT-1/CAT-2 BNSP</span><span class="badge exam-POLICE acc">POLICE · SOUS-OFFICIERS</span></div></div>
      <div class="card">
        <div class="seg" role="tablist"><button data-act="auth-mode" data-mode="login" class="${login ? "on" : ""}">Se connecter</button><button data-act="auth-mode" data-mode="signup" class="${!login ? "on" : ""}">Créer un compte</button></div>
        ${login ? `<form id="loginForm" autocomplete="on" novalidate>
          <label for="lPhone">Numéro de téléphone</label><input id="lPhone" inputmode="tel" autocomplete="username" placeholder="77 000 00 00" required>
          <label for="lPass">Mot de passe</label><input id="lPass" type="password" autocomplete="current-password" required minlength="6">
          <button class="btn btn-dark btn-block" style="margin-top:16px">Se connecter</button>
          <div class="msg" id="authMsg"></div>
          <p class="center" style="margin:12px 0 0"><button type="button" class="linkbtn" data-act="forgot">Mot de passe oublié ?</button></p></form>`
        : `<form id="signupForm" autocomplete="on" novalidate>
          <div class="grid" style="grid-template-columns:1fr 1fr;gap:10px"><div><label for="sFirst">Prénom</label><input id="sFirst" autocomplete="given-name" required maxlength="60"></div><div><label for="sLast">Nom</label><input id="sLast" autocomplete="family-name" required maxlength="60"></div></div>
          <label for="sService">Service / Corps</label><select id="sService" required>${serviceOptions("")}</select>
          <label for="sPhone">Numéro de téléphone</label><input id="sPhone" inputmode="tel" autocomplete="tel" placeholder="77 000 00 00" required>
          <label for="sPass">Mot de passe (6 caractères minimum)</label><input id="sPass" type="password" autocomplete="new-password" required minlength="6">
          <label for="sPass2">Confirmer le mot de passe</label><input id="sPass2" type="password" autocomplete="new-password" required minlength="6">
          <label class="check"><input type="checkbox" id="sCgu" required> J'accepte que mes données (nom, téléphone) soient utilisées pour gérer mon accès.</label>
          <button class="btn btn-dark btn-block" style="margin-top:16px">Créer mon compte</button>
          <p class="hint">Numéro sénégalais commençant par 70, 75, 76, 77 ou 78. Ton numéro te servira d'identifiant.</p>
          <div class="msg" id="authMsg"></div></form>`}
      </div></div></div>`;
  }
  function renderNoProfile() {
    app.innerHTML = `<div class="card center" style="max-width:520px;margin:30px auto"><h2>Profil introuvable</h2><p>Ton compte existe mais son profil n'a pas pu être chargé. Contacte l'assistance.</p><button class="btn btn-ghost" data-act="logout">Déconnexion</button></div>`;
  }
  function renderBlocked() {
    app.innerHTML = `<div class="card center" style="max-width:520px;margin:30px auto"><h2>Compte bloqué</h2><p>Ton compte a été bloqué par l'administrateur. Contacte l'assistance au <b>${esc(C.CONTACT_DISPLAY)}</b>.</p><button class="btn btn-ghost" data-act="logout">Déconnexion</button></div>`;
  }

  let busy = false;
  async function doLogin(ev) {
    ev.preventDefault(); if (busy) return;
    const msg = document.getElementById("authMsg");
    const phone = phoneNormalize(document.getElementById("lPhone").value);
    const pass = document.getElementById("lPass").value;
    if (!phone) { msg.className = "msg err"; msg.textContent = "Numéro invalide (70, 75, 76, 77 ou 78 suivi de 7 chiffres)."; return; }
    busy = true; msg.className = "msg"; msg.textContent = "Connexion…";
    try {
      const { data, error } = await sb.auth.signInWithPassword({ email: authEmail(phone), password: pass });
      if (error) { msg.className = "msg err"; msg.textContent = /rate|too many/i.test(error.message) ? "Trop de tentatives. Patiente quelques minutes." : "Numéro ou mot de passe incorrect."; return; }
      S.session = data.session; await afterLogin();
    } catch (e) { msg.className = "msg err"; msg.textContent = errText(e); }
    finally { busy = false; }
  }
  async function doSignup(ev) {
    ev.preventDefault(); if (busy) return;
    const msg = document.getElementById("authMsg"); msg.className = "msg err";
    const first = document.getElementById("sFirst").value.trim(), last = document.getElementById("sLast").value.trim();
    const phone = phoneNormalize(document.getElementById("sPhone").value);
    const p1 = document.getElementById("sPass").value, p2 = document.getElementById("sPass2").value;
    if (first.length < 2 || last.length < 2) return (msg.textContent = "Prénom et nom obligatoires.");
    const service = document.getElementById("sService").value;
    if (!SERVICES.some((s) => s[0] === service)) return (msg.textContent = "Choisis ton service ou corps (Gendarmerie, Armée, BNSP ou Police).");
    if (!phone) return (msg.textContent = "Numéro sénégalais invalide.");
    if (p1.length < 6) return (msg.textContent = "Le mot de passe doit contenir au moins 6 caractères.");
    if (p1.replace(/\D/g, "").includes(phone.slice(4))) return (msg.textContent = "Le mot de passe ne doit pas contenir ton numéro.");
    if (p1 !== p2) return (msg.textContent = "Les mots de passe ne correspondent pas.");
    if (!document.getElementById("sCgu").checked) return (msg.textContent = "Coche la case d'acceptation pour continuer.");
    busy = true; msg.className = "msg"; msg.textContent = "Création du compte…";
    try {
      const { data, error } = await sb.auth.signUp({ email: authEmail(phone), password: p1, options: { data: { first_name: first, last_name: last, phone, service } } });
      if (error) { msg.className = "msg err"; msg.textContent = /already|registered|exists/i.test(error.message) ? "Ce numéro a déjà un compte. Connecte-toi." : /password/i.test(error.message) ? "Mot de passe trop faible. Choisis-en un plus solide." : "Création impossible. Réessaie."; return; }
      if (!data.session) { S.authMode = "login"; renderAuth(); toast("Compte créé. Connecte-toi maintenant.", "ok"); return; }
      S.session = data.session;
      try { await sb.rpc("set_my_service", { p_service: service }); } catch (e) { /* déjà repris depuis l'inscription */ }
      await afterLogin(); toast("Bienvenue sur LUKOS-REVISION !", "ok");
    } catch (e) { msg.className = "msg err"; msg.textContent = errText(e); }
    finally { busy = false; }
  }
  async function afterLogin() {
    await loadAccount();
    S.data = {}; S.attempts = {};
    go("#/");
    flushPending(); setTimeout(prefetchOffline, 2500);
  }
  let userLogout = false;
  async function logout() {
    userLogout = true;
    try { await sb.auth.signOut({ scope: "local" }); } catch (e) { /* ignore */ }
    try { Object.keys(localStorage).filter((k) => /^sb-.*-auth-token$/.test(k)).forEach((k) => localStorage.removeItem(k)); } catch (e) { /* */ }
    await idb.clear(); S.offline = false; S.offMeta = {}; S.verifiedAt = 0; PRES.first = true; PRES.at = 0;
    S.session = null; S.profile = null; S.enr = {}; S.data = {}; S.attempts = {}; S.payments = []; S.act = null; S.quiz = null; S.rev = null; S.rv = null; S.exam = null; S.deviceBlocked = false; S.authMode = "login"; clearInterval(exTick); ttsStop();
    go("#/");
  }

  /* ------------------------------------------------------------------ */
  /* Accueil : choix du parcours                                        */
  /* ------------------------------------------------------------------ */
  function statusBadge(code) {
    if (isAdmin()) return `<span class="badge ok">ACCÈS ADMIN</span>`;
    const ex = examByCode(code);
    const e = S.enr[code];
    const pend = S.payments.find((p) => p.exam_code === code && p.status === "pending");
    if (e && e.status === "active") return `<span class="badge ok">✓ ACTIF · ACCÈS ILLIMITÉ</span>`;
    if (e && e.status === "suspended") return `<span class="badge bad">SUSPENDU</span>`;
    if (pend) return `<span class="badge warn">⏳ PAIEMENT EN VÉRIFICATION</span>`;
    if (e && e.status === "rejected") return `<span class="badge bad">PAIEMENT REFUSÉ</span>`;
    return ex && ex.is_open ? `<span class="badge fill">ACTIVER · ${esc(fmtXof(ex.price_xof))} · ACCÈS ILLIMITÉ</span>` : `<span class="badge">BIENTÔT</span>`;
  }
  /* Bandeau « délai d'activation » (15 jours après l'inscription) */
  const fmtDay = (d) => d ? new Date(new Date(d).getTime() - 1000).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric" }) : "—";
  function actBanner(withBtn) {
    const a = S.act;
    if (isAdmin() || !a || a.state === "active") return "";
    if (S.payments.some((p) => p.status === "pending")) {
      return withBtn ? `<div class="act-bar act-wait"><span><b>⏳ Paiement en cours de vérification</b>Ton compte est conservé pendant la vérification de ton paiement.</span></div>` : "";
    }
    const n = Number(a.days_left) || 0, day = esc(fmtDay(a.deadline));
    const T = {
      countdown: ["act-warn", "⚠️ Active un parcours pour garder ton compte",
        n <= 1 ? `C'est ton <b>dernier jour</b> : ton compte sera supprimé si aucun parcours n'est activé avant le ${day}.`
               : `Ton compte sera supprimé dans <b>${n} jours</b> (le ${day}) si aucun parcours n'est activé.`],
      expired: ["act-bad", "⛔ Délai d'activation dépassé", "Le délai de 15 jours pour activer un parcours est dépassé. Active un parcours dès maintenant pour conserver ton compte, sinon il sera supprimé."],
      reminder: ["act-bad", "📢 Dernier rappel", `Active un parcours avant le <b>${day}</b>, sinon ton compte sera supprimé.`],
      reminder_expired: ["act-bad", "⛔ Date limite dépassée", `La date limite du ${day} est passée. Ton compte peut être supprimé à tout moment : active un parcours maintenant pour le conserver.`]
    }[a.state];
    if (!T) return "";
    return `<div class="act-bar ${T[0]}" role="status"><span><b>${T[1]}</b>${T[2]}</span>${withBtn ? `<button type="button" class="btn btn-primary btn-sm" data-act="act-go">Activer un parcours</button>` : ""}</div>`;
  }
  /* Annonce « essai gratuit » : comptes sans parcours activé, une fois par jour, 3 fois au maximum,
     et plus du tout dès qu'ils ont ouvert un essai. */
  function trialAnnounce() {
    if (parts().length || document.getElementById("trialNews") || document.getElementById("lkaOverlay")) return;   // seulement sur la page des parcours, jamais par-dessus une annonce
    if (!S.profile || isAdmin() || S.offline || S.exams.some((e) => hasAccess(e.code)) || !S.exams.some(trialOk)) return;
    const st = LS.get("trialnews", { n: 0, day: "", tried: false });
    if (st.tried || st.n >= 3 || st.day === today()) return;
    LS.set("trialnews", { n: st.n + 1, day: today(), tried: false });
    const first = S.exams.find(trialOk);
    const box = document.createElement("div"); box.className = "rp-overlay"; box.id = "trialNews";
    box.innerHTML = `<div class="rp-box" role="dialog" aria-modal="true" aria-labelledby="tnT" style="text-align:center">
      <div style="font-size:2.6rem">🎁</div><h2 id="tnT">Nouveau : l'essai gratuit</h2>
      <p>Avant de payer, découvre gratuitement chaque parcours <b>exactement comme il s'affichera après activation</b> : fiches, quiz, examen blanc et Julien – IA, avec une partie des questions ouverte.</p>
      <p class="small muted">Touche un parcours marqué « 🎁 ESSAI GRATUIT » sur la page des parcours.</p>
      <div class="row" style="justify-content:center;margin-top:12px"><a class="btn btn-primary" href="#/p/${esc(first.code)}" data-tn="go">Essayer maintenant</a><button type="button" class="btn btn-ghost" data-tn="close">Plus tard</button></div></div>`;
    box.addEventListener("click", (e) => { if (e.target === box || e.target.closest("[data-tn]")) { box.remove(); setTimeout(() => lkaShow(false), 600); } });
    document.body.appendChild(box);
  }
  function renderHome() {
    homeBottomNav("home");
    setTimeout(trialAnnounce, 1200);
    const name = esc(S.profile.first_name);
    const resume = homeResume();
    app.innerHTML = `<section class="home-hero"><div class="home-hello">Bonjour ${name}</div><p>${resume ? "Reprends là où tu t'es arrêté, ou choisis un parcours." : "Choisis ton parcours de révision."}</p></section>
      <div id="t3Slot"></div>
      ${resume}
      ${qdjSlot()}
      ${actBanner(true)}
      ${!isAdmin() && S.profile.service === null ? serviceCard() : ""}
      ${homeExamLists()}
      ${isAdmin() ? "" : `<a class="ex-banner" href="#/envoyer"><span class="ex-ico" aria-hidden="true">📤</span><span><b>Partage tes documents</b><small>Cours, sujets, annales… envoie-les pour enrichir les parcours de tous les candidats.</small></span><span class="ex-go" aria-hidden="true">${icon("next", 22)}</span></a>`}
      <div class="tip">${icon("info", 22)}<span>🎁 <b>Essai gratuit</b> : ouvre un parcours non activé pour le découvrir gratuitement, tel qu'il s'affichera après activation. Chaque parcours s'active séparément après validation de ton paiement Wave. <b>Paiement unique, sans abonnement mensuel</b> : l'accès est illimité dans le temps. Une fois activé, il est téléchargé automatiquement pour être utilisable même sans Internet.</span></div>`;
    // bienvenue d'abord (parcours tout juste activé), puis le code de secours ; rien de tout ça avant une activation
    // puis les annonces de l'administrateur, quand aucune autre fenêtre n'est ouverte
    setTimeout(() => { if (!showWelcome()) showRecovery().then((r) => { if (!r) lkaShow(false); }, () => lkaShow(false)); }, 400);
    qdjFill();
    t3Fill();
  }
  /* Message de bienvenue après validation d'un paiement : affiché une seule fois par parcours,
     tout de suite si l'application est ouverte (vérification automatique toutes les 30 s), sinon à la prochaine ouverture. */
  const welKey = (code) => "welcome:" + code + ":" + (S.session ? S.session.user.id : "");
  function welcomePending() {
    if (!S.session || !S.profile || isAdmin()) return [];
    const recent = Date.now() - 7 * 864e5;
    return S.exams.filter((e) => { const r = S.enr[e.code];
      return r && r.status === "active" && hasAccess(e.code) && r.activated_at && new Date(r.activated_at).getTime() >= recent && !LS.get(welKey(e.code)); });
  }
  function showWelcome() {
    if (document.getElementById("welOverlay") || document.getElementById("recOverlay") || exRunning()) return false;
    const list = welcomePending(); if (!list.length) return false;
    const ex = list[0], first = esc((S.profile.first_name || "").split(" ")[0]);
    const libs = LIB_ORDER.map((k) => (LIB_META[k] || {}).short).filter(Boolean).join(", ");
    const box = document.createElement("div");
    box.id = "welOverlay"; box.className = "wel-overlay";
    box.innerHTML = `<div class="wel-box exam-${esc(ex.code)}" role="dialog" aria-modal="true" aria-labelledby="welT">
      <div class="wel-confetti" aria-hidden="true">${Array.from({ length: 18 }, (_, i) => `<i style="--i:${i}"></i>`).join("")}</div>
      <div class="wel-badge">${icon("check", 34)}</div>
      <p class="wel-kicker">PARCOURS ACTIVÉ</p>
      <h2 id="welT">Bienvenue dans le parcours ${esc(ex.name)}${first ? ", " + first : ""} !</h2>
      <p class="wel-sub">${S.payments.some((p) => p.exam_code === ex.code && p.status === "successful") ? "Ton paiement est validé." : "🎁 Ce parcours t'est offert par LUKOS-REVISION."} Tout est débloqué, sans limite de temps.</p>
      <ul class="wel-list">
        <li>${icon("book", 20)}<span><b>Toutes les questions</b> de toutes les matières, en fiches</span></li>
        <li>${icon("bolt", 20)}<span><b>Quiz illimités</b> et <b>simulateur d'examen</b> noté sur 20</span></li>
        <li>${icon("download", 20)}<span><b>Hors connexion</b> : le parcours se télécharge sur ton téléphone</span></li>
        <li>${icon("shield", 20)}<span><b>Bibliothèque offerte</b> : ${esc(libs)}</span></li>
        <li>${icon("chat", 20)}<span><b>Julien – IA</b> répond à tes questions de cours</span></li>
      </ul>
      <a class="btn btn-primary btn-block wel-go" href="#/p/${esc(ex.code)}" data-act="wel-close" data-code="${esc(ex.code)}">Commencer à réviser</a>
      <button type="button" class="wel-later" data-act="wel-close" data-code="${esc(ex.code)}">Plus tard</button></div>`;
    document.body.appendChild(box);
    document.documentElement.classList.add("inst-lock");
    const go = box.querySelector(".wel-go"); if (go) go.focus();
    return true;
  }
  function closeWelcome(code) {
    if (code) LS.set(welKey(code), Date.now());
    const o = document.getElementById("welOverlay"); if (o) o.remove();
    document.documentElement.classList.remove("inst-lock");
    if (welcomePending().length) setTimeout(showWelcome, 600);   // plusieurs parcours validés d'un coup
    else setTimeout(() => showRecovery().then((r) => { if (!r) lkaShow(false); }, () => lkaShow(false)), 600);   // puis le code de secours, s'il n'a pas encore été noté, puis les annonces
  }
  /* Carte « Reprendre » : la dernière matière révisée dans un parcours activé (position gardée sur le téléphone) */
  function homeResume() {
    if (!S.session || isAdmin()) return "";
    const uid = S.session.user.id, best = { at: 0 };
    try {
      for (let k = 0; k < localStorage.length; k++) {
        const key = localStorage.key(k) || "";
        const m = key.match(/^lk:revpos:([^:]+):(\d+):(.+)$/);
        if (!m || m[3] !== uid || !hasAccess(m[1])) continue;
        const v = JSON.parse(localStorage.getItem(key) || "null");
        if (v && v.at > best.at && v.i > 0 && v.i < v.n - 1) Object.assign(best, v, { code: m[1], sid: m[2] });
      }
    } catch (e) { return ""; }
    const ex = best.code && examByCode(best.code);
    if (!ex) return "";
    const pct = Math.round(((best.i + 1) / best.n) * 100);
    return `<section class="home-resume exam-${esc(ex.code)}" aria-label="Reprendre"><div class="hr-top"><span class="hr-lab">REPRENDRE · ${esc(ex.name)}</span><span class="hr-pct">${pct} %</span></div>
      <b class="hr-sub">${esc(best.sn || "Ta dernière révision")}</b><small>Question ${best.i + 1} sur ${best.n}</small>
      <div class="bar hr-bar"><i style="width:${pct}%"></i></div>
      <div class="hr-btns"><a class="btn btn-primary" href="#/p/${esc(ex.code)}/revision/${esc(best.sid)}">Continuer</a><a class="btn btn-soft" href="#/p/${esc(ex.code)}/quiz">Quiz rapide</a></div></section>`;
  }
  /* Ordre de la page des parcours :
     1. parcours activés  2. module RDG-RSA offert (juste en dessous, bien visible)  3. parcours à activer.
     Sans aucun parcours activé : tous les parcours, puis le module RDG-RSA verrouillé en bas. */
  function homeExamLists() {
    const row = (e) => `
        <button class="exam-row exam-${esc(e.code)}" data-act="open-exam" data-exam="${esc(e.code)}">
          <span class="exam-ico">${icon((EXAM_META[e.code] || {}).icon || "book", 28)}</span>
          <span class="exam-txt"><b>${esc(e.name)}</b><small>${esc(e.full_name)}</small><span class="exam-chips">${statusBadge(e.code)}${S.offMeta[e.code] && hasAccess(e.code) ? ` <span class="badge off">📥 HORS CONNEXION</span>` : ""}${trialOk(e) ? ` <span class="badge trial">🎁 ESSAI GRATUIT</span>` : !hasAccess(e.code) && trialUsed(e.code) ? ` <span class="badge">ESSAI UTILISÉ</span>` : ""}</span></span>
          <span class="exam-go">${icon("next", 22)}</span>
        </button>`;
    const on = S.exams.filter((e) => hasAccess(e.code)), off = S.exams.filter((e) => !hasAccess(e.code));
    if (!on.length) return `<div class="label-up">MES PARCOURS</div><div class="exam-list">${S.exams.map(row).join("")}</div>${crsHomeCard()}`;
    return `<div class="label-up">${isAdmin() ? "TOUS LES PARCOURS" : on.length > 1 ? "MES PARCOURS ACTIVÉS" : "MON PARCOURS ACTIVÉ"}</div><div class="exam-list">${on.map(row).join("")}</div>
      ${crsHomeCard(true)}
      ${off.length ? `<div class="label-up crs-label">AUTRES PARCOURS À ACTIVER</div><div class="exam-list">${off.map(row).join("")}</div>` : ""}`;
  }
  function serviceCard() {
    return `<form class="card ex-service" id="serviceForm"><b>Complète ton profil</b><p class="small muted">Indique ton service ou corps pour que nous puissions mieux t'accompagner.</p>
      <div class="row"><select id="svcSel" style="flex:1;min-width:200px" aria-label="Service / Corps">${serviceOptions("")}</select><button class="btn btn-primary">Enregistrer</button></div></form>`;
  }
  async function saveService(ev) {
    ev.preventDefault();
    const v = document.getElementById("svcSel").value;
    if (!SERVICES.some((s) => s[0] === v)) return toast("Choisis ton service ou corps.", "err");
    const { error } = await sb.rpc("set_my_service", { p_service: v });
    if (error) return toast(errText(error), "err");
    await loadAccount(); toast("Profil complété ✓", "ok"); route();
  }
  function homeBottomNav(cur) {
    const items = [["home", "#/", "home", "Parcours"], ["profil", "#/profil", "user", "Mon compte"]].concat(isAdmin() ? [["admin", "#/admin", "shield", "Admin"]] : [["suggestions", "#/suggestions", "idea", "Suggestions"]]);
    bottomnav.className = "bottomnav show home-nav n" + items.length;
    bottomnav.innerHTML = items.map(([k, h, ic, l]) => `<a href="${h}" class="bn bn-${k} ${cur === k ? "on" : ""}">${icon(ic, 20)}<span>${l}</span></a>`).join("");
    if (isAdmin()) refreshBadges();
  }

  /* ------------------------------------------------------------------ */
  /* Parcours                                                           */
  /* ------------------------------------------------------------------ */
  function examBottomNav(code, cur) {
    const items = courseOfExam(code)
      ? [["accueil", "home", "Accueil"], ["cours", "file", "Cours"], ["matieres", "book", "Révision"], ["quiz", "target", "Quiz"], ["recherche", "search", "Recherche"]]
      : [["accueil", "home", "Accueil"], ["matieres", "book", "Matières"], ["quiz", "target", "Quiz"], ["recherche", "search", "Recherche"], ["documents", "file", "Documents"]];
    bottomnav.className = "bottomnav show exam-" + code;
    bottomnav.innerHTML = items.map(([k, i, l]) => `<a href="#/p/${code}/${k}" class="bn bn-${k} ${cur === k ? "on" : ""}">${icon(i, 20)}<span>${l}</span></a>`).join("");
  }
  function hero(exam, title, sub, crumb) {
    const back = crumb ? "#/p/" + exam.code : "#/";
    return `<section class="hero"><div class="hero-top"><a class="icon-btn" href="${back}" aria-label="Retour">${icon("back", 22)}</a><div class="crumb"><a href="#/">Parcours</a> › ${crumb ? `<a href="#/p/${exam.code}">${esc(exam.name)}</a> › ${esc(crumb)}` : esc(exam.name)}</div></div><h1>${esc(title)}</h1><p>${esc(sub)}</p></section>` + (inTrial(exam.code) ? trialBar(exam) : "");
  }

  /* Statistiques d'usage : on compte seulement « tel membre a ouvert telle partie tel jour ». */
  const TRACK_AT = new Map();
  function track(exam, kind) {
    if (!S.session || isAdmin() || S.offline) return;
    const k = exam + "|" + kind, t = Date.now();
    if (t - (TRACK_AT.get(k) || 0) < 5 * 60000) return;
    TRACK_AT.set(k, t);
    sb.rpc("lk_track", { p_exam: exam || "", p_kind: kind }).then(() => {}, () => {});
  }
  /* Présence (rapport du jour en direct) : ouverture de l'application, temps passé, dernière page vue.
     Un petit signal au plus une fois par minute, seulement quand l'application est à l'écran. */
  const PRES = { at: 0, first: true, hiddenAt: 0 };
  function presPage() {
    const p = parts();
    if (p[0] === "p" && p[1]) return (p[1] + "/" + (p[2] || "accueil")).slice(0, 40);
    return (p[0] || "parcours").slice(0, 40);
  }
  function ping(open) {
    if (!configured || !S.session || !S.profile || isAdmin() || S.offline) return;
    const first = PRES.first;
    if (!open && !first && Date.now() - PRES.at < 55000) return;
    PRES.at = Date.now(); PRES.first = false;
    sb.rpc("lk_ping", { p_open: !!(open || first), p_page: presPage(), p_device: deviceLabel() }).then(() => {}, () => {});
  }
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) { PRES.hiddenAt = Date.now(); return; }
    const away = PRES.hiddenAt ? Date.now() - PRES.hiddenAt : 0; PRES.hiddenAt = 0;
    ping(away > 10 * 60000);                     // retour après plus de 10 min : nouvelle ouverture
  });
  setInterval(() => { if (document.visibilityState === "visible") ping(false); }, 60000);

  /* Activation automatique : dès que l'administrateur valide (ou refuse, ou offre) un parcours,
     le téléphone du candidat le voit sans fermer l'application :
     - toutes les 30 s tant qu'un paiement est en vérification ;
     - à chaque retour dans l'application (après WhatsApp, Wave…). */
  const ACTW = { busy: false, at: 0 };
  const actSig = (enr, pend) => Object.keys(enr).sort().map((k) => k + ":" + enr[k].status).join("|") + "#" + pend.map((p) => p.id).sort().join(",");
  async function checkActivation(force) {
    if (!configured || !S.session || !S.profile || isAdmin() || S.offline || S.profile.is_blocked || ACTW.busy) return;
    const pendBefore = S.payments.filter((p) => p.status === "pending");
    if (!force && !pendBefore.length) return;
    if (Date.now() - ACTW.at < 20000) return;
    ACTW.busy = true; ACTW.at = Date.now();
    try {
      const uid = S.session.user.id;
      const [e, p] = await Promise.all([
        sb.from("enrollments").select("exam_code,status").eq("user_id", uid),
        sb.from("payments").select("id").eq("user_id", uid).eq("status", "pending")
      ]);
      if (e.error || p.error) return;
      const enrNow = {}; (e.data || []).forEach((r) => (enrNow[r.exam_code] = r));
      if (actSig(enrNow, p.data || []) === actSig(S.enr, pendBefore)) return;      // rien n'a changé
      const had = new Set(S.exams.filter((x) => hasAccess(x.code)).map((x) => x.code));
      const pendIds = new Set(pendBefore.map((x) => x.id));
      await loadAccount();
      const opened = S.exams.filter((x) => hasAccess(x.code) && !had.has(x.code));
      const refused = S.payments.filter((x) => pendIds.has(x.id) && x.status === "rejected");
      if (opened.length) {
        toast("🎉 Ton parcours " + opened.map((x) => x.name).join(", ") + " est activé ! Accès complet et illimité.", "ok");
        setTimeout(prefetchOffline, 1500);
        setTimeout(showWelcome, 900);
      } else if (refused.length) toast("Ton paiement pour " + refused.map((x) => examName(x.exam_code)).join(", ") + " a été refusé. Le motif est affiché sur la page du parcours.", "err");
      // on ne coupe pas un quiz ou un examen en cours : la page se met à jour à la prochaine navigation
      const p0 = parts();
      if (exRunning() || (S.quiz && !S.quiz.finished && p0[2] === "quiz")) return;
      route();
    } catch (err) { /* réseau : nouvel essai plus tard */ }
    finally { ACTW.busy = false; }
  }
  setInterval(() => { if (document.visibilityState === "visible") checkActivation(false); }, 30000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) checkActivation(true); });
  const TRACK_KIND = { matieres: "revision", revision: "revision", cours: "cours", annales: "annales", sujets: "sujets", quiz: "quiz", revoir: "quiz", examen: "examen", documents: "documents", recherche: "recherche", incontournables: "incontournables", directive: "revision" };
  async function renderExam(code, page, rest) {
    const exam = examByCode(code);
    document.body.className = "exam-" + code;
    const trial = !hasAccess(code);
    if (trial) {
      // sans activation : le parcours s'affiche à l'identique, en mode essai (ou la page de paiement)
      if (page === "activer" || !trialOk(exam)) return renderActivation(exam);
      if (page === "essai") return go("#/p/" + code);              // anciens liens « essai »
      track(code, "essai");
      { const st = LS.get("trialnews", { n: 0, day: "" }); if (!st.tried) LS.set("trialnews", Object.assign(st, { tried: true })); }
    } else {
      if (page === "activer" || page === "essai") return go("#/p/" + code);
      if (TRACK_KIND[page]) track(code, TRACK_KIND[page]);
    }
    examBottomNav(code, page === "revision" ? "matieres" : page === "examen" || page === "revoir" ? "quiz" : page === "annales" || page === "sujets" || page === "incontournables" || page === "directive" ? "accueil" : page);
    if (trial && (page === "documents" || page === "annales" || page === "cours" || page === "sujets" || (page === "directive" && dirOf(code)))) { if (!S.data[code]) await trialView(code).catch(() => null); return trialLock(exam, page); }
    if (page === "cours" && courseOfExam(code)) {
      if (COURSES[rest[0]] && COURSES[rest[0]].replacedBy) return go(COURSES[COURSES[rest[0]].replacedBy].base);   // anciens liens vers la Constitution 2018
      const list = coursesOfExam(code), pick = list.find((c) => c.code === rest[0]);
      if (pick) { crsUse(pick.code); return await renderCourse(rest[1]); }
      if (/^\d+$/.test(rest[0] || "")) { crsUse(list[0].code); return go(list[0].base + "/" + rest[0]); }   // anciens liens « cours/12 »
      if (list.length === 1) { crsUse(list[0].code); return await renderCourse(); }
      return renderCourseLib(exam);
    }
    if (page === "sujets") { const sc = sujetsOfExam(code); if (!sc) return go("#/p/" + code); crsUse(sc.code); return await renderCourse(rest[0]); }
    app.innerHTML = `<div class="center-load"><div class="spinner"></div><p>Chargement du parcours ${esc(exam.name)}…</p></div>`;
    const d = trial ? await trialView(code) : await loadExamData(code);
    if (page === "matieres") return renderSubjects(exam, d);
    if (page === "revision") return renderRevision(exam, d, rest[0]);
    if (page === "quiz") return renderQuizSetup(exam, d);
    if (page === "examen") return await renderExamSim(exam, d);
    if (page === "recherche") return renderSearch(exam, d);
    if (page === "documents") return await renderDocuments(exam);
    if (page === "annales") return await renderAnnales(exam, d, rest[0]);
    if (page === "revoir") { S.rv = null; return renderReview(exam, d); }   // chaque visite = nouvelle séance
    if (page === "incontournables") return renderInc(exam, d);
    if (page === "directive") return renderDirective(exam, d, rest);
    return await renderExamHome(exam, d);
  }

  function offlineNote(exam, d) {
    if (isAdmin()) return "";
    if (S.offline) return `<div class="offnote">📴 Hors connexion — contenu téléchargé le ${esc(fmtDate(d.savedAt))}. Les résultats de tes quiz seront envoyés au retour d'Internet.</div>`;
    return d.savedAt ? `<div class="offnote ok">📥 Disponible hors connexion — à jour (${esc(fmtDate(d.savedAt))}).</div>` : "";
  }
  async function renderExamHome(exam, d) {
    const att = d.trial ? [] : await loadAttempts(exam.code).catch(() => []);
    const exAtt = isAdmin() || d.trial ? [] : await loadExamAttempts(exam.code).catch(() => []);
    const lk = d.trial ? ` <span class="lk-lock">🔒 après activation</span>` : "";
    const done = att.length, totalQ = att.reduce((a, x) => a + x.total, 0), good = att.reduce((a, x) => a + x.correct, 0);
    const avg = totalQ ? Math.round((good / totalQ) * 100) : 0;
    const subjName = (id) => (d.allSubjects.find((s) => s.id === id) || {}).name || "Toutes les matières";
    app.innerHTML = hero(exam, exam.name, (EXAM_META[exam.code] || {}).tagline || exam.full_name).replace('class="hero"', 'class="hero hero-stats"') +
      `<div class="stats"><div class="stat"><b>${d.questions.length}</b><span>${d.trial ? "Questions ouvertes" : "Questions"}</span></div><div class="stat"><b>${d.subjects.length}</b><span>Matières</span></div><div class="stat"><b>${done}</b><span>Quiz faits</span></div><div class="stat"><b>${avg} %</b><span>Réussite</span></div></div>
      ${offlineNote(exam, d)}
      <div class="actions">
        <a class="action a-blue" href="#/p/${exam.code}/matieres"><i>${icon("book", 24)}</i><b>Réviser</b><small>Fiches par matière</small></a>
        <a class="action a-orange" href="#/p/${exam.code}/quiz"><i>${icon("target", 24)}</i><b>Quiz</b><small>QCM ou auto-évaluation</small></a>
        <a class="action a-teal" href="#/p/${exam.code}/recherche"><i>${icon("search", 24)}</i><b>Rechercher</b><small>Une notion, un mot</small></a>
        <a class="action a-violet ${d.trial ? "locked" : ""}" href="#/p/${exam.code}/documents"><i>${icon("file", 24)}</i><b>Documents</b><small>PDF de référence</small></a>
      </div>
      ${isAdmin() ? "" : goalCard(exam)}
      ${d.trial || isAdmin() ? "" : progCard(exam, d)}
      ${dirBanner(exam, d)}
      ${incBanner(exam, d)}
      ${reviewBanner(exam)}
      ${ANN_EXAMS.includes(exam.code) ? `<a class="ex-banner ann-banner" href="#/p/${exam.code}/annales"><span class="ex-ico" aria-hidden="true">📜</span><span><b>Annales de l'examen</b><small>Les vrais sujets de l'examen ${esc(exam.name)} avec leur corrigé officiel${lk}</small></span><span class="ex-go" aria-hidden="true">${icon("next", 22)}</span></a>` : ""}
      ${courseOfExam(exam.code) ? `<a class="ex-banner crs-banner" href="#/p/${exam.code}/cours"><span class="ex-ico" aria-hidden="true">📘</span><span><b>${coursesOfExam(exam.code).length > 1 ? coursesOfExam(exam.code).length + " cours à lire" : "Cours complet"}</b><small>${esc(coursesOfExam(exam.code).map((c) => c.name).join(" · "))} — avec ta progression${lk}</small></span><span class="ex-go" aria-hidden="true">${icon("next", 22)}</span></a>` : ""}
      ${sujetsOfExam(exam.code) ? `<a class="ex-banner ann-banner" href="#/p/${exam.code}/sujets"><span class="ex-ico" aria-hidden="true">✍️</span><span><b>Sujets corrigés</b><small>${esc(sujetsOfExam(exam.code).full)} — énoncé puis corrigé${lk}</small></span><span class="ex-go" aria-hidden="true">${icon("next", 22)}</span></a>` : ""}
      <a class="ex-banner" href="#/p/${exam.code}/examen"><span class="ex-ico" aria-hidden="true">🎓</span><span><b>Simulateur d'examen</b><small>${d.trial ? "Essai : " + TRIAL_LIM.exam + " questions" : "10 à 30 questions"}, réponses rédigées, chronométré, corrigé et noté sur 20</small></span><span class="ex-go" aria-hidden="true">${icon("next", 22)}</span></a>
      ${isAdmin() ? "" : `<a class="ex-banner" href="#/envoyer/${esc(exam.code)}"><span class="ex-ico" aria-hidden="true">📤</span><span><b>Tu as des documents ${esc(exam.name)} ?</b><small>Cours, sujets, annales, corrigés… envoie-les à l'administrateur pour les ajouter au parcours.</small></span><span class="ex-go" aria-hidden="true">${icon("next", 22)}</span></a>`}
      <div class="grid-2">
        <div><div class="section-title"><h2>Matières</h2><a href="#/p/${exam.code}/matieres" class="small">Tout voir →</a></div>
          <div class="subject-list">${d.subjects.slice(0, 6).map((s, i) => subjectRow(exam, d, s, i)).join("") || emptyBox("Aucune question n'a encore été publiée pour ce parcours.")}</div></div>
        <div><div class="section-title"><h2>Mes derniers quiz</h2></div>
          <div class="card">${att.length ? `<div class="table-wrap"><table class="t"><tr><th>Date</th><th>Matière</th><th>Score</th></tr>${att.slice(0, 8).map((a) => `<tr><td>${esc(fmtDate(a.created_at))}</td><td>${esc(subjName(a.subject_id))}</td><td><b>${a.correct}/${a.total}</b> <span class="muted small">(${Math.round(a.correct / a.total * 100)}%)</span>${a.pending ? ' <span class="badge warn">À ENVOYER</span>' : ""}</td></tr>`).join("")}</table></div>` : `<div class="empty"><div class="e e-ico">${icon("target", 30)}</div><p>${d.trial ? "En essai gratuit, tes quiz ne sont pas enregistrés. Après activation, tes 8 derniers quiz s'affichent ici." : "Aucun quiz pour l'instant."}</p><a class="btn btn-primary" href="#/p/${exam.code}/quiz">Lancer mon premier quiz</a></div>`}</div></div>
      </div>`;
  }
  function emptyBox(t) { return `<div class="card empty"><div class="e e-ico">${icon("info", 30)}</div><p>${esc(t)}</p></div>`; }
  /* ----- Reprise de la révision : position gardée sur le téléphone, par matière ----- */
  const revKey = (code, sid) => "revpos:" + code + ":" + sid;
  function revSaved(code, sid, total) {
    const p = LS.get(revKey(code, sid), null);
    return p && p.i > 0 && p.i < (total || p.n) - 1 ? p : null;      // rien à reprendre au début ou à la fin
  }
  function revSave(r) {
    const [code, sid] = r.key.split(":");
    const sj = ((S.data[code] || {}).allSubjects || (S.data[code] || {}).subjects || []).find((x) => String(x.id) === String(sid));
    LS.set(revKey(code, sid), { i: r.i, n: r.list.length, shuffled: r.shuffled, ids: r.shuffled ? r.list.map((q) => q.id) : null, at: Date.now(), sn: sj ? sj.name : "" });
  }
  function subjectRow(exam, d, s, i) {
    const n = (d.bySubject.get(s.id) || []).length, p = revSaved(exam.code, s.id, n);
    if (d.trial && !n) return `<div class="subject locked"><div class="num">${i + 1}</div><div class="info"><b>${esc(s.name)}</b><span>🔒 Se débloque à l'activation du parcours</span></div><a class="btn btn-ghost btn-sm" href="#/p/${exam.code}/activer">🔒 Débloquer</a></div>`;
    if (d.trial) return `<div class="subject"><div class="num">${i + 1}</div><div class="info"><b>${esc(s.name)}</b><span>🎁 ${n} question${n > 1 ? "s" : ""} offerte${n > 1 ? "s" : ""} · 🔒 la suite après activation${p ? ` · <b>arrêté à la question ${p.i + 1}</b>` : ""}</span></div><a class="btn btn-primary btn-sm" href="#/p/${exam.code}/revision/${s.id}">${p ? "Reprendre" : "Réviser"}</a></div>`;
    const sv = seenPct(exam.code, d.bySubject.get(s.id) || []);
    return `<div class="subject"><div class="num">${i + 1}</div><div class="info"><b>${esc(s.name)}</b><span>${n} question${n > 1 ? "s" : ""} · ${sv} % vu${p ? ` · <b>arrêté à la question ${p.i + 1}</b>` : ""}</span></div><a class="btn btn-primary btn-sm" href="#/p/${exam.code}/revision/${s.id}">${p ? "Reprendre" : "Réviser"}</a></div>`;
  }
  function renderSubjects(exam, d) {
    app.innerHTML = hero(exam, "Matières", d.trial ? d.subjects.length + " matières · " + d.questions.length + " questions ouvertes dans l'essai gratuit." : d.questions.length + " questions réparties dans " + d.subjects.length + " matières.", "Matières") +
      `<div class="subject-list">${d.subjects.map((s, i) => subjectRow(exam, d, s, i)).join("") || emptyBox("Aucune question n'a encore été publiée pour ce parcours.")}</div>`;
  }

  /* ----- Révision (fiches) ----- */
  function watermark() {
    const t = (S.profile ? phonePretty(S.profile.phone) + " · LUKOS   " : "LUKOS   ").repeat(6);
    return `<div class="wm" aria-hidden="true">${esc((t + "\n").repeat(14))}</div>`;
  }
  function renderRevision(exam, d, sid) {
    const subject = d.subjects.find((s) => String(s.id) === String(sid));
    if (!subject) return go("#/p/" + exam.code + "/matieres");
    if (!S.rev || S.rev.key !== exam.code + ":" + sid) {
      const all = (d.bySubject.get(subject.id) || []).slice();
      S.rev = { key: exam.code + ":" + sid, list: all, i: 0, show: false, shuffled: false, mode: LS.get("revmode", "liste"), open: new Set(), seen: new Set() };
      const p = revSaved(exam.code, subject.id, all.length);
      if (p) S.rev.ask = p;                              // proposer de reprendre là où il s'était arrêté
    }
    TTS.loop = !!LS.get("ttsloop", false);
    if (!document.getElementById("revReadCss")) { const st = document.createElement("style"); st.id = "revReadCss"; st.textContent = ".rev-item.reading{outline:3px solid #F28C1E;outline-offset:2px;scroll-margin-top:90px}"; document.head.appendChild(st); }
    drawRevision(exam, subject);
  }
  function revResume(resume) {
    const r = S.rev; if (!r || !r.ask) return;
    const p = r.ask; delete r.ask;
    if (resume) {
      if (p.shuffled && Array.isArray(p.ids)) {
        const byId = new Map(r.list.map((q) => [q.id, q])), ord = p.ids.map((id) => byId.get(id)).filter(Boolean);
        r.list = ord.concat(r.list.filter((q) => !p.ids.includes(q.id))); r.shuffled = true;
      }
      r.i = Math.min(p.i, r.list.length - 1);
    } else { r.i = 0; LS.set(revKey(...r.key.split(":")), null); }
    r.show = false;
  }
  /* Badges d'une question : « Nouveau 2026-2027 », « Mis à jour 2026-2027 », « Tombé en 2021 »… */
  function qTags(q) {
    const t = Array.isArray(q && q.tags) ? q.tags : [];
    return t.map((x) => `<span class="badge ${/^Tombé/.test(x) ? "warn" : "ok"}">${/^Tombé/.test(x) ? "🎯 " : /^Mis à jour/.test(x) ? "🔄 " : "🆕 "}${esc(x)}</span>`).join("") +
      (q && impHas(q.id) ? `<span class="badge imp-badge">⭐ Susceptible de tomber</span>` : "");
  }
  function drawRevision(exam, subject) {
    const r = S.rev;
    if (r.ask) {
      const p = r.ask, when = new Date(p.at || Date.now()).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });
      app.innerHTML = hero(exam, subject.name, "Révision par fiches — " + r.list.length + " questions", "Révision") +
        `<div class="study"><div class="card center"><div style="font-size:2.4rem">📌</div><h2>Tu t'étais arrêté à la question ${p.i + 1} sur ${r.list.length}</h2>
        <p class="muted">Dernière révision de cette matière : ${esc(when)}.</p>
        <div class="bar" style="margin:12px 0"><i style="width:${Math.round((p.i + 1) / r.list.length * 100)}%"></i></div>
        <div class="row" style="justify-content:center"><button class="btn btn-primary" data-act="rev-resume">▶ Reprendre à la question ${p.i + 1}</button><button class="btn btn-ghost" data-act="rev-restart">↺ Recommencer depuis le début</button></div></div></div>`;
      return;
    }
    if (r.mode === "liste") return drawRevisionList(exam, subject);
    revSave(r);
    const q = r.list[r.i];
    app.innerHTML = hero(exam, subject.name, "Révision par fiches — question " + (r.i + 1) + " sur " + r.list.length, "Révision") +
      `<div class="study"><div class="bar" style="margin-bottom:14px"><i style="width:${((r.i + 1) / r.list.length) * 100}%"></i></div>
      <article class="qcard">${watermark()}
        <div class="qmeta"><span class="row" style="gap:6px"><span class="badge acc">${esc(subject.name)}</span>${qTags(q)}</span><span class="muted small">${r.i + 1} / ${r.list.length}</span></div>
        <div class="qtext">${esc(q.question)}</div>
        ${r.show ? `<div class="answer">${formatAnswer(q.answer)}</div>` : ""}
        <div class="row" style="margin-top:14px;position:relative"><button class="btn ${r.show ? "btn-ghost" : "btn-primary"}" data-act="rev-toggle">${r.show ? "Masquer la réponse" : "Afficher la réponse"}</button>
        <button class="btn btn-ghost btn-sm" data-act="rev-shuffle">${r.shuffled ? "Ordre normal" : "Mélanger"}</button><button class="btn btn-ghost btn-sm" data-act="rev-mode">☰ Voir en liste</button></div>
        <div class="row tools-row" style="position:relative">${listenBtn()}${ttsOk() ? `<button class="btn btn-ghost btn-sm" data-act="tts-auto">${TTS.auto ? "⏹ Arrêter la lecture continue" : "🎧 Lecture continue"}</button>` : ""}
          <button class="btn btn-ghost btn-sm" data-act="srs-toggle">${srsHas(q.id) ? "🔁 Dans « À revoir » ✓" : "🔁 À revoir"}</button>${impBtn(q, exam.code)}${reportBtn("question", q.id, exam.code, q.question, q.answer)}</div>
      </article>
      <div class="nav-q"><button class="btn btn-ghost" data-act="rev-prev" ${r.i === 0 ? "disabled" : ""}>← Précédente</button><button class="btn btn-primary" data-act="rev-next" ${r.i >= r.list.length - 1 ? "disabled" : ""}>Suivante →</button></div>
      <p class="hint center">Astuce : flèches ← → pour naviguer, barre d'espace pour afficher la réponse.</p>
      ${inTrial(exam.code) && r.i >= r.list.length - 1 ? trialCta(exam, "La suite de « " + subject.name + " » est dans le parcours complet") : ""}</div>`;
  }

  /* ----- Révision en liste : 10 questions par page, réponses cachées ----- */
  const REV_PAGE = 10;
  function revCount(r, exam, i) {                       // compte une fiche lue une seule fois par séance
    if (r.seen.has(i)) return;
    r.seen.add(i); trackActivity(1); if (r.list[i]) seenAdd(exam.code, r.list[i].id); LS.set("fiches:" + exam.code, (LS.get("fiches:" + exam.code, 0) || 0) + 1);
  }
  function revItem(r, exam, subject, i) {
    const q = r.list[i], open = r.open.has(i);
    return `<article class="qcard rev-item${TTS.on && TTS.list && TTS.list.i === i ? " reading" : ""}" data-i="${i}" style="margin-bottom:14px">${watermark()}
      <div class="qmeta"><span class="row" style="gap:6px"><span class="badge acc">${i + 1}</span>${qTags(q)}</span><span class="muted small">${i + 1} / ${r.list.length}</span></div>
      <div class="qtext">${esc(q.question)}</div>
      ${open ? `<div class="answer">${formatAnswer(q.answer)}</div>` : ""}
      <div class="row" style="margin-top:12px;position:relative"><button class="btn ${open ? "btn-ghost" : "btn-primary"} btn-sm" data-act="rev-one" data-i="${i}">${open ? "Masquer la réponse" : "Afficher la réponse"}</button>
        ${ttsOk() ? `<button class="btn btn-ghost btn-sm" data-act="tts" data-i="${i}">${TTS.on ? "⏹ Arrêter" : "🔊 Écouter"}</button>` : ""}<button class="btn btn-ghost btn-sm" data-act="srs-toggle" data-i="${i}">${srsHas(q.id) ? "🔁 Dans « À revoir » ✓" : "🔁 À revoir"}</button>${impBtn(q, exam.code)}${reportBtn("question", q.id, exam.code, q.question, q.answer)}</div>
    </article>`;
  }
  function drawRevisionList(exam, subject) {
    const r = S.rev, n = r.list.length, start = Math.floor(r.i / REV_PAGE) * REV_PAGE, end = Math.min(n, start + REV_PAGE);
    r.i = start; revSave(r);
    const idx = []; for (let i = start; i < end; i++) idx.push(i);
    const allOpen = idx.length && idx.every((i) => r.open.has(i)), page = start / REV_PAGE + 1, pages = Math.max(1, Math.ceil(n / REV_PAGE));
    const nav = `<div class="nav-q"><button class="btn btn-ghost" data-act="rev-prev" ${start === 0 ? "disabled" : ""}>← Page précédente</button><button class="btn btn-primary" data-act="rev-next" ${end >= n ? "disabled" : ""}>Page suivante →</button></div>`;
    app.innerHTML = hero(exam, subject.name, "Révision par fiches — questions " + (start + 1) + " à " + end + " sur " + n, "Révision") +
      `<div class="study"><div class="bar" style="margin-bottom:12px"><i style="width:${(end / n) * 100}%"></i></div>
      <div class="row" style="gap:8px;margin-bottom:14px;flex-wrap:wrap"><button class="btn ${allOpen ? "btn-ghost" : "btn-primary"} btn-sm" data-act="rev-all">${allOpen ? "Tout masquer" : "Tout afficher"}</button>
        <button class="btn btn-ghost btn-sm" data-act="rev-shuffle">${r.shuffled ? "Ordre normal" : "Mélanger"}</button>
        <button class="btn btn-ghost btn-sm" data-act="rev-mode">▣ Une par une</button>
        ${ttsOk() ? `<button class="btn btn-ghost btn-sm" data-act="tts-auto">${TTS.auto ? "⏹ Arrêter la lecture" : "🎧 Écouter (lecture continue)"}</button><button class="btn btn-ghost btn-sm" data-act="tts-loop">${TTS.loop ? "🔁 En boucle : oui" : "🔁 En boucle : non"}</button>` : ""}
        <span class="muted small" style="margin-left:auto;align-self:center">Page ${page} / ${pages}</span></div>
      ${idx.map((i) => revItem(r, exam, subject, i)).join("")}
      ${nav}
      <p class="hint center">Essaie de répondre de tête avant d'afficher la réponse : c'est ce qui fait le plus retenir.</p>
      ${inTrial(exam.code) && end >= n ? trialCta(exam, "La suite de « " + subject.name + " » est dans le parcours complet") : ""}</div>`;
  }
  function revAction(act, el) {
    const r = S.rev; if (!r) return;
    if (act === "rev-resume" || act === "rev-restart") revResume(act === "rev-resume");
    const p = parts(); const exam = examByCode(p[1]); const d = S.data[p[1]];
    const subject = d && d.subjects.find((s) => String(s.id) === String(p[3]));
    if (!exam || !subject) return;
    if (r.mode === "liste" && !r.ask) {
      if (act === "rev-one" && el) {                     // une seule réponse : mise à jour sur place, sans bouger la page
        const i = Number(el.dataset.i), card = el.closest(".rev-item"), q = r.list[i]; if (!q || !card) return;
        if (r.open.has(i)) { r.open.delete(i); const a = card.querySelector(".answer"); if (a) a.remove(); }
        else { r.open.add(i); revCount(r, exam, i); card.querySelector(".qtext").insertAdjacentHTML("afterend", `<div class="answer">${formatAnswer(q.answer)}</div>`); }
        el.textContent = r.open.has(i) ? "Masquer la réponse" : "Afficher la réponse";
        el.classList.toggle("btn-primary", !r.open.has(i)); el.classList.toggle("btn-ghost", r.open.has(i));
        const start = Math.floor(r.i / REV_PAGE) * REV_PAGE, end = Math.min(r.list.length, start + REV_PAGE), b = app.querySelector('[data-act="rev-all"]');
        let all = true; for (let k = start; k < end; k++) if (!r.open.has(k)) all = false;
        if (b) { b.textContent = all ? "Tout masquer" : "Tout afficher"; b.classList.toggle("btn-primary", !all); b.classList.toggle("btn-ghost", all); }
        return;
      }
      if (act === "rev-all") {
        const start = Math.floor(r.i / REV_PAGE) * REV_PAGE, end = Math.min(r.list.length, start + REV_PAGE);
        let all = true; for (let k = start; k < end; k++) if (!r.open.has(k)) all = false;
        for (let k = start; k < end; k++) { if (all) r.open.delete(k); else { r.open.add(k); revCount(r, exam, k); } }
      }
      if ((act === "rev-next" || act === "rev-prev") && TTS.list) ttsStop();
      if (act === "rev-next" && r.i + REV_PAGE < r.list.length) { r.i += REV_PAGE; drawRevision(exam, subject); return window.scrollTo(0, 0); }
      if (act === "rev-prev" && r.i > 0) { r.i = Math.max(0, r.i - REV_PAGE); drawRevision(exam, subject); return window.scrollTo(0, 0); }
      if (act === "rev-toggle") return;
    }
    if (act === "rev-mode") {                            // bascule liste <-> une par une, à la même question
      r.mode = r.mode === "liste" ? "fiche" : "liste"; LS.set("revmode", r.mode);
      if (TTS.on || TTS.auto) ttsStop();
      r.show = r.mode === "fiche" && r.open.has(r.i);
    }
    if (act === "rev-toggle") { r.show = !r.show; if (r.show) { trackActivity(1); if (r.list[r.i]) seenAdd(exam.code, r.list[r.i].id); LS.set("fiches:" + exam.code, (LS.get("fiches:" + exam.code, 0) || 0) + 1); } }
    if (act === "rev-next" && r.i < r.list.length - 1) { r.i++; r.show = false; if (TTS.on && !TTS.auto) ttsStop(); }
    if (act === "rev-prev" && r.i > 0) { r.i--; r.show = false; if (TTS.on && !TTS.auto) ttsStop(); }
    if (TTS.auto && (act === "rev-next" || act === "rev-prev")) r.show = true;
    if (act === "rev-shuffle") { r.shuffled = !r.shuffled; r.list = r.shuffled ? shuffle(r.list) : (d.bySubject.get(subject.id) || []).slice(); r.i = 0; r.show = false; r.open = new Set(); r.seen = new Set(); }
    drawRevision(exam, subject);
  }
  document.addEventListener("keydown", (e) => {
    if (!S.rev || parts()[2] !== "revision" || /input|textarea|select/i.test(e.target.tagName)) return;
    if (e.key === "ArrowRight") revAction("rev-next");
    else if (e.key === "ArrowLeft") revAction("rev-prev");
    else if (e.key === " " && S.rev.mode !== "liste") { e.preventDefault(); revAction("rev-toggle"); }
  });

  /* ----- Quiz ----- */
  function renderQuizSetup(exam, d) {
    if (S.quiz && S.quiz.exam === exam.code && !S.quiz.finished) return drawQuiz();
    if (!d.questions.length) { app.innerHTML = hero(exam, "Quiz " + exam.name, "Entraîne-toi et mesure ta progression.", "Quiz") + emptyBox("Le quiz sera disponible dès que les questions de ce parcours seront publiées."); return; }
    app.innerHTML = hero(exam, "Quiz " + exam.name, "Entraîne-toi et mesure ta progression.", "Quiz") +
      `<div class="card study"><form id="quizForm">
        <label for="qzSub">Matière</label><select id="qzSub"><option value="">Toutes les matières (${d.questions.length} questions${d.trial ? " ouvertes" : ""})</option>${d.subjects.map((s) => { const n = (d.bySubject.get(s.id) || []).length; return n ? `<option value="${s.id}">${esc(s.name)} (${n})</option>` : `<option disabled>🔒 ${esc(s.name)} (après activation)</option>`; }).join("")}${incOpts(d)}${dirOpts(exam.code, d)}</select>
        <label for="qzNum">Nombre de questions</label><select id="qzNum">${quizSizes(d)}</select>
        <label>Type de quiz</label>
        <div class="radio-cards"><label><input type="radio" name="qzMode" value="qcm" checked> QCM — 4 propositions</label><label><input type="radio" name="qzMode" value="auto"> Auto-évaluation — je me note</label></div>
        <p class="hint">QCM : choisis la bonne réponse parmi 4. Auto-évaluation : lis la question, réponds de tête, puis vérifie et indique si tu savais.</p>
        ${d.trial ? `<div class="offnote" style="margin-top:12px">🎁 <b>Essai gratuit : un seul quiz de ${TRIAL_LIM.quiz} questions.</b> À la fin de ce quiz, l'essai du parcours ${esc(exam.name)} sera terminé.</div>` : ""}
        <button class="btn btn-primary btn-block" style="margin-top:14px">${d.trial ? "Lancer mon quiz d'essai" : "Lancer le quiz"}</button></form></div>`;
  }
  function quizSizes(d) {
    const all = [10, 20, 30, 50];
    if (!d.trial) return all.map((n) => `<option ${n === 20 ? "selected" : ""}>${n}</option>`).join("");
    const list = [Math.min(TRIAL_LIM.quiz, d.questions.length)];
    return list.map((n, k) => `<option value="${n}" ${k === list.length - 1 ? "selected" : ""}>${n}</option>`).join("") +
      all.filter((n) => !list.includes(n)).map((n) => `<option disabled>🔒 ${n} (parcours complet)</option>`).join("");
  }
  function startQuiz(ev) {
    ev.preventDefault();
    const code = parts()[1], d = S.data[code];
    const sid = document.getElementById("qzSub").value;
    const n = Number(document.getElementById("qzNum").value) || 20;
    const mode = (document.querySelector('input[name="qzMode"]:checked') || {}).value === "auto" ? "auto" : "qcm";
    const inc = /^inc:/.test(sid) ? incPool(d, sid.slice(4)) : /^dir:/.test(sid) ? ((x) => (x ? dirPool(code, d, x.b, x.m, x.t) : []))(dirRef(code, sid.slice(4))) : null;   // sélection « Incontournables » ou « Directive 2027 »
    const pool = inc || (sid ? (d.bySubject.get(Number(sid)) || []) : d.questions);
    if (!pool.length) return toast("Aucune question disponible pour cette sélection.", "err");
    const items = shuffle(pool).slice(0, Math.min(n, pool.length)).map((q) => {
      let options = null;
      if (mode === "qcm") {
        const same = shuffle((d.bySubject.get(q.subject_id) || []).filter((x) => x.id !== q.id && x.answer !== q.answer));
        const others = same.length >= 3 ? same : same.concat(shuffle(d.questions.filter((x) => x.id !== q.id && x.answer !== q.answer && x.subject_id !== q.subject_id)));
        const picked = []; for (const o of others) { if (picked.length >= 3) break; if (!picked.includes(o.answer)) picked.push(o.answer); }
        options = shuffle([q.answer].concat(picked));
      }
      return { q, options, chosen: null, ok: null, shown: false };
    });
    S.quiz = { exam: code, subjectId: sid && !inc ? Number(sid) : null, mode, items, i: 0, finished: false, saved: false, trial: !!d.trial, dir: /^dir:/.test(sid) ? sid.slice(4) : null };
    drawQuiz();
  }
  function drawQuiz() {
    const z = S.quiz, exam = examByCode(z.exam), it = z.items[z.i], d = S.data[z.exam];
    try { jRefresh(); } catch (e) { /* */ }
    if (z.finished) return drawQuizEnd();
    const subj = (d.allSubjects.find((s) => s.id === it.q.subject_id) || {}).name || "";
    let body = "";
    if (z.mode === "qcm") {
      body = `<div class="choices">${it.options.map((o, k) => {
        let cls = "choice";
        if (it.chosen !== null) { if (o === it.q.answer) cls += " good"; else if (k === it.chosen) cls += " bad"; }
        return `<button class="${cls}" data-act="qz-pick" data-k="${k}" ${it.chosen !== null ? "disabled" : ""}><span class="letter">${"ABCD"[k]}</span><span class="ctext">${esc(o)}</span></button>`;
      }).join("")}</div>` +
      (it.chosen !== null ? `<div class="feedback ${it.ok ? "ok" : "bad"}">${it.ok ? "✓ Bonne réponse !" : "✗ Mauvaise réponse. La bonne réponse est :"}</div>${it.ok ? "" : `<div class="answer">${formatAnswer(it.q.answer)}</div>`}` : "");
    } else {
      body = it.shown ? `<div class="answer">${formatAnswer(it.q.answer)}</div>` + (it.ok === null ? `<div class="row" style="margin-top:14px;position:relative"><button class="btn btn-ok" data-act="qz-self" data-v="1">✓ Je savais</button><button class="btn btn-bad" data-act="qz-self" data-v="0">✗ À revoir</button></div>` : `<div class="feedback ${it.ok ? "ok" : "bad"}">${it.ok ? "✓ Notée comme sue" : "✗ Notée à revoir"}</div>`)
        : `<button class="btn btn-primary" style="margin-top:12px;position:relative" data-act="qz-show">Afficher la réponse</button>`;
    }
    const answered = z.mode === "qcm" ? it.chosen !== null : it.ok !== null;
    const score = z.items.filter((x) => x.ok).length;
    app.innerHTML = hero(exam, "Quiz " + exam.name, (z.mode === "qcm" ? "QCM" : "Auto-évaluation") + " — question " + (z.i + 1) + " sur " + z.items.length + " · score actuel " + score, "Quiz") +
      `<div class="study"><div class="bar" style="margin-bottom:14px"><i style="width:${((z.i + 1) / z.items.length) * 100}%"></i></div>
      <article class="qcard">${watermark()}<div class="qmeta"><span class="row" style="gap:6px"><span class="badge acc">${esc(subj)}</span>${qTags(it.q)}</span><span class="muted small">${z.i + 1} / ${z.items.length}</span></div>
      <div class="qtext">${esc(it.q.question)}</div>${body}${answered ? `<div class="row" style="margin-top:10px;position:relative">${impBtn(it.q, z.exam)}${reportBtn("question", it.q.id, z.exam, it.q.question, it.q.answer)}</div>` : ""}</article>
      <div class="nav-q"><button class="btn btn-ghost" data-act="qz-quit">Abandonner</button>${answered ? `<button class="btn btn-primary" data-act="qz-next">${z.i < z.items.length - 1 ? "Question suivante →" : "Voir mon résultat"}</button>` : ""}</div></div>`;
  }
  async function quizAction(act, el) {
    const z = S.quiz; if (!z) return;
    const it = z.items[z.i];
    if (act === "qz-pick" && it.chosen === null) { it.chosen = Number(el.dataset.k); it.ok = it.options[it.chosen] === it.q.answer; quizLearn(z, it); }
    if (act === "qz-show") it.shown = true;
    if (act === "qz-self" && it.ok === null) { it.ok = el.dataset.v === "1"; quizLearn(z, it); }
    if (act === "qz-next") { if (z.i < z.items.length - 1) z.i++; else { z.finished = true; await saveQuiz(); } }
    if (act === "qz-quit") { if (!confirm("Abandonner ce quiz ? Il ne sera pas enregistré.")) return; S.quiz = null; return route(); }
    drawQuiz(); window.scrollTo(0, 0);
  }
  /* réponse donnée : compteur du jour + liste « À revoir » */
  function quizLearn(z, it) {
    trackActivity(1); seenAdd(z.exam, it.q.id);
    if (!it.ok) srsAdd(z.exam, it.q);
    else if (srsHas(it.q.id)) srsAnswer(it.q.id, true);
  }
  async function saveQuiz() {
    const z = S.quiz; if (z.saved || z.trial) return;
    const correct = z.items.filter((x) => x.ok).length;
    const args = { p_exam: z.exam, p_subject_id: z.subjectId, p_mode: z.mode, p_total: z.items.length, p_correct: correct };
    try {
      if (S.offline) throw new Error("Failed to fetch");
      const { error } = await sb.rpc("complete_quiz", args);
      if (error) throw error;
      z.saved = true; delete S.attempts[z.exam];
    } catch (e) {
      if (isNetErr(e)) { await queuePending({ uid: S.session.user.id, at: Date.now(), args }); z.pending = true; delete S.attempts[z.exam]; }
      else toast("Résultat non enregistré : " + errText(e), "err");
    }
  }
  /* Fin du quiz d'essai : l'essai de ce parcours est terminé (une seule fois par parcours) */
  function trialFinish(code) {
    if (trialUsed(code)) return;
    S.trialDone[code] = true;
    sb.rpc("lk_trial_finish", { p_exam: code }).then(() => {}, () => {});
  }
  function drawQuizEnd() {
    const z = S.quiz, exam = examByCode(z.exam);
    if (z.trial) trialFinish(z.exam);
    try { jRefresh(); } catch (e) { /* */ }
    const correct = z.items.filter((x) => x.ok).length, pct = Math.round((correct / z.items.length) * 100);
    const wrong = z.items.filter((x) => !x.ok);
    const verdict = pct >= 80 ? "Excellent travail !" : pct >= 60 ? "Bon résultat, continue ainsi." : pct >= 40 ? "Des bases solides, mais il faut réviser." : "Reprends les fiches de révision puis réessaie.";
    app.innerHTML = hero(exam, "Résultat du quiz", verdict, "Quiz") +
      `<div class="study"><div class="card center"><div class="score-ring" style="--p:${pct}"><div>${pct}%</div></div><h2>${correct} / ${z.items.length} bonnes réponses</h2><p class="muted">${z.trial ? "🎁 Ton essai gratuit du parcours " + esc(exam.name) + " est maintenant terminé. Active le parcours complet pour continuer : toutes les questions, quiz illimités et progression enregistrée." : z.saved ? "Résultat enregistré dans ta progression." : z.pending ? "📴 Résultat gardé sur le téléphone : il sera ajouté à ta progression dès le retour d'Internet." : "Résultat non enregistré."}</p>
      <div class="row" style="justify-content:center">${z.trial ? `<a class="btn btn-primary" href="#/p/${exam.code}/activer">Activer le parcours</a><a class="btn btn-ghost" href="#/">Retour aux parcours</a>` : `<button class="btn btn-primary" data-act="qz-again">Nouveau quiz</button>${z.dir ? `<button class="btn btn-soft" data-act="dir-quiz" data-ref="${esc(z.dir)}">🎯 Refaire ce quiz</button><a class="btn btn-ghost" href="#/p/${exam.code}/directive">Directive 2027</a>` : ""}<a class="btn btn-ghost" href="#/p/${exam.code}">Retour au parcours</a>`}</div></div>
      ${wrong.length ? `<div class="card" style="margin-top:14px"><div class="row between"><h3 style="margin:0">À revoir (${wrong.length})</h3>${z.trial ? "" : `<a class="btn btn-soft btn-sm" href="#/p/${exam.code}/revoir/new">🔁 Ajoutées à « Mes questions à revoir »</a>`}</div>${wrong.map((x) => `<div class="review-item"><b>${esc(x.q.question)}</b><div class="answer">${formatAnswer(x.q.answer)}</div></div>`).join("")}</div>` : ""}
      ${z.trial ? trialCta(exam, pct >= 60 ? "Continue sur ta lancée" : "Progresse avec le parcours complet") : ""}</div>`;
  }

  /* ----- Recherche ----- */
  function renderSearch(exam, d) {
    app.innerHTML = hero(exam, "Recherche", d.trial ? "Essai gratuit : recherche dans les " + d.questions.length + " questions ouvertes. Après activation, la recherche porte sur tout le parcours " + exam.name + "." : "Retrouve une question ou une notion dans tout le parcours " + exam.name + ".", "Recherche") +
      `<div class="study"><input id="searchBox" type="search" placeholder="Ex. réquisition, flagrant délit, LRAC…" autocomplete="off" aria-label="Rechercher"><div id="searchOut" style="margin-top:14px"><p class="muted center">Tape au moins 2 caractères.</p></div></div>`;
    const box = document.getElementById("searchBox"); box.focus();
    let t = null;
    box.addEventListener("input", () => { clearTimeout(t); t = setTimeout(() => doSearch(d, box.value), 180); });
  }
  function doSearch(d, raw) {
    const out = document.getElementById("searchOut"); if (!out) return;
    const q = norm(raw.trim());
    if (q.length < 2) { out.innerHTML = `<p class="muted center">Tape au moins 2 caractères.</p>`; return; }
    const words = q.split(/\s+/).filter(Boolean);
    const hits = d.questions.map((x) => { const qq = norm(x.question), aa = norm(x.answer); if (!words.every((w) => qq.includes(w) || aa.includes(w))) return null; return { x, s: words.reduce((a, w) => a + (qq.includes(w) ? 3 : 0) + (aa.includes(w) ? 1 : 0), 0) }; }).filter(Boolean).sort((a, b) => b.s - a.s).slice(0, 60);
    const sname = (id) => (d.allSubjects.find((s) => s.id === id) || {}).name || "";
    const hl = raw.trim().split(/\s+/)[0];
    out.innerHTML = hits.length ? `<p class="muted small">${hits.length === 60 ? "60 premiers résultats" : hits.length + " résultat" + (hits.length > 1 ? "s" : "")}</p>` + hits.map(({ x }) => `<details class="card" style="margin-bottom:10px"><summary style="cursor:pointer"><span class="badge acc">${esc(sname(x.subject_id))}</span><div style="font-weight:800;margin-top:6px">${esc(x.question)}</div></summary><div class="answer">${formatAnswer(x.answer, hl.length >= 3 ? hl : "")}</div></details>`).join("") : `<div class="empty"><div class="e">🔍</div><p>Aucun résultat pour « ${esc(raw.trim())} ».</p></div>`;
  }

  /* ----- Documents ----- */
  async function renderDocuments(exam) {
    app.innerHTML = hero(exam, "Documents", "Documents de référence du parcours " + exam.name + ".", "Documents") +
      (isAdmin() ? `<div class="card study upload-card"><h3>${icon("upload", 20)} Ajouter un document de référence (${esc(exam.name)})</h3><p class="small muted">PDF uniquement, 25 Mo maximum. Seuls les candidats actifs sur ce parcours pourront l'ouvrir.</p><input type="file" id="docFile" accept="application/pdf,.pdf"><input type="hidden" id="docExam" value="${esc(exam.code)}"><button class="btn btn-primary" data-act="ad-docup" style="margin-top:12px">Publier le document</button><div class="msg" id="docMsg"></div></div>` : "") +
      `<div id="docsOut" class="study"><div class="center-load"><div class="spinner"></div></div></div>`;
    const { data, error } = await sb.storage.from("lukos-docs").list(exam.code, { limit: 1000, sortBy: { column: "name", order: "asc" } });
    const out = document.getElementById("docsOut"); if (!out) return;
    if (error) { out.innerHTML = emptyBox("Impossible de charger les documents : " + storageErr(error)); return; }
    const files = (data || []).filter((f) => /\.pdf$/i.test(f.name));
    out.innerHTML = files.length ? `<div class="subject-list">${files.map((f) => `<div class="subject"><div class="num pdf">PDF</div><div class="info"><b>${esc(f.name.replace(/\.pdf$/i, "").replace(/[_-]+/g, " "))}</b><span>${f.metadata && f.metadata.size ? Math.round(f.metadata.size / 1024) + " Ko" : ""}</span></div><button class="btn btn-primary btn-sm" data-act="open-doc" data-path="${esc(exam.code + "/" + f.name)}">Ouvrir</button>${isAdmin() ? `<button class="btn btn-bad btn-sm" data-act="ad-docdel" data-path="${esc(exam.code + "/" + f.name)}" aria-label="Supprimer">✕</button>` : ""}</div>`).join("")}</div><p class="hint center">Les liens d'ouverture sont personnels et expirent après 2 minutes.</p>` : emptyBox(isAdmin() ? "Aucun document pour ce parcours : ajoute le premier ci-dessus." : "Aucun document publié pour ce parcours pour le moment.");
  }
  function storageErr(e) {
    const m = String((e && e.message) || e || "");
    if (/bucket not found/i.test(m)) return "l'espace de stockage « lukos-docs » n'existe pas. Exécute le script 04_documents.sql dans Supabase.";
    if (/row-level security|policy|unauthorized|not authorized|403/i.test(m)) return "droits de stockage manquants. Exécute le script 04_documents.sql dans Supabase.";
    if (/mime|type/i.test(m)) return "seuls les fichiers PDF sont acceptés.";
    if (/size|too large|payload/i.test(m)) return "fichier trop lourd (25 Mo maximum).";
    return errText(e);
  }
  async function openDoc(path) {
    let w = null;
    try { w = window.open("", "_blank"); if (w) w.document.write('<p style="font-family:Arial;padding:20px">Ouverture du document…</p>'); } catch (e) { w = null; }
    const { data, error } = await sb.storage.from("lukos-docs").createSignedUrl(path, 120);
    if (error || !data) { if (w) w.close(); return toast("Document indisponible : " + errText(error), "err"); }
    if (w) w.location.href = data.signedUrl; else location.href = data.signedUrl;
  }

  /* ----- Activation / paiement ----- */
  const PROOF_BUCKET = "lukos-preuves";
  const PAY = { img: null, blob: null };
  const digits = (s) => String(s || "").replace(/\D/g, "");
  const initials = (u) => ((u.first_name || "?")[0] + (u.last_name || "")[0] || "").toUpperCase();
  function copyText(v, el) {
    const done = () => {
      toast((el && el.dataset.l ? el.dataset.l : "Texte") + " copié : colle-le dans ton application de paiement.", "ok");
      if (el) { const t = el.innerHTML; el.classList.add("copied"); el.innerHTML = "✓ Copié"; setTimeout(() => { el.classList.remove("copied"); el.innerHTML = t; }, 1600); }
    };
    const fallback = () => {
      const ta = document.createElement("textarea"); ta.value = v; ta.setAttribute("readonly", ""); ta.style.position = "absolute"; ta.style.left = "-9999px";
      document.body.appendChild(ta); ta.select(); let ok = false; try { ok = document.execCommand("copy"); } catch (e) { ok = false; }
      ta.remove(); ok ? done() : toast("Copie impossible : note " + v + ".", "err");
    };
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(v).then(done).catch(fallback); else fallback();
  }
  // réduit la capture sur le téléphone (≈ 200 Ko) avant l'envoi
  function compressImage(file) {
    return new Promise((resolve, reject) => {
      if (!file || !/^image\//.test(file.type || "image/")) return reject(new Error("Choisis une image (capture d'écran)."));
      if (file.size > 15 * 1024 * 1024) return reject(new Error("Image trop lourde (15 Mo maximum)."));
      const fr = new FileReader();
      fr.onerror = () => reject(new Error("Lecture de l'image impossible."));
      fr.onload = () => {
        const im = new Image();
        im.onerror = () => reject(new Error("Format d'image non reconnu. Fais une capture d'écran et réessaie."));
        im.onload = () => {
          const max = 1400, k = Math.min(1, max / Math.max(im.width, im.height));
          const c = document.createElement("canvas"); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k);
          const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.drawImage(im, 0, 0, c.width, c.height);
          const url = c.toDataURL("image/jpeg", 0.78);
          c.toBlob((b) => (b ? resolve({ blob: b, url }) : reject(new Error("Compression impossible."))), "image/jpeg", 0.78);
        };
        im.src = fr.result;
      };
      fr.readAsDataURL(file);
    });
  }
  function proofZone(label) {
    return `<label class="proof-drop ${PAY.img ? "has" : ""}" id="proofDrop">
        <input type="file" id="proofFile" accept="image/*" hidden>
        ${PAY.img ? `<img src="${PAY.img}" alt="Aperçu de ta capture"><span class="proof-change">✓ Capture ajoutée · toucher pour changer</span>`
        : `<span class="proof-ico" aria-hidden="true">📸</span><b>${esc(label || "Appuie ici pour insérer la capture du paiement Wave")}</b><small>Choisis la capture d'écran dans ta galerie</small>`}
      </label>`;
  }
  function bindProofZone() {
    const f = document.getElementById("proofFile"); if (!f) return;
    f.addEventListener("change", async () => {
      const file = f.files && f.files[0]; if (!file) return;
      const drop = document.getElementById("proofDrop"); drop.classList.add("busy");
      try { const r = await compressImage(file); PAY.img = r.url; PAY.blob = r.blob; drop.outerHTML = proofZone(); bindProofZone(); }
      catch (e) { drop.classList.remove("busy"); toast(e.message, "err"); }
    });
  }
  /* ------------------------------------------------------------------ */
  /* Documents partagés par les candidats (bucket privé lukos-contrib)  */
  /* ------------------------------------------------------------------ */
  const CONTRIB_MAX = 10 * 1024 * 1024;
  const CONTRIB_TYPES = ["application/pdf", "image/jpeg", "image/png", "image/webp", "image/heic", "image/heif"];
  const CONTRIB_ST = { received: ["warn", "Reçu · en cours de relecture"], added: ["ok", "Ajouté au parcours ✓"], rejected: ["bad", "Non retenu"] };
  const fmtSize = (n) => (n >= 1048576 ? (n / 1048576).toFixed(1).replace(".", ",") + " Mo" : Math.max(1, Math.round(n / 1024)) + " Ko");
  async function renderContrib(pre) {
    homeBottomNav("home");
    if (S.offline) { app.innerHTML = `<h1>Partager un document</h1><div class="card center"><h2>Hors connexion</h2><p>Connecte-toi à Internet pour envoyer un document.</p></div>`; return; }
    const mine = await sb.from("lk_contributions").select("id,exam_code,description,file_name,status,admin_note,created_at").order("created_at", { ascending: false }).limit(50);
    const rows = mine.error ? [] : mine.data || [];
    app.innerHTML = `<h1>📤 Partager un document</h1>
      <div class="card" style="margin-bottom:14px">
        <h3 style="margin-top:0">🎯 Pourquoi partager tes documents ?</h3>
        <p>L'objectif est d'<b>enrichir les parcours LUKOS-REVISION</b> avec des documents utiles à tous les candidats de ton corps : <b>cours, sujets et annales d'examens, corrigés, fiches de révision, textes officiels</b>. Plus il y a de bons documents, mieux tout le monde se prépare.</p>
        <h3>Comment ça marche</h3>
        <ol style="margin:0 0 10px;padding-left:20px">
          <li>Tu choisis le parcours concerné et tu envoies ton document (PDF ou photo, ${fmtSize(CONTRIB_MAX)} au maximum).</li>
          <li>L'administrateur le relit. S'il est utile et fiable, il l'ajoute au parcours : questions, annales ou document PDF.</li>
          <li>Tu suis l'état de ton envoi en bas de cette page : <b>Reçu</b>, <b>Ajouté</b> ou <b>Non retenu</b>.</li>
        </ol>
        <div class="feedback bad" style="margin:0"><b>⚠️ À ne pas envoyer :</b> documents classés ou confidentiels, documents contenant des informations personnelles (noms, matricules, notes ou adresses de collègues), copies de livres payants.</div>
        <p class="small muted" style="margin:10px 0 0">🔒 Ton document n'est pas publié tel quel : seul l'administrateur le voit. Il n'est jamais montré aux autres candidats avec ton nom.</p>
      </div>
      <form id="contribForm" class="card" novalidate>
        <label for="ctExam">Parcours concerné</label>
        <select id="ctExam" required><option value="">Choisis le parcours…</option>${S.exams.map((e) => `<option value="${esc(e.code)}" ${e.code === pre ? "selected" : ""}>${esc(e.name)}${e.full_name ? " — " + esc(e.full_name) : ""}</option>`).join("")}</select>
        <label for="ctDesc">Description du document</label>
        <textarea id="ctDesc" rows="3" maxlength="500" placeholder="Ex. : Sujet de l'examen CAT-2 2025 avec corrigé" required></textarea>
        <label for="ctFile">Fichier (PDF ou photo, ${fmtSize(CONTRIB_MAX)} max)</label>
        <input id="ctFile" type="file" accept="application/pdf,image/*" required>
        <p class="hint">Plusieurs pages en photo ? Envoie-les une par une avec la même description, ou rassemble-les d'abord en un seul PDF.</p>
        <label class="check" style="margin-top:10px"><input type="checkbox" id="ctOk"> Je confirme que ce document ne contient ni information confidentielle ni donnée personnelle de collègues, et que je peux le partager.</label>
        <button class="btn btn-primary btn-block" style="margin-top:14px">📤 Envoyer le document</button><div class="msg" id="ctMsg"></div>
      </form>
      <div class="card" style="margin-top:14px"><h3 style="margin-top:0">Mes envois</h3>
        ${rows.length ? rows.map((x) => { const st = CONTRIB_ST[x.status] || ["", x.status];
          return `<div style="padding:10px 0;border-bottom:1px solid var(--line)"><div class="row between"><b>${esc(examName(x.exam_code))}</b><span class="badge ${st[0]}">${esc(st[1])}</span></div>
            <div class="small">${esc(x.description)}</div><div class="small muted">${esc(x.file_name || "")} · envoyé le ${esc(fmtDate(x.created_at))}</div>
            ${x.admin_note ? `<div class="small" style="margin-top:4px">💬 <b>Réponse de l'administrateur :</b> ${esc(x.admin_note)}</div>` : ""}</div>`; }).join("")
          : `<p class="muted" style="margin:0">Tu n'as encore envoyé aucun document.</p>`}
      </div>`;
  }
  async function submitContrib(ev) {
    ev.preventDefault(); if (busy) return;
    const msg = document.getElementById("ctMsg"); msg.className = "msg err";
    const exam = document.getElementById("ctExam").value, desc = document.getElementById("ctDesc").value.trim();
    const f = (document.getElementById("ctFile").files || [])[0];
    if (!exam) return (msg.textContent = "Choisis le parcours concerné.");
    if (desc.length < 5) return (msg.textContent = "Décris le document en quelques mots (ex. : sujet, année, matière).");
    if (!f) return (msg.textContent = "Choisis le fichier à envoyer.");
    const type = f.type || (/\.pdf$/i.test(f.name) ? "application/pdf" : "");
    if (!CONTRIB_TYPES.includes(type)) return (msg.textContent = "Format non accepté : envoie un PDF ou une photo (JPG, PNG).");
    if (f.size > CONTRIB_MAX) return (msg.textContent = `Fichier trop lourd (${fmtSize(f.size)}). Maximum : ${fmtSize(CONTRIB_MAX)}.`);
    if (!document.getElementById("ctOk").checked) return (msg.textContent = "Coche la case de confirmation pour envoyer.");
    busy = true; msg.className = "msg"; msg.textContent = "Envoi en cours… garde l'application ouverte.";
    const btn = ev.target.querySelector("button"); if (btn) btn.disabled = true;
    try {
      const ext = (f.name.match(/\.([A-Za-z0-9]{2,5})$/) || [, type === "application/pdf" ? "pdf" : "jpg"])[1].toLowerCase();
      const path = S.session.user.id + "/" + exam + "-" + Date.now() + "." + ext;
      const up = await sb.storage.from("lukos-contrib").upload(path, f, { contentType: type, upsert: false });
      if (up.error) throw new Error(/size|large|payload/i.test(up.error.message || "") ? "Fichier trop lourd." : /mime|type/i.test(up.error.message || "") ? "Format non accepté : envoie un PDF ou une photo." : up.error.message);
      const { error } = await sb.rpc("lk_submit_contribution", { p_exam: exam, p_desc: desc, p_path: path, p_name: f.name, p_mime: type, p_size: f.size });
      if (error) throw error;
      toast("Merci ! Ton document est bien envoyé à l'administrateur ✓", "ok");
      await renderContrib(exam); window.scrollTo(0, 0);
    } catch (e) { msg.className = "msg err"; msg.textContent = errText(e); }
    finally { busy = false; if (btn) btn.disabled = false; }
  }
  /* Admin : documents reçus */
  async function adContrib(body) {
    refreshBadges(true);
    const f = AD.ctF || "received";
    const { data, error } = await sb.rpc("lk_admin_contributions", { p_status: f === "tous" ? null : f });
    if (error) { body.innerHTML = `<div class="card"><p class="msg err">${esc(errText(error))}</p></div>`; return; }
    const rows = data || [];
    const fb = (k, l) => `<button class="btn btn-sm ${f === k ? "btn-primary" : "btn-ghost"}" data-act="ct-f" data-f="${k}">${l}</button>`;
    const wa = (x) => x.phone ? "https://wa.me/" + digits(x.phone) + "?text=" + encodeURIComponent(`Bonjour ${x.first_name || ""}, ici LUKOS-REVISION. Merci pour le document envoyé le ${new Date(x.created_at).toLocaleDateString("fr-FR")} pour le parcours ${examName(x.exam_code)} (« ${trunc(String(x.description || ""), 200)} »).\n`) : "";
    body.innerHTML = `<div class="card" style="margin-bottom:12px"><div class="row between"><p style="margin:0"><b>${rows.length}</b> document(s)</p>
        <div class="row">${fb("received", "À relire")}${fb("added", "Ajoutés")}${fb("rejected", "Non retenus")}${fb("tous", "Tous")}</div></div></div>
      ${rows.length ? rows.map((x) => { const st = CONTRIB_ST[x.status] || ["", x.status];
        return `<div class="card sug-adm ${x.status === "received" ? "unread" : ""}">
        <div class="row between"><div><b>${esc(((x.first_name || "") + " " + (x.last_name || "")).trim() || "Compte supprimé")}</b> <span class="badge ${st[0]}">${esc(st[1])}</span>
          <div class="small muted">📞 ${esc(phonePretty(x.phone))} · ${esc(examName(x.exam_code))} · envoyé le ${esc(fmtDate(x.created_at))}</div></div></div>
        <p class="sug-msg">${esc(x.description)}</p>
        <p class="small muted" style="margin:0 0 8px">📎 ${esc(x.file_name || "fichier")} · ${x.size_bytes ? esc(fmtSize(x.size_bytes)) : ""}${x.admin_note ? ` · 💬 ${esc(x.admin_note)}` : ""}</p>
        <div class="row" style="flex-wrap:wrap;gap:6px"><button class="btn btn-sm btn-primary" data-act="ct-open" data-path="${esc(x.file_path)}">📂 Ouvrir le document</button>
          ${x.phone ? `<a class="btn btn-sm btn-ghost" href="${esc(wa(x))}" target="_blank" rel="noopener">💬 WhatsApp</a>` : ""}
          ${x.status !== "added" ? `<button class="btn btn-sm btn-ok" data-act="ct-set" data-id="${x.id}" data-s="added">✓ Ajouté au parcours</button>` : ""}
          ${x.status !== "rejected" ? `<button class="btn btn-sm btn-bad" data-act="ct-set" data-id="${x.id}" data-s="rejected">✕ Non retenu</button>` : ""}
          ${x.status !== "received" ? `<button class="btn btn-sm btn-ghost" data-act="ct-set" data-id="${x.id}" data-s="received">↺ Remettre à relire</button>` : ""}</div></div>`; }).join("")
        : `<div class="card center"><p class="muted" style="margin:0">${f === "received" ? "Aucun document à relire." : "Aucun document dans cette liste."}</p></div>`}`;
  }
  async function contribAdmin(act, el) {
    if (act === "ct-f") { AD.ctF = el.dataset.f; const b = document.getElementById("adminBody"); if (b) await adContrib(b); return; }
    if (act === "ct-open") {
      const w = window.open("", "_blank");
      const { data, error } = await sb.storage.from("lukos-contrib").createSignedUrl(el.dataset.path, 300);
      if (error || !data) { if (w) w.close(); throw error || new Error("Document introuvable"); }
      if (w) w.location = data.signedUrl; else location.href = data.signedUrl;
      return;
    }
    if (act === "ct-set") {
      const s = el.dataset.s;
      let note = null;
      if (s !== "received") { note = prompt(s === "added" ? "Message pour le candidat (facultatif) :" : "Pourquoi n'est-il pas retenu ? (visible par le candidat, facultatif)", s === "added" ? "Merci, ton document a été ajouté au parcours !" : ""); if (note === null) return; }
      const { error } = await sb.rpc("lk_admin_set_contribution", { p_id: Number(el.dataset.id), p_status: s, p_note: note });
      if (error) throw error;
      toast("Envoi mis à jour.", "ok");
      const b = document.getElementById("adminBody"); if (b) await adContrib(b);
    }
  }
  async function uploadProof(payId) {
    const uid = S.session.user.id, path = uid + "/" + String(payId).replace(/[^\w-]/g, "") + "-" + Date.now() + ".jpg";
    const up = await sb.storage.from(PROOF_BUCKET).upload(path, PAY.blob, { contentType: "image/jpeg", upsert: false, cacheControl: "3600" });
    if (up.error) throw up.error;
    const { error } = await sb.rpc("attach_payment_proof", { p_payment: String(payId), p_path: path });
    if (error) throw error;
    PAY.img = null; PAY.blob = null;
  }
  function payMethods(exam) {
    return `<div class="wave-only">
        <p class="wave-msg"><b>① Envoie ${esc(fmtXof(exam.price_xof))} uniquement par Wave</b> au numéro ci-dessous.</p>
        <p class="pay-once">✅ <b>Paiement unique, une seule fois.</b> Ce n'est pas un abonnement mensuel : une fois activé, le parcours reste accessible <b>sans limite de durée</b>.</p>
        <div class="wave-box">
          <span class="wave-label"><span class="pm-logo">W</span> Numéro Wave</span>
          <div class="wave-num">${esc(C.WAVE_NUMBER)}</div>
          <button type="button" class="wave-copy" data-act="copy-txt" data-v="${esc(digits(C.WAVE_NUMBER))}" data-l="Numéro Wave">📋 Copier le numéro</button>
        </div>
      </div>`;
  }
  function renderActivation(exam) {
    homeBottomNav("home");
    if (PAY.code !== exam.code) { PAY.img = null; PAY.blob = null; PAY.code = exam.code; }
    const e = S.enr[exam.code];
    const pend = S.payments.find((p) => p.exam_code === exam.code && p.status === "pending");
    const lastRej = S.payments.find((p) => p.exam_code === exam.code && p.status === "rejected");
    const meta = EXAM_META[exam.code] || {};
    const top = `<section class="pay-hero exam-${esc(exam.code)}">
        <a class="pay-back" href="#/">${icon("back", 18)} Parcours</a>
        <div class="pay-hero-ic">${icon(meta.icon || "book", 30)}</div>
        <div class="pay-hero-t"><small>Accès complet</small><h1>${esc(exam.name)}</h1><p>${esc(exam.full_name || "")}</p></div>
        <div class="pay-price">${esc(fmtXof(exam.price_xof))}<small>paiement unique · accès illimité</small></div>
        <ul class="pay-perks"><li>📖 Fiches corrigées</li><li>🎯 Quiz illimités</li><li>🎓 Simulateur d'examen</li><li>🤖 Julien – IA</li><li>📴 Hors connexion</li></ul>
      </section>`;
    let body = "";
    if (e && e.status === "suspended") body = `<div class="feedback bad">Ton accès à ce parcours est suspendu. Contacte l'assistance au ${esc(C.CONTACT_DISPLAY)}.</div>`;
    else if (!exam.is_open) body = `<p class="feedback bad">Ce parcours n'est pas encore ouvert aux inscriptions.</p>`;
    else if (pend) body = `<div class="card pay-status">
        <h3>Paiement en cours de vérification</h3>
        <ol class="pay-track"><li class="done"><span>✓</span>Paiement déclaré<small>${esc(fmtDate(pend.created_at))} · ${pend.method === "wave" ? "Wave" : "Orange Money"}</small></li>
          <li class="${pend.proof_path ? "done" : "todo"}"><span>${pend.proof_path ? "✓" : "2"}</span>Capture du paiement<small>${pend.proof_path ? "Reçue" : "À envoyer ci-dessous"}</small></li>
          <li class="wait"><span>⏳</span>Validation par l'administrateur<small>Généralement dans la journée</small></li></ol>
        ${pend.proof_path ? "" : `<div class="pay-step-in">${proofZone("Ajouter ma capture")}<button class="btn btn-primary btn-block" data-act="pay-proof" data-id="${esc(pend.id)}">Envoyer ma capture</button></div>`}
        <div class="row" style="margin-top:12px;justify-content:center"><button class="btn btn-ghost btn-sm" data-act="refresh-account">↻ Vérifier l'activation</button><a class="btn btn-ghost btn-sm" target="_blank" rel="noopener noreferrer" href="${esc(waLink(exam, pend.id))}">💬 Une question ? WhatsApp</a></div>
      </div>`;
    else body = `${lastRej ? `<div class="feedback bad" style="margin-bottom:12px">Ton dernier paiement a été refusé${lastRej.admin_note ? " : " + esc(lastRej.admin_note) : ""}. Tu peux en déclarer un nouveau.</div>` : ""}
      <form id="payForm" class="card pay-form" novalidate>
        ${payMethods(exam)}
        <p class="wave-step"><b>② Indique ton paiement</b></p>
        <label for="payPhone">Numéro Wave qui a payé</label><input id="payPhone" inputmode="tel" autocomplete="tel" placeholder="77 000 00 00" value="${esc(phonePretty(S.profile.phone) === "—" ? "" : phonePretty(S.profile.phone))}" required>
        <label for="payRef">ID de la transaction Wave</label><input id="payRef" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="80" placeholder="Copie-le depuis le reçu Wave" required>
        <p class="hint">Dans Wave, touche le paiement que tu viens de faire : l'ID de la transaction est affiché sur le reçu.</p>
        <p class="wave-step"><b>③ Ajoute la capture du reçu</b> 👇</p>
        ${proofZone("Appuie ici pour insérer la capture du paiement Wave")}
        <button class="btn btn-block pay-submit">✅ Envoyer ma preuve de paiement</button><div class="msg" id="payMsg"></div>
        <p class="pay-help">L'administrateur valide ton accès, généralement dans la journée.<br>Un souci ? <a target="_blank" rel="noopener noreferrer" href="${esc(waLinkHelp(exam))}">Écris-nous sur WhatsApp</a></p>
      </form>`;
    const trial = trialOk(exam) ? `<a class="trial-card" href="#/p/${esc(exam.code)}"><span class="tc-ico" aria-hidden="true">🎁</span><span><b>${pend ? "Continuer l'essai gratuit" : "Essaie gratuitement avant de payer"}</b><small>Découvre le parcours ${esc(exam.name)} tel qu'il s'affichera après activation : fiches, quiz, examen blanc et Julien – IA.</small></span><span class="tc-go" aria-hidden="true">›</span></a>` : "";
    const used = !hasAccess(exam.code) && !pend && (trialUsed(exam.code) || trialExpired()) ? `<div class="offnote">🎁 ${trialUsed(exam.code) ? `Tu as déjà utilisé ton essai gratuit du parcours ${esc(exam.name)}.` : `L'essai gratuit est ouvert pendant ${TRIAL_DAYS} jours après l'inscription : il est terminé pour ton compte.`} Active le parcours pour accéder à toutes les questions, aux quiz illimités et au simulateur d'examen.</div>` : "";
    app.innerHTML = `<div class="pay-wrap">${top}${actBanner(false)}${trial}${used}${body}</div>`;
    bindProofZone();
  }
  function waLink(exam, payId) {
    const t = `Bonjour LUKOS, j'ai payé ${fmtXof(exam.price_xof)} pour le parcours ${exam.name}.\nNom : ${S.profile.first_name} ${S.profile.last_name}\nTéléphone : ${S.profile.phone}\nRéférence LUKOS : ${payId}`;
    return "https://wa.me/" + encodeURIComponent(C.WHATSAPP_NUMBER || "") + "?text=" + encodeURIComponent(t);
  }
  function waLinkHelp(exam) {
    const t = `Bonjour LUKOS, je veux activer le parcours ${exam.name} (${fmtXof(exam.price_xof)}).\nNom : ${S.profile.first_name} ${S.profile.last_name}\nTéléphone : ${S.profile.phone}`;
    return "https://wa.me/" + encodeURIComponent(C.WHATSAPP_NUMBER || "") + "?text=" + encodeURIComponent(t);
  }
  async function submitPayment(ev) {
    ev.preventDefault(); if (busy) return;
    const code = parts()[1], exam = examByCode(code), msg = document.getElementById("payMsg");
    const method = "wave";
    if (!PAY.blob) { msg.className = "msg err"; msg.textContent = "Insère d'abord la capture de ton paiement Wave."; document.getElementById("proofDrop").scrollIntoView({ behavior: "smooth", block: "center" }); return; }
    const rawPhone = (document.getElementById("payPhone") || {}).value || "";
    const payer = phoneNormalize(rawPhone);
    if (!payer) { msg.className = "msg err"; msg.textContent = "Indique le numéro Wave qui a payé (9 chiffres, ex. 77 000 00 00)."; document.getElementById("payPhone").focus(); return; }
    const ref = ((document.getElementById("payRef") || {}).value || "").trim();
    if (ref.length < 6) { msg.className = "msg err"; msg.textContent = "Indique l'ID de la transaction Wave (il est affiché sur le reçu Wave)."; document.getElementById("payRef").focus(); return; }
    busy = true; msg.className = "msg"; msg.textContent = "Envoi de ta preuve…";
    const btn = document.querySelector(".pay-submit"); if (btn) btn.disabled = true;
    try {
      const { data, error } = await sb.rpc("submit_payment", { p_exam: code, p_method: method, p_sender_phone: payer, p_reference: ref });
      if (error) throw error;
      try { await uploadProof(data); toast("Preuve envoyée ✓ Ton paiement est en cours de vérification.", "ok"); }
      catch (e2) { toast("Paiement déclaré, mais la capture n'a pas pu être envoyée (" + storageErrProof(e2) + "). Réessaie depuis cette page ou envoie-la sur WhatsApp au " + (C.WHATSAPP_DISPLAY || "") + ".", "err"); }
      await loadAccount(); route(); window.scrollTo(0, 0);
    } catch (e) { msg.className = "msg err"; msg.textContent = errText(e); }
    finally { busy = false; if (btn) btn.disabled = false; }
  }
  async function sendPendingProof(id) {
    if (busy) return;
    if (!PAY.blob) return toast("Ajoute d'abord la capture de ton paiement.", "err");
    busy = true;
    try { await uploadProof(id); toast("Capture envoyée ✓", "ok"); await loadAccount(); route(); }
    catch (e) { toast("Envoi impossible : " + storageErrProof(e), "err"); }
    finally { busy = false; }
  }
  function storageErrProof(e) {
    const m = String((e && e.message) || e || "");
    if (/bucket not found|attach_payment_proof|function .* does not exist|schema cache/i.test(m)) return "le script 06_preuves_paiement.sql n'est pas encore installé";
    if (/size|too large|payload/i.test(m)) return "image trop lourde";
    return isNetErr(e) ? "pas de connexion Internet" : errText(e);
  }

  /* ------------------------------------------------------------------ */
  /* Mon compte                                                         */
  /* ------------------------------------------------------------------ */
  function renderProfile() {
    homeBottomNav("profil");
    const p = S.profile;
    const stLabel = { pending: ["warn", "EN ATTENTE"], successful: ["ok", "VALIDÉ"], offered: ["ok", "OFFERT"], rejected: ["bad", "REFUSÉ"] };
    app.innerHTML = `<h1>Mon compte</h1><div class="grid-2">
      <div class="card"><h3>Mes informations</h3>
        <label>Prénom</label><input value="${esc(p.first_name)}" disabled>
        <label>Nom</label><input value="${esc(p.last_name)}" disabled>
        ${p.service !== undefined ? `<label>Service / Corps</label><input value="${esc(p.service || "—")}" disabled>` : ""}
        <label>Téléphone (identifiant)</label><input value="${esc(phonePretty(p.phone))}" disabled>
        <p class="muted" style="margin-top:10px;font-size:.88rem">Une erreur dans tes informations ? Contacte l'assistance sur WhatsApp au ${esc(C.WHATSAPP_DISPLAY || "")}.</p>
        ${isAdmin() ? "" : `<div class="sep"></div><h3>🔑 Code de secours</h3><div id="recCard"><p class="small muted">${S.offline ? "Connecte-toi à Internet pour afficher ton code." : "Chargement…"}</p></div>`}
        <div class="sep"></div><h3>Changer de mot de passe</h3><form id="passForm"><label for="np1">Nouveau mot de passe</label><input id="np1" type="password" autocomplete="new-password" minlength="6"><label for="np2">Confirmer</label><input id="np2" type="password" autocomplete="new-password" minlength="6"><button class="btn btn-ghost" style="margin-top:14px">Modifier le mot de passe</button><div class="msg" id="passMsg"></div></form></div>
      <div class="stack"><div class="card"><h3>Mes parcours</h3>${S.exams.map((e) => `<div class="row between" style="padding:8px 0;border-bottom:1px solid var(--line)"><b>${esc(e.name)}</b>${statusBadge(e.code)}</div>`).join("")}<p class="small muted" style="margin:10px 0 0">Chaque parcours s'active par un <b>paiement unique</b> : pas d'abonnement mensuel, l'accès reste illimité dans le temps.</p></div>
        <div class="card"><h3>Mes paiements</h3>${S.payments.length ? `<div class="table-wrap"><table class="t"><tr><th>Date</th><th>Parcours</th><th>Montant</th><th>État</th></tr>${S.payments.map((x) => `<tr><td>${esc(fmtDate(x.created_at))}</td><td>${esc((examByCode(x.exam_code) || {}).name || x.exam_code)}</td><td>${esc(fmtXof(x.amount_xof))}</td><td><span class="badge ${stLabel[x.status][0]}">${stLabel[x.status][1]}</span></td></tr>`).join("")}</table></div>` : `<p class="muted">Aucun paiement.</p>`}</div>
        <button class="btn btn-bad btn-block" data-act="logout">Se déconnecter</button></div></div>`;
    if (!isAdmin() && !S.offline) recLoad().then((r) => {
      const box = document.getElementById("recCard"); if (!box) return;
      box.innerHTML = r ? `<p class="small muted">Si tu oublies ton mot de passe, ce code te permet d'en choisir un nouveau toi-même (écran de connexion › « Mot de passe oublié ? »).</p>
        <div class="wave-box" style="margin-bottom:8px"><div class="wave-num" style="letter-spacing:.12em">${esc(recFmt(r.code))}</div></div>
        ${recButtons(r.code)}`
        : `<p class="small muted">Code indisponible pour le moment. Réessaie plus tard.</p>`;
    });
  }
  /* ------------------------------------------------------------------ */
  /* Suggestions des membres                                            */
  /* ------------------------------------------------------------------ */
  const SUG_MAX = 1000;
  async function renderSuggestions() {
    homeBottomNav("suggestions");
    if (S.offline) { app.innerHTML = `<h1>Suggestions</h1><div class="card center"><h2>Hors connexion</h2><p>Connecte-toi à Internet pour envoyer une suggestion.</p></div>`; return; }
    app.innerHTML = `<h1>Suggestions</h1>
      <div class="card sug-card"><h3>${icon("idea", 22)} Ton avis compte</h3>
        <p class="muted">Une idée pour améliorer LUKOS-REVISION ? Une erreur dans une question, un nouveau parcours que tu souhaites ? Écris-la ici : elle est envoyée directement à l'administrateur.</p>
        <form id="sugForm"><label for="sugTxt">Ta suggestion</label>
          <textarea id="sugTxt" rows="6" maxlength="${SUG_MAX}" placeholder="Écris ta suggestion ici…" required></textarea>
          <div class="row between small muted" style="margin-top:4px"><span>Ton prénom, ton nom et ton numéro sont joints automatiquement.</span><span id="sugCount">0 / ${SUG_MAX}</span></div>
          <button class="btn btn-primary btn-block" type="submit" style="margin-top:12px">Envoyer ma suggestion</button>
          <div class="msg" id="sugMsg"></div></form></div>
      <div class="card"><h3>Mes suggestions envoyées</h3><div id="sugList"><div class="center-load"><div class="spinner"></div></div></div></div>`;
    const t = document.getElementById("sugTxt"), cnt = document.getElementById("sugCount");
    t.addEventListener("input", () => (cnt.textContent = t.value.length + " / " + SUG_MAX));
    document.getElementById("sugForm").addEventListener("submit", sendSuggestion);
    await sugMine();
  }
  async function sugMine() {
    const box = document.getElementById("sugList"); if (!box) return;
    const { data, error } = await sb.from("suggestions").select("id,message,created_at,is_read").eq("user_id", S.session.user.id).order("created_at", { ascending: false }).limit(30);
    if (error) { box.innerHTML = `<p class="muted small">${/suggestions/i.test(error.message || "") ? "Les suggestions ne sont pas encore activées sur le serveur." : esc(errText(error))}</p>`; return; }
    box.innerHTML = (data || []).length ? data.map((x) => `<div class="sug-item"><div class="row between small muted"><span>${esc(fmtDate(x.created_at))}</span>${x.is_read ? `<span class="badge ok">✓ LUE</span>` : `<span class="badge warn">ENVOYÉE</span>`}</div><p>${esc(x.message)}</p></div>`).join("")
      : `<p class="muted small" style="margin:0">Tu n'as encore envoyé aucune suggestion.</p>`;
  }
  async function sendSuggestion(ev) {
    ev.preventDefault();
    const t = document.getElementById("sugTxt"), msg = document.getElementById("sugMsg"), btn = ev.target.querySelector("button[type=submit]");
    const txt = t.value.trim();
    if (txt.length < 5) { msg.className = "msg err"; msg.textContent = "Écris au moins quelques mots."; return; }
    btn.disabled = true;
    try {
      const { error } = await sb.from("suggestions").insert({ message: txt });
      if (error) throw error;
      t.value = ""; document.getElementById("sugCount").textContent = "0 / " + SUG_MAX;
      msg.className = "msg ok"; msg.textContent = "Merci ! Ta suggestion a bien été envoyée.";
      toast("Suggestion envoyée. Merci !", "ok");
      await sugMine();
    } catch (e) {
      const m = String((e && e.message) || "");
      msg.className = "msg err";
      msg.textContent = /limite|limit/i.test(m) ? "Tu as atteint la limite de 5 suggestions par jour. Réessaie demain." : /suggestions/i.test(m) ? "Les suggestions ne sont pas encore activées sur le serveur." : "Envoi impossible : " + errText(e);
    } finally { btn.disabled = false; }
  }

  async function saveProfile(ev) {
    ev.preventDefault();
    const msg = document.getElementById("profMsg");
    const f = document.getElementById("pFirst").value.trim(), l = document.getElementById("pLast").value.trim();
    if (f.length < 2 || l.length < 2) { msg.className = "msg err"; msg.textContent = "Prénom et nom obligatoires."; return; }
    const { error } = await sb.rpc("update_my_profile", { p_first_name: f, p_last_name: l });
    if (error) { msg.className = "msg err"; msg.textContent = errText(error); return; }
    const sv = document.getElementById("pService");
    if (sv && sv.value && sv.value !== S.profile.service) {
      const r = await sb.rpc("set_my_service", { p_service: sv.value });
      if (r.error) { msg.className = "msg err"; msg.textContent = errText(r.error); return; }
    }
    await loadAccount(); msg.className = "msg ok"; msg.textContent = "Informations enregistrées.";
  }
  async function changePass(ev) {
    ev.preventDefault();
    const msg = document.getElementById("passMsg");
    const a = document.getElementById("np1").value, b = document.getElementById("np2").value;
    if (a.length < 6) { msg.className = "msg err"; msg.textContent = "6 caractères minimum."; return; }
    if (a !== b) { msg.className = "msg err"; msg.textContent = "Les mots de passe ne correspondent pas."; return; }
    const { error } = await sb.auth.updateUser({ password: a });
    if (error) { msg.className = "msg err"; msg.textContent = errText(error); return; }
    msg.className = "msg ok"; msg.textContent = "Mot de passe modifié."; ev.target.reset();
  }

  /* ------------------------------------------------------------------ */
  /* Administration                                                     */
  /* ------------------------------------------------------------------ */
  const AD = { payFilter: "pending", people: null, peopleQ: "", peopleFilter: "actifs", contentExam: "DAP", contentQ: "", importRows: null, exp: null, expFilter: "tous", expDate: "" };
  /* L'Admin est rangée en 5 espaces ; chaque onglet garde son adresse #/admin/<onglet>. */
  const ADMIN_SPACES = [
    { k: "accueil", label: "Tableau de bord", ic: "home", tabs: [["tableau", "Tableau de bord", null, "home"], ["direct", "Rapport du jour (direct)", null, "clock"], ["sauvegarde", "Sauvegarde Excel", null, "upload"]] },
    { k: "traiter", label: "À traiter", ic: "bell", tabs: [["paiements", "Paiements", "payments", "cash"], ["assistance", "Assistance", "support", "key"], ["signalements", "Signalements", "reports", "flag"], ["suggestions", "Suggestions", "suggestions", "idea"], ["documents-recus", "Documents reçus", "contrib", "upload"], ["expires", "Comptes expirés", "expired", "clock"]] },
    { k: "membres", label: "Membres", ic: "users", tabs: [["candidats", "Candidats"]] },
    { k: "stats", label: "Statistiques", ic: "chart", tabs: [["statistiques", "Statistiques d'usage"]] },
    { k: "contenu", label: "Contenu", ic: "book", tabs: [["contenu", "Questions"], ["documents", "Documents"], ["parcours", "Parcours & prix"], ["annonces", "Annonces"]] },
    { k: "journal", label: "Journal", ic: "list", tabs: [["journal", "Journal des actions"]] }
  ];
  const BADGE_KEYS = ["payments", "support", "reports", "suggestions", "expired", "contrib"];
  const badgeTotal = () => BADGE_KEYS.reduce((a, k) => a + Number((AD.badges || {})[k] || 0), 0);
  function badgeVal(key) { return key === "traiter" ? badgeTotal() : Number((AD.badges || {})[key] || 0); }
  function paintBadges() {
    if (!AD.badges) return;
    document.querySelectorAll("[data-badge]").forEach((el) => { const n = badgeVal(el.dataset.badge); el.textContent = n > 99 ? "99+" : String(n); el.classList.toggle("zero", !n); });
    const tot = badgeTotal();
    const bn = bottomnav && bottomnav.querySelector(".bn-admin");
    if (bn) { let b = bn.querySelector(".nb"); if (!b) { b = document.createElement("span"); b.className = "nb"; bn.appendChild(b); } b.textContent = tot > 99 ? "99+" : String(tot); b.hidden = !tot; }
    document.title = (tot ? "(" + tot + ") " : "") + "LUKOS-REVISION";
  }
  let badgeAt = 0, badgeTimer = null;
  async function refreshBadges(force) {
    if (!isAdmin()) return;
    if (!force && Date.now() - badgeAt < 20000) return paintBadges();
    badgeAt = Date.now();
    try { const { data, error } = await sb.rpc("lk_admin_badges"); if (!error && data) AD.badges = data; } catch (e) { /* hors connexion */ }
    paintBadges();
    if (!badgeTimer) badgeTimer = setInterval(() => { if (isAdmin() && document.visibilityState === "visible") refreshBadges(true); }, 60000);
  }
  async function renderAdmin(tab) {
    homeBottomNav("admin");
    clearInterval(AD.liveT);
    const space = ADMIN_SPACES.find((sp) => sp.tabs.some((t) => t[0] === tab)) || ADMIN_SPACES[0];
    if (!space.tabs.some((t) => t[0] === tab)) tab = space.tabs[0][0];
    const pill = (n, key) => `<span class="adbadge zero" data-badge="${key}">${n}</span>`;
    app.innerHTML = `<div class="adm">
      <nav class="adm-spaces" aria-label="Espaces d'administration">${ADMIN_SPACES.map((sp) => `<a href="#/admin/${sp.tabs[0][0]}" class="adm-space ${sp === space ? "on" : ""}">${icon(sp.ic, 20)}<span>${sp.label}</span>${sp.k === "traiter" ? pill(0, "traiter") : ""}</a>`).join("")}</nav>
      ${space.tabs.length > 1 ? `<nav class="adm-sub" aria-label="${esc(space.label)}">${space.tabs.map(([k, l, key, ic]) => `<a href="#/admin/${k}" class="${tab === k ? "on" : ""}">${ic ? icon(ic, 17) : ""}<span>${l}</span>${key ? pill(0, key) : ""}</a>`).join("")}</nav>` : ""}
      <div id="adminBody"><div class="center-load"><div class="spinner"></div></div></div></div>`;
    paintBadges(); refreshBadges(true);
    const body = document.getElementById("adminBody");
    const fn = { sauvegarde: adBackup, direct: adToday, statistiques: adStats, tableau: adDash, paiements: adPayments, candidats: adPeople, expires: adExpired, contenu: adContent, documents: adDocs, parcours: adExams, suggestions: adSuggestions, "documents-recus": adContrib, signalements: adReports, assistance: adSupport, journal: adLog, annonces: adAnnonces }[tab] || adDash;
    await fn(body);
  }
  const examName = (c) => (examByCode(c) || {}).name || c;

  /* Tableau de bord (design 04/12/2026) : « à traiter » compact, 4 chiffres clés, graphique 7/14/30/90 j,
     entonnoir inscription → paiement, chiffre d'affaires par parcours, détails repliés */
  async function adDash(body) {
    const monthStart = new Date(); monthStart.setDate(1); monthStart.setHours(0, 0, 0, 0);
    const [{ data, error }, pays, signM, tr] = await Promise.all([
      sb.rpc("admin_dashboard"),
      fetchAll(() => sb.from("payments").select("user_id,exam_code,amount_xof,created_at,reviewed_at").eq("status", "successful").order("id")).then((r) => r.data, () => null),
      sb.from("profiles").select("id", { count: "exact", head: true }).eq("role", "candidate").gte("created_at", monthStart.toISOString()).then((r) => (r.error ? null : r.count), () => null),
      sb.rpc("lk_admin_trial_stats").then((r) => (r.error ? null : r.data), () => null)
    ]);
    if (error) throw error;
    const nf = (n) => Number(n || 0).toLocaleString("fr-FR");
    const P = (pays || []).map((x) => ({ u: x.user_id, e: x.exam_code, v: Number(x.amount_xof || 0), t: new Date(x.reviewed_at || x.created_at) }));
    const dayKey = (d) => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
    const byDay = new Map(); P.forEach((x) => { const k = dayKey(x.t); byDay.set(k, (byDay.get(k) || 0) + x.v); });
    const sumSince = (days) => { const t0 = Date.now() - days * 864e5; return P.filter((x) => x.t.getTime() >= t0).reduce((a, x) => a + x.v, 0); };
    const prevMonth = new Date(monthStart); prevMonth.setMonth(prevMonth.getMonth() - 1);
    const revPrev = P.filter((x) => x.t >= prevMonth && x.t < monthStart).reduce((a, x) => a + x.v, 0);
    const payers = new Set(P.map((x) => x.u)).size, cand = Number(data.candidates || 0);
    const activeUsers = Number(data.active_count || 0), offered = Number(data.offered_count || 0);
    AD.dash = { byDay, sumSince, per: AD.dashPer || 14 };
    const h = new Date().getHours(), hello = h < 18 ? "Bonjour" : "Bonsoir";
    const today = new Date().toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });
    const monthName = new Date().toLocaleDateString("fr-FR", { month: "long" }), prevName = prevMonth.toLocaleDateString("fr-FR", { month: "long" });
    const be = data.by_exam || {}, revTot = Number(data.revenue_xof || 0);
    const exRows = S.exams.map((e) => ({ e, v: Number((be[e.code] || {}).revenue || 0), act: Number((be[e.code] || {}).active || 0) })).sort((a, b) => b.v - a.v);
    const pc = (a, b) => (b ? Math.round(a * 100 / b) : 0);
    body.innerHTML = `<div class="dsh">
      <section class="dsh-head"><div><p class="adh-date">${esc(today)}</p><h1>${hello} ${esc(S.profile.first_name || "")}</h1></div><span class="dsh-live" id="dshOnline"><i></i>…</span></section>
      <div id="dshTodo" class="dsh-todo"><div class="dsh-ok"><span class="dsh-okic">${icon("clock", 20)}</span><div><b>Chargement…</b></div></div></div>
      <a href="#/admin/direct" class="dsh-direct"><span class="dsh-dlab"><i></i> EN DIRECT · ACTIVITÉ DES CANDIDATS</span><span id="rjStripTxt">Chargement du rapport du jour…</span><b>Voir le rapport du jour →</b></a>
      ${bkReminder()}
      <div class="dsh-kpis">
        <div class="dsh-cash"><small>Encaissé sur 30 jours</small><div class="dsh-big"><b>${esc(fmtXof(sumSince(30)))}</b><span>${nf(P.filter((x) => x.t.getTime() >= Date.now() - 30 * 864e5).length)} paiement(s)</span></div><em>${esc(prevName.charAt(0).toUpperCase() + prevName.slice(1))} : ${esc(fmtXof(revPrev))} · ${esc(monthName)} : ${esc(fmtXof(Number(data.revenue_month_xof || 0)))}</em></div>
        <div class="dsh-kp"><small>Candidats inscrits</small><b>${nf(cand)}</b>${signM === null ? "" : `<em class="up">+${nf(signM)} ce mois-ci</em>`}</div>
        <div class="dsh-kp"><small>Taux de conversion</small><b>${pc(payers, cand)} %</b><em>${nf(payers)} payant(s) / ${nf(cand)}</em></div>
      </div>
      <div class="dsh-grid">
        <section class="dsh-card" id="dshChart"></section>
        <section class="dsh-card"><h2>De l'inscription au paiement</h2>
          <div class="dsh-fun">${[["Inscrits", cand, "#1C3760"], ["Ont un parcours actif", activeUsers, "#1F6FD8"], ["Ont payé", payers, "#13804A"]].map(([l, n, c]) => `<div><p><b>${l}</b><span><b>${nf(n)}</b> · ${pc(n, cand)} %</span></p><div class="dsh-track"><i style="width:${Math.min(100, pc(n, cand))}%;background:${c}"></i></div></div>`).join("")}</div>
          <p class="muted small" style="margin:10px 0 0">${tr ? nf(tr.testeurs) + " compte(s) ont testé l'essai gratuit · " : ""}${nf(offered)} parcours offert(s) (actifs sans paiement)<br><span style="font-size:.72rem">« Parcours actif » compte les parcours actifs, un membre peut en avoir plusieurs.</span></p>
        </section>
      </div>
      <section class="dsh-card"><h2>Chiffre d'affaires par parcours</h2>
        <div class="dsh-split">${exRows.filter((r) => r.v).map((r) => `<i class="exam-${esc(r.e.code)}" style="flex:${r.v} 0 0"></i>`).join("")}</div>
        <div class="dsh-exl">${exRows.map((r) => `<a href="#/admin/candidats" class="exam-${esc(r.e.code)}"><span class="dsh-dot"></span><b>${esc(r.e.name)}</b><small>${pc(r.v, revTot)} % · ${nf(r.act)} actif(s)</small><strong>${esc(fmtXof(r.v))}</strong></a>`).join("")}</div>
      </section>
      <details class="dsh-card dsh-more"><summary>Plus de détails</summary>
        <div class="dsh-mgrid">
          <div><small>Encaissé depuis le début</small><b>${esc(fmtXof(revTot))}</b></div>
          <div><small>Paiements validés</small><b>${nf(data.paid_count)}</b></div>
          <div><small>Parcours offerts</small><b>${nf(offered)}</b></div>
          <div><small>Parcours actifs</small><b>${nf(activeUsers)}</b></div>
          <div><small>Quiz réalisés</small><b>${nf(data.quizzes)}</b></div>
          <div><small>Comptes bloqués</small><b>${nf(data.blocked)}</b></div>
        </div>
        <p style="margin:12px 0 0"><a class="btn btn-ghost btn-sm" href="#/admin/statistiques">Statistiques d'usage →</a> <a class="btn btn-ghost btn-sm" href="#/admin/sauvegarde">Sauvegarde Excel →</a></p>
      </details></div>`;
    dashChart();
    refreshBadges(true).then(dashTodo, dashTodo);
    sb.rpc("lk_admin_today", { p_day: null }).then(({ data: t, error: e2 }) => {
      const box = document.getElementById("rjStripTxt"), on = document.getElementById("dshOnline"); if (!box) return;
      if (e2 || !t) { box.textContent = "Rapport du jour : installe le script 13_rapport_jour.sql dans Supabase."; if (on) on.hidden = true; return; }
      box.innerHTML = `<b>${nf(t.online_now)}</b> en ligne maintenant · <b>${nf(t.opened)}</b> membre(s) ont ouvert l'application aujourd'hui · <b>${nf(t.signups)}</b> inscrit(s) · <b>${esc(fmtXof(t.revenue))}</b> encaissé(s)`;
      if (on) on.innerHTML = `<i></i>${nf(t.opened)} actif(s) aujourd'hui`;
    }, () => {});
  }
  function dashTodo() {
    const box = document.getElementById("dshTodo"); if (!box) return;
    const b = AD.badges || {};
    const items = [["paiements", "payments", "Paiement(s) à valider", "#13804A"], ["assistance", "support", "Assistance", "#B8620B"], ["signalements", "reports", "Erreur(s) signalée(s)", "#D62828"], ["suggestions", "suggestions", "Suggestion(s)", "#7B2BE2"], ["expires", "expired", "Compte(s) expiré(s)", "#0E9AA7"]]
      .map(([tab, k, l, c]) => [tab, Number(b[k] || 0), l, c]).filter((x) => x[1] > 0);
    box.innerHTML = items.length
      ? `<div class="dsh-pills">${items.map(([tab, n, l, c]) => `<a href="#/admin/${tab}" class="dsh-pill"><span style="background:${c}">${n > 99 ? "99+" : n}</span>${l}</a>`).join("")}</div>`
      : `<div class="dsh-ok"><span class="dsh-okic">${icon("check", 22)}</span><div><b>Tout est à jour</b><small>Aucun paiement, demande ou signalement en attente</small></div></div>`;
  }
  function dashChart() {
    const box = document.getElementById("dshChart"), D = AD.dash; if (!box || !D) return;
    const per = D.per, days = [];
    for (let k = per - 1; k >= 0; k--) { const d = new Date(Date.now() - k * 864e5); const key = d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); days.push({ d, v: D.byDay.get(key) || 0 }); }
    const max = Math.max(1, ...days.map((x) => x.v)), tot = days.reduce((a, x) => a + x.v, 0);
    const lab = (d) => d.toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
    const mid = days[Math.floor(days.length / 2)].d;
    box.innerHTML = `<div class="dsh-ch-top"><h2>Encaissements</h2><div class="dsh-seg" role="group" aria-label="Période">${[7, 14, 30, 90].map((n) => `<button type="button" data-act="dash-per" data-n="${n}" class="${n === per ? "on" : ""}">${n} j</button>`).join("")}</div></div>
      <div class="dsh-ch-sum"><b>${esc(fmtXof(tot))}</b><span>sur ${per} jours</span></div>
      <div class="dsh-bars ${per > 30 ? "thin" : ""}" role="img" aria-label="Encaissements par jour sur ${per} jours">${days.map((x, i) => `<i class="${x.v ? (i === days.length - 1 ? "today" : "") : "nil"}" style="height:${x.v ? Math.max(6, Math.round(x.v / max * 110)) : 3}px" title="${esc(lab(x.d))} : ${esc(fmtXof(x.v))}"></i>`).join("")}</div>
      <div class="dsh-ch-lab"><span>${esc(lab(days[0].d))}</span><span>${esc(lab(mid))}</span><span>${esc(lab(days[days.length - 1].d))}</span></div>`;
  }

  /* ----- Sauvegarde Excel : toutes les tables dans un seul fichier .xlsx ----- */
  const BK_DAYS = 7;                                   // rappel si la dernière sauvegarde a plus de 7 jours
  const bkLast = () => Number(LS.get("bk:last", 0)) || 0;
  function bkReminder() {
    const last = bkLast(), days = last ? Math.floor((Date.now() - last) / 86400000) : null;
    if (days !== null && days < BK_DAYS) return "";
    return `<a href="#/admin/sauvegarde" class="rj-strip bk-warn"><span>💾</span><span>${days === null ? "Aucune sauvegarde Excel faite depuis ce téléphone." : "Dernière sauvegarde Excel il y a <b>" + days + " jours</b>."} Pense à sauvegarder tes données.</span><b>Sauvegarder maintenant →</b></a>`;
  }
  function loadXlsx() {
    if (window.XLSX) return Promise.resolve(window.XLSX);
    return new Promise((res, rej) => {
      const s = document.createElement("script");
      s.src = "https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js"; s.crossOrigin = "anonymous";
      s.onload = () => (window.XLSX ? res(window.XLSX) : rej(new Error("Outil Excel indisponible.")));
      s.onerror = () => { s.remove(); rej(new Error("Impossible de charger l'outil Excel : vérifie ta connexion Internet.")); };
      document.head.appendChild(s);
    });
  }
  const BK_NAMES = { profiles: "Membres (profils)", payments: "Paiements", enrollments: "Parcours activés", exams: "Parcours et prix", subjects: "Matières", questions: "Questions", quiz_attempts: "Quiz faits", exam_attempts: "Examens blancs", suggestions: "Suggestions", exam_annals: "Annales", course_lessons: "Cours", audit_log: "Journal des actions", lk_presence: "Présence (rapport du jour)" };
  async function adBackup(body) {
    const last = bkLast();
    body.innerHTML = `<div class="card bk-card" style="max-width:760px">
        <h3>💾 Sauvegarde Excel de LUKOS-REVISION</h3>
        <p>Un clic télécharge <b>un fichier Excel</b> avec toutes les données de l'application : une feuille par table (membres, paiements, parcours activés, questions, quiz, examens, suggestions…) et une feuille « LISEZ-MOI » qui résume le contenu.</p>
        <p class="small muted">Dernière sauvegarde depuis ce téléphone : <b>${last ? esc(fmtDate(last)) : "jamais"}</b>. Conseil : au moins une fois par semaine, et range le fichier dans Google Drive.</p>
        <label class="check"><input type="checkbox" id="bkHash"> Inclure les mots de passe <b>chiffrés</b> des membres (pour une restauration complète où chacun garde son mot de passe). Le fichier devient alors très sensible : ne le partage avec personne.</label>
        <button class="btn btn-primary btn-block" type="button" data-act="bk-go" style="margin-top:12px">📥 Télécharger la sauvegarde Excel</button>
        <div class="msg" id="bkMsg"></div>
        <div class="bar" id="bkBar" hidden style="margin-top:10px"><i style="width:0%"></i></div>
        <p class="small muted" style="margin-top:12px">Les captures Wave et les PDF ne sont pas dans ce fichier (ils sont copiés chaque nuit par la sauvegarde GitHub). Les textes très longs (plus de 32 000 caractères, par exemple certaines leçons de cours) sont coupés dans Excel : la feuille LISEZ-MOI les signale.</p></div>`;
  }
  async function runBackup(btn) {
    const msg = document.getElementById("bkMsg"), bar = document.getElementById("bkBar"), withHash = document.getElementById("bkHash").checked;
    const step = (t, p) => { msg.className = "msg"; msg.textContent = t; if (p != null) { bar.hidden = false; bar.firstElementChild.style.width = Math.round(p) + "%"; } };
    btn.disabled = true;
    try {
      step("Chargement de l'outil Excel…", 2);
      const X = await loadXlsx();
      step("Liste des tables…", 5);
      const lt = await sb.rpc("lk_admin_export_tables");
      if (lt.error) throw (/lk_admin_export|does not exist|schema cache|function/i.test(lt.error.message || "") ? new Error("Exécute d'abord le script 14_export_excel.sql dans Supabase (SQL Editor).") : lt.error);
      const tables = lt.data || [];
      const totalRows = tables.reduce((a, t) => a + Number(t.n || 0), 0) || 1;
      const wb = X.utils.book_new(), used = new Set(), summary = [], cut = [];
      let done = 0;
      const sheetName = (n) => { let s = n.replace(/[\\/?*[\]:]/g, "_").slice(0, 31), k = 2; while (used.has(s.toLowerCase())) s = n.slice(0, 28) + "_" + k++; used.add(s.toLowerCase()); return s; };
      const cell = (v, tab, col) => {
        if (v === null || v === undefined) return "";
        if (typeof v === "object") v = JSON.stringify(v);
        if (typeof v === "string" && v.length > 32000) { cut.push(tab + "." + col); return v.slice(0, 31990) + " …[COUPÉ]"; }
        return v;
      };
      const addSheet = (name, rows, tab) => {
        const cols = [...rows.reduce((s, r) => { Object.keys(r).forEach((k) => s.add(k)); return s; }, new Set())];
        const data = rows.map((r) => { const o = {}; cols.forEach((c) => (o[c] = cell(r[c], tab, c))); return o; });
        const ws = data.length ? X.utils.json_to_sheet(data, { header: cols }) : X.utils.aoa_to_sheet([["(table vide)"]]);
        if (cols.length) ws["!cols"] = cols.map((c) => ({ wch: Math.min(60, Math.max(10, c.length + 2)) }));
        const sn = sheetName(name); X.utils.book_append_sheet(wb, ws, sn); return sn;
      };
      const sheets = [];
      for (const t of tables) {
        const rows = [];
        for (let off = 0; ; off += 2000) {
          step(`Table ${t.name} : ${rows.length} / ${t.n} lignes…`, 5 + (done + rows.length) / totalRows * 85);
          const r = await sb.rpc("lk_admin_export_table", { p_table: t.name, p_offset: off, p_limit: 2000 });
          if (r.error) throw r.error;
          rows.push(...(r.data || []));
          if (!r.data || r.data.length < 2000) break;
        }
        done += rows.length;
        sheets.push({ t, rows });
        summary.push([t.name, BK_NAMES[t.name] || "", rows.length]);
      }
      step("Comptes de connexion des membres…", 92);
      const acc = await sb.rpc("lk_admin_export_accounts", { p_hash: withHash });
      if (acc.error) throw acc.error;
      const accounts = (acc.data || []).map((a) => { const o = Object.assign({}, a); if (!withHash) delete o.encrypted_password; return o; });
      step("Création du fichier Excel…", 95);
      const now = new Date();
      const readme = [
        ["LUKOS-REVISION — Sauvegarde Excel"],
        ["Date", now.toLocaleString("fr-FR")],
        ["Faite par", (S.profile.first_name || "") + " " + (S.profile.last_name || "")],
        ["Mots de passe chiffrés inclus", withHash ? "OUI — fichier très sensible, ne le partage avec personne" : "non"],
        [],
        ["Table (nom technique)", "Contenu", "Lignes"],
        ...summary,
        ["auth_users", "Comptes de connexion (numéro = identifiant)", accounts.length],
        [],
        ["Textes coupés dans Excel (plus de 32 000 caractères)", cut.length ? [...new Set(cut)].join(", ") : "aucun"],
        [],
        ["Chaque feuille garde les noms de colonnes exacts de la base : une feuille peut être enregistrée en CSV et réimportée dans la même table d'un nouveau projet Supabase."]
      ];
      const rws = X.utils.aoa_to_sheet(readme); rws["!cols"] = [{ wch: 34 }, { wch: 48 }, { wch: 12 }];
      X.utils.book_append_sheet(wb, rws, sheetName("LISEZ-MOI"));
      sheets.forEach(({ t, rows }) => addSheet(t.name, rows, t.name));
      addSheet("auth_users", accounts, "auth_users");
      const file = "LUKOS-REVISION-sauvegarde-" + today() + "-" + String(now.getHours()).padStart(2, "0") + "h" + String(now.getMinutes()).padStart(2, "0") + ".xlsx";
      X.writeFile(wb, file, { compression: true });
      LS.set("bk:last", Date.now());
      step("", 100);
      msg.className = "msg ok"; msg.textContent = `✓ Sauvegarde téléchargée : ${file} (${tables.length} tables, ${done.toLocaleString("fr-FR")} lignes, ${accounts.length} comptes). Range-la dans Google Drive.`;
      toast("Sauvegarde Excel téléchargée ✓", "ok");
    } catch (e) { msg.className = "msg err"; msg.textContent = "Sauvegarde impossible : " + errText(e); bar.hidden = true; }
    finally { btn.disabled = false; }
  }

  /* ----- Rapport du jour, en direct (actualisé toutes les 30 secondes) ----- */
  (function () {
    const st = document.createElement("style");
    st.textContent = ".rj-live{display:inline-flex;align-items:center;gap:7px;font-weight:800;color:#13804a}.rj-live i{width:10px;height:10px;border-radius:50%;background:#16a34a;animation:rjp 1.6s infinite}@keyframes rjp{0%{box-shadow:0 0 0 0 rgba(22,163,74,.55)}70%{box-shadow:0 0 0 9px rgba(22,163,74,0)}100%{box-shadow:0 0 0 0 rgba(22,163,74,0)}}@media (prefers-reduced-motion:reduce){.rj-live i{animation:none}}.rj-strip{display:flex;flex-wrap:wrap;align-items:center;gap:8px 14px;margin:14px 0;padding:14px 16px;border-radius:16px;background:#ecfdf3;border:1px solid #a6f4c5;color:#0b3a22;text-decoration:none}.rj-strip>span:nth-child(2){flex:1;min-width:220px}.rj-strip>b{color:#13804a;white-space:nowrap}.rj-strip.bk-warn{background:#fff7e6;border-color:#f5c26b;color:#7a4b00}.rj-strip.bk-warn>b{color:#9a5b00}.rj-head{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px;margin-bottom:12px}.rj-head .row{gap:8px}.rj-row p small{display:block;margin-top:2px}.rj-row .badge{margin-left:4px}.rj-ex{display:grid;gap:8px}.rj-exr{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:10px 12px;border-radius:12px;background:#f5f8ff;border:1px solid #e3e8f0}.rj-exr small{color:#5b6b82}#rjQ{margin:10px 0}";
    document.head.appendChild(st);
  })();
  const RJ_PAGES = { accueil: "Accueil", matieres: "Matières", revision: "Révision", quiz: "Quiz", examen: "Examen blanc", recherche: "Recherche", documents: "Documents", annales: "Annales", cours: "Cours", sujets: "Sujets corrigés", revoir: "À revoir", activer: "Paiement", essai: "Essai gratuit", incontournables: "Incontournables", directive: "Directive 2027" };
  const rjPage = (pg) => {
    if (!pg) return "—";
    const [a, b] = String(pg).split("/");
    if (b !== undefined) return examName(a) + " · " + (RJ_PAGES[b] || b);
    return { parcours: "Page des parcours", profil: "Mon compte", suggestions: "Suggestions", cours: "Module RDG-RSA" }[a] || a;
  };
  const rjHm = (d) => (d ? new Date(d).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }) : "—");
  const rjAgo = (d) => { const m = Math.max(0, Math.round((Date.now() - new Date(d)) / 60000)); return m < 1 ? "à l'instant" : m < 60 ? "il y a " + m + " min" : "il y a " + Math.floor(m / 60) + " h " + String(m % 60).padStart(2, "0"); };
  const rjDur = (m) => { m = Number(m || 0); return m < 60 ? m + " min" : Math.floor(m / 60) + " h " + String(m % 60).padStart(2, "0"); };
  async function rjLoad() {
    const { data, error } = await sb.rpc("lk_admin_today", { p_day: AD.rjDay && AD.rjDay !== today() ? AD.rjDay : null });
    if (error) throw error;
    AD.rj = data; AD.rjAt = new Date();
    return data;
  }
  async function adToday(body) {
    try { await rjLoad(); }
    catch (e) {
      if (/lk_admin_today|does not exist|schema cache|function/i.test((e && e.message) || "")) { body.innerHTML = emptyBox("Le rapport du jour n'est pas encore installé : exécute le script 13_rapport_jour.sql dans Supabase (SQL Editor)."); return; }
      throw e;
    }
    AD.rjF = AD.rjF || "tous"; AD.rjQ = AD.rjQ || "";
    body.innerHTML = `<div class="card rj-head"><div><span class="rj-live" id="rjLive"><i></i> En direct</span> <span class="small muted" id="rjUpd"></span></div>
        <div class="row"><label for="rjDay" style="margin:0">Jour</label><input type="date" id="rjDay" value="${esc(AD.rjDay || today())}" max="${esc(today())}" style="width:auto">
          <button class="btn btn-ghost btn-sm" type="button" data-act="rj-reload">↻ Actualiser</button>
          <a class="btn btn-ok btn-sm" id="rjShare" target="_blank" rel="noopener noreferrer" href="#">💬 Envoyer le rapport</a></div></div>
      <div id="rjKpi"></div>
      <div class="adrow">
        <section class="adp adp-chart"><h2>Membres actifs par heure</h2><p class="muted small">Nombre de membres ayant utilisé l'application à chaque heure</p><div id="rjHours"></div></section>
        <section class="adp adp-ex"><h2>Activité par parcours</h2><p class="muted small">Quiz et examens blancs du jour</p><div id="rjEx"></div></section>
      </div>
      <section class="adp st-sec"><h2 id="rjListT">Qui a ouvert l'application</h2>
        <div class="seg" id="rjSeg" style="max-width:760px"></div>
        <input id="rjQ" type="search" placeholder="Rechercher un nom, un numéro ou un service…" value="${esc(AD.rjQ)}" aria-label="Rechercher un membre">
        <div id="rjList"></div></section>`;
    document.getElementById("rjDay").addEventListener("change", (e) => { AD.rjDay = e.target.value || today(); rjRefresh(true); });
    document.getElementById("rjQ").addEventListener("input", (e) => { AD.rjQ = e.target.value; rjList(); });
    rjFill();
    clearInterval(AD.liveT);
    AD.liveT = setInterval(() => {
      if (parts()[0] !== "admin" || parts()[1] !== "direct") return clearInterval(AD.liveT);
      if (document.visibilityState === "visible" && (!AD.rjDay || AD.rjDay === today())) rjRefresh(false);
    }, 30000);
  }
  async function rjRefresh(manual) {
    try { await rjLoad(); rjFill(); if (manual) toast("Rapport du jour actualisé.", "ok"); }
    catch (e) { if (manual) toast(errText(e), "err"); }
  }
  function rjFill() {
    const t = AD.rj; if (!t || !document.getElementById("rjKpi")) return;
    const nf = (n) => Number(n || 0).toLocaleString("fr-FR");
    const live = !!t.is_today;
    const dayTxt = new Date(t.day + "T12:00:00").toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
    document.getElementById("rjLive").hidden = !live;
    document.getElementById("rjUpd").textContent = live ? "Mis à jour à " + AD.rjAt.toLocaleTimeString("fr-FR") + " · actualisation automatique toutes les 30 s" : "Rapport du " + dayTxt;
    const avg = t.opened ? Math.round(Number(t.minutes) / Number(t.opened)) : 0;
    const k = [
      ["kp-cash", "users", live ? "En ligne maintenant" : "Membres ce jour-là", live ? nf(t.online_now) : nf(t.opened), live ? "actifs il y a moins de 3 min" : nf(t.opens) + " ouverture(s)"],
      ["kp-month", "chart", "Ont ouvert l'application", nf(t.opened), nf(t.opens) + " ouverture(s) · veille : " + nf(t.opened_prev)],
      ["kp-users", "clock", "Temps d'utilisation", rjDur(t.minutes), "≈ " + rjDur(avg) + " par membre"],
      ["kp-gift", "user", "Nouveaux inscrits", nf(t.signups), nf(t.activations) + " parcours activé(s)"],
      ["kp-cash", "cash", "Encaissé", esc(fmtXof(t.revenue)), nf(t.pay_validated) + " validé(s) · " + nf(t.pay_declared) + " preuve(s) reçue(s)"],
      ["kp-quiz", "target", "Quiz", nf(t.quiz), t.quiz_pct == null ? "aucun quiz" : "réussite " + t.quiz_pct + " %"],
      ["kp-month", "cap", "Examens blancs", nf(t.exams), t.exam_avg == null ? "aucun examen" : "moyenne " + String(t.exam_avg).replace(".", ",") + " / 20"],
      ["kp-gift", "idea", "Suggestions", nf(t.suggestions), "reçues ce jour"]
    ];
    document.getElementById("rjKpi").innerHTML = `<div class="adkpi st-kpi">${k.map(([c, ic, l, v, s]) => `<div class="kp ${c}"><span class="kp-ic">${icon(ic, 22)}</span><small>${esc(l)}</small><b>${v}</b><em>${esc(s)}</em></div>`).join("")}</div>`;
    const hrs = Array.isArray(t.hours) ? t.hours : [], max = Math.max(1, ...hrs.map((x) => Number(x.n || 0)));
    document.getElementById("rjHours").innerHTML = `<div class="adbars" role="img" aria-label="Membres actifs par heure">${hrs.map((x) => { const v = Number(x.n || 0); return `<div class="adbar"><span class="adbar-v">${v || ""}</span><i style="height:${Math.max(v ? 8 : 3, Math.round(v / max * 130))}px" class="${v ? "" : "nil"}"></i></div>`; }).join("")}</div>
      <div class="adbars-d">${hrs.map((x) => `<span>${x.h % 3 === 0 ? x.h + " h" : ""}</span>`).join("")}</div>`;
    const be = t.by_exam || {};
    document.getElementById("rjEx").innerHTML = `<div class="rj-ex">${S.exams.map((e) => { const x = be[e.code] || {}; return `<div class="rj-exr"><b>${esc(e.name)}</b><small>${nf(x.users)} membre(s) · ${nf(x.quiz)} quiz · ${nf(x.exams)} examen(s)</small></div>`; }).join("")}</div>`;
    const sh = `📊 Rapport LUKOS-REVISION du ${dayTxt}\n` +
      `👥 ${nf(t.opened)} membre(s) ont ouvert l'application (${nf(t.opens)} ouvertures)${live ? ", " + nf(t.online_now) + " en ligne maintenant" : ""}\n` +
      `⏱️ Temps d'utilisation : ${rjDur(t.minutes)} (≈ ${rjDur(avg)} par membre)\n` +
      `🆕 Nouveaux inscrits : ${nf(t.signups)} · Parcours activés : ${nf(t.activations)}\n` +
      `💰 Encaissé : ${fmtXof(t.revenue)} (${nf(t.pay_validated)} paiement(s) validé(s), ${nf(t.pay_declared)} preuve(s) reçue(s))\n` +
      `🎯 Quiz : ${nf(t.quiz)}${t.quiz_pct == null ? "" : " (réussite " + t.quiz_pct + " %)"} · 🎓 Examens blancs : ${nf(t.exams)}${t.exam_avg == null ? "" : " (moyenne " + String(t.exam_avg).replace(".", ",") + "/20)"}\n` +
      `💡 Suggestions : ${nf(t.suggestions)}`;
    document.getElementById("rjShare").href = "https://wa.me/?text=" + encodeURIComponent(sh);
    rjList();
  }
  function rjList() {
    const t = AD.rj, out = document.getElementById("rjList"); if (!t || !out) return;
    const all = Array.isArray(t.members) ? t.members : [];
    const FL = { tous: "Tous", online: "🟢 En ligne", nouveaux: "🆕 Nouveaux", sans: "Sans parcours", examens: "🎓 Examen passé" };
    const test = { tous: () => true, online: (m) => m.online, nouveaux: (m) => m.new, sans: (m) => !m.active, examens: (m) => Number(m.exams) > 0 };
    if (!t.is_today && AD.rjF === "online") AD.rjF = "tous";
    const keys = Object.keys(FL).filter((k) => t.is_today || k !== "online");
    document.getElementById("rjSeg").innerHTML = keys.map((k) => `<button type="button" data-act="rj-f" data-f="${k}" class="${AD.rjF === k ? "on" : ""}">${FL[k]} (${all.filter(test[k]).length})</button>`).join("");
    const q = norm(AD.rjQ || "").replace(/\s+/g, "");
    const rows = all.filter(test[AD.rjF] || test.tous).filter((m) => !q || norm((m.name || "") + serviceLabel(m.service) + (m.device || "")).replace(/\s+/g, "").includes(q) || (q.replace(/\D/g, "") && String(m.phone || "").replace(/\D/g, "").includes(q.replace(/\D/g, ""))));
    const wa = (m) => waTo(m.phone, `Bonjour ${String(m.name || "").split(" ")[0]}, ici LUKOS-REVISION. `);
    out.innerHTML = rows.length ? `<div class="st-never">${rows.map((m) => `<div class="st-nrow rj-row"><p><b>${esc(m.name || "—")}</b>${m.online ? ' <span class="badge ok">🟢 EN LIGNE</span>' : ""}${m.new ? ' <span class="badge warn">NOUVEAU</span>' : ""}${m.active ? "" : ' <span class="badge">SANS PARCOURS</span>'}
        <small>${m.service ? esc(serviceLabel(m.service)) + " · " : ""}${esc(phonePretty(m.phone))}${m.device ? " · " + esc(m.device) : ""}</small>
        <small>1re ouverture ${esc(rjHm(m.first_seen))} · ${t.is_today ? "dernière activité " + esc(rjAgo(m.last_seen)) : "dernière activité " + esc(rjHm(m.last_seen))} · ${Number(m.opens) || 1} ouverture(s) · ≈ ${esc(rjDur(m.minutes))}</small>
        <small>${Number(m.quiz) || 0} quiz · ${Number(m.exams) || 0} examen(s) blanc(s)${m.exam_best != null ? " (meilleure note " + esc(String(m.exam_best).replace(".", ",")) + "/20)" : ""} · ${m.online ? "en ce moment" : "dernière page"} : ${esc(rjPage(m.page))}</small></p>
        ${wa(m) ? `<a class="btn btn-ok btn-sm" target="_blank" rel="noopener noreferrer" href="${esc(wa(m))}">WhatsApp</a>` : ""}</div>`).join("")}</div>`
      : emptyBox(all.length ? "Aucun membre dans cette catégorie." : t.is_today ? "Personne n'a encore ouvert l'application aujourd'hui (ou les membres n'ont pas encore la nouvelle version)." : "Aucune ouverture enregistrée ce jour-là.");
  }

  /* Statistiques d'usage */
  async function adStats(body) {
    const [{ data: u, error }, tr, lib] = await Promise.all([sb.rpc("lk_admin_usage"), sb.rpc("lk_admin_trial_stats").then((r) => (r.error ? null : r.data), () => null),
      sb.rpc("lk_admin_library_stats").then((r) => (r.error ? null : r.data), () => null)]);
    if (error) throw error;
    const nf = (n) => Number(n || 0).toLocaleString("fr-FR");
    const dayLab = (d) => new Date(d + "T12:00:00Z").toLocaleDateString("fr-FR", { day: "numeric", month: "short" }).replace(".", "");
    const daily = u.daily || [], max = Math.max(1, ...daily.map((d) => Number(d.n || 0)));
    const since = u.since ? new Date(u.since + "T12:00:00Z").toLocaleDateString("fr-FR", { day: "numeric", month: "long" }) : "";
    const bk = u.by_kind || {};
    const parts = [["revision", "Révision (fiches)", "book", "#1F6FD8"], ["cours", "Cours", "file", "#1B3A6B"], ["annales", "Annales", "list", "#9A6200"], ["incontournables", "Incontournables", "bolt", "#D9480F"], ["sujets", "Sujets corrigés", "list", "#7A4B00"], ["quiz", "Quiz ouverts", "target", "#F28C1E"], ["quiz_done", "Quiz terminés", "check", "#13804A"], ["examen", "Examens blancs ouverts", "clock", "#7B2BE2"], ["exam_done", "Examens blancs remis", "check", "#5A1EA9"], ["ia", "Julien – IA", "idea", "#0E9AA7"], ["essai", "Essai gratuit", "gift", "#C2185B"], ["documents", "Documents PDF", "file", "#5B6B82"], ["recherche", "Recherche", "search", "#0B1F3A"]];
    const pmax = Math.max(1, ...parts.map(([k]) => Number((bk[k] || {}).n || 0)));
    const ex = u.by_exam || {};
    const wa = (ph) => { const d = String(ph || "").replace(/\D/g, ""); return d.length === 9 ? "221" + d : d; };
    const waMsg = encodeURIComponent("Bonjour, c'est l'équipe LUKOS-REVISION. Ton parcours est activé : as-tu pu commencer tes révisions ? Fais un quiz ou un examen blanc aujourd'hui, et écris-nous si tu as besoin d'aide.");
    const nu = u.never_used_list || [];
    const pct = (v) => (v === null || v === undefined ? "—" : v + " %");
    body.innerHTML = `
      <div class="adkpi st-kpi">
        <div class="kp kp-cash"><span class="kp-ic">${icon("users", 22)}</span><small>Actifs aujourd'hui</small><b>${nf(u.active_1d)}</b><em>dernières 24 heures</em></div>
        <div class="kp kp-month"><span class="kp-ic">${icon("chart", 22)}</span><small>Actifs sur 7 jours</small><b>${nf(u.active_7d)}</b><em>ont ouvert l'application</em></div>
        <div class="kp kp-users"><span class="kp-ic">${icon("clock", 22)}</span><small>Actifs sur 30 jours</small><b>${nf(u.active_30d)}</b><em>membres différents</em></div>
        <a href="#st-never" class="kp kp-gift st-link"><span class="kp-ic">${icon("bell", 22)}</span><small>Activés sans quiz ni examen</small><b>${nf(u.never_used)}</b><em>à relancer →</em></a>
      </div>
      ${u.exam_blank_pct ? `<div class="st-alert"><span>${icon("info", 22)}</span><p><b>${u.exam_blank_pct} % des réponses aux examens blancs sont laissées vides.</b> Beaucoup de candidats ouvrent l'examen puis abandonnent : c'est ce qui fait baisser les moyennes.</p></div>` : ""}
      <div class="adrow">
        <section class="adp adp-chart"><h2>Membres actifs par jour</h2><p class="muted small">Quiz, examens et parties ouvertes, 14 derniers jours</p>
          <div class="adbars" role="img" aria-label="Membres actifs par jour sur 14 jours">${daily.map((d) => { const v = Number(d.n || 0); return `<div class="adbar"><span class="adbar-v">${v || ""}</span><i style="height:${Math.max(v ? 8 : 3, Math.round(v / max * 130))}px" class="${v ? "" : "nil"}"></i></div>`; }).join("")}</div>
          <div class="adbars-d">${daily.map((d, k) => `<span>${k % 2 === (daily.length - 1) % 2 ? esc(dayLab(d.day)) : ""}</span>`).join("")}</div>
        </section>
        <section class="adp adp-ex"><h2>Usage par partie</h2><p class="muted small">30 derniers jours · ${u.since ? "parties suivies depuis le " + esc(since) : "parties suivies à partir d'aujourd'hui"}</p>
          <div class="st-parts">${parts.map(([k, l, ic, c]) => { const v = bk[k] || {}; const n = Number(v.n || 0); return `<div class="st-part"><span class="st-pi" style="background:${c}">${icon(ic, 16)}</span><div class="st-pb"><p><b>${l}</b><span>${nf(n)} · ${nf(v.users || 0)} membre(s)</span></p><div class="st-track"><i style="width:${Math.round(n / pmax * 100)}%;background:${c}"></i></div></div></div>`; }).join("")}</div>
        </section>
      </div>
      <section class="adp st-sec"><h2>Par parcours</h2>
        <div class="st-table"><table><thead><tr><th>Parcours</th><th>Membres qui révisent</th><th>Quiz</th><th>Réussite aux quiz</th><th>Examens blancs</th><th>Moyenne /20</th></tr></thead><tbody>
        ${S.exams.map((e) => { const x = ex[e.code] || {}; return `<tr><td><b>${esc(e.name)}</b></td><td>${nf(x.users)}</td><td>${nf(x.quiz)}</td><td>${pct(x.quiz_pct)}</td><td>${nf(x.exams)}</td><td>${x.exam_avg === null || x.exam_avg === undefined ? "—" : esc(String(x.exam_avg).replace(".", ","))}</td></tr>`; }).join("")}
        </tbody></table></div>
      </section>
      <div class="adrow">
        <section class="adp st-half"><h2>Matières les plus travaillées</h2><p class="muted small">Quiz et examens blancs · taux de réussite</p>
          ${(u.top_subjects || []).length ? `<div class="st-subj">${u.top_subjects.map((t) => `<div class="st-srow"><p><b>${esc(t.name)}</b><small>${esc(examName(t.exam))} · ${nf(t.n)} séance(s)</small></p><span class="st-pct ${Number(t.pct) >= 70 ? "ok" : Number(t.pct) >= 50 ? "mid" : "low"}">${pct(t.pct)}</span></div>`).join("")}</div>` : emptyBox("Pas encore assez de données.")}
        </section>
        <section class="adp st-half"><h2>Membres les plus assidus</h2><p class="muted small">Quiz, examens blancs et jours d'activité</p>
          ${(u.top_members || []).length ? `<ol class="st-top">${u.top_members.map((m, i) => `<li><span class="st-rank r${i < 3 ? i + 1 : 0}">${i + 1}</span><p><b>${esc(m.name)}</b><small>${m.service ? esc(serviceLabel(m.service)) + " · " : ""}${nf(m.quiz)} quiz · ${nf(m.exams)} examen(s) · ${nf(m.days)} jour(s) actif(s)</small></p></li>`).join("")}</ol>` : emptyBox("Pas encore assez de données.")}
        </section>
      </div>
      <section class="adp st-sec" id="st-who"><h2>🔎 Qui ouvre quoi ?</h2><div id="cuBox"><div class="center-load"><div class="spinner"></div></div></div><div id="whoOut"></div></section>
      ${libStatsHtml(lib)}
      ${trialStatsHtml(tr)}
      <section class="adp st-sec" id="st-never"><h2>Activés sans quiz ni examen (${nf(nu.length)})</h2><p class="muted small">Ils ont payé ou reçu un parcours mais n'ont encore fait aucun quiz ni examen blanc. Un message peut les aider à démarrer.</p>
        ${nu.length ? `<div class="st-never">${nu.map((m, i) => `<div class="st-nrow ${i >= 20 ? "st-more" : ""}"><p><b>${esc(m.name)}</b><small>${esc(examName(m.exam))} · ${esc(phonePretty(m.phone))}${m.activated_at ? " · activé le " + esc(fmtDate(m.activated_at)) : ""}</small></p>${wa(m.phone) ? `<a class="btn btn-ok btn-sm" target="_blank" rel="noopener" href="https://wa.me/${wa(m.phone)}?text=${waMsg}">WhatsApp</a>` : ""}</div>`).join("")}</div>
          ${nu.length > 20 ? `<button class="btn btn-ghost" type="button" data-act="st-more">Voir les ${nu.length - 20} autres</button>` : ""}` : emptyBox("Tous les membres activés ont commencé. Bravo !")}
      </section>`;
    cuRender();
  }

  /* « Qui ouvre quoi ? » : nombre de membres par parcours et par partie ; un nombre touché affiche la liste des membres */
  const CU_COLS = [["revision", "Fiches"], ["incontournables", "Incontour­nables"], ["cours", "Cours"], ["annales", "Annales"], ["sujets", "Sujets"], ["documents", "PDF"], ["quiz", "Quiz"], ["examen", "Examens"], ["ia", "Julien IA"]];
  const CU_KIND = { revision: "Fiches de révision", incontournables: "Incontournables", cours: "Cours", annales: "Annales", sujets: "Sujets corrigés", documents: "Documents PDF", quiz: "Quiz", examen: "Examens blancs", ia: "Julien – IA", recherche: "Recherche", essai: "Essai gratuit" };
  const cuName = (code) => (code === "*" ? "Tous les parcours" : examByCode(code) ? examByCode(code).name : (LIB_META[code] || {}).short || (COURSES[code] || {}).name || code);
  async function cuRender() {
    const box = document.getElementById("cuBox"); if (!box) return;
    const days = AD.cuDays === undefined ? 30 : AD.cuDays;
    const { data, error } = await sb.rpc("lk_admin_content_usage", { p_days: days });
    if (!document.getElementById("cuBox")) return;
    if (error) { box.innerHTML = `<p class="msg err">${esc(errText(error))}</p>`; return; }
    const m = new Map(); (data || []).forEach((r) => m.set(r.exam_code + "|" + r.kind, r));
    const nf = (n) => Number(n || 0).toLocaleString("fr-FR");
    const cell = (code, k) => { const r = m.get(code + "|" + k); return r && Number(r.users) ? `<td><button type="button" class="linkbtn" data-act="who" data-e="${esc(code)}" data-k="${esc(k)}" title="${nf(r.n)} ouverture(s)"><b>${nf(r.users)}</b></button></td>` : `<td class="muted">—</td>`; };
    const pb = (v, l) => `<button type="button" class="btn btn-sm ${days === v ? "btn-primary" : "btn-ghost"}" data-act="cu-days" data-d="${v === null ? "" : v}">${l}</button>`;
    const libs = LIB_ORDER.filter((k) => COURSES[k]);
    box.innerHTML = `<div class="row between" style="flex-wrap:wrap;gap:8px"><p class="muted small" style="margin:0">Nombre de <b>membres différents</b> qui ont ouvert chaque partie. <b>Touche un nombre</b> pour voir la liste des membres.</p><div class="row">${pb(7, "7 jours")}${pb(30, "30 jours")}${pb(null, "Tout")}</div></div>
      <div class="st-table" style="margin-top:10px"><table><thead><tr><th>Parcours</th>${CU_COLS.map(([, l]) => `<th>${l}</th>`).join("")}</tr></thead><tbody>
        ${S.exams.map((e) => `<tr><td><b>${esc(e.name)}</b></td>${CU_COLS.map(([k]) => cell(e.code, k)).join("")}</tr>`).join("")}
      </tbody></table></div>
      <div class="st-table" style="margin-top:10px"><table><thead><tr><th>Bibliothèque offerte</th><th>Lecture</th><th>Quiz</th></tr></thead><tbody>
        ${libs.map((k) => `<tr><td><b>${esc(cuName(k))}</b></td>${cell(k, "cours")}${k === "CULTURE-GEN" || k === "LEXIQUE" ? cell(k, "quiz") : `<td class="muted"></td>`}</tr>`).join("")}
      </tbody></table></div>
      <p class="small muted" style="margin:8px 0 0">Les incontournables et les sujets corrigés sont comptés séparément depuis le 17 décembre 2026 (avant, ils étaient inclus dans « Fiches » et « Annales »).</p>`;
  }
  async function whoOpened(code, kind) {
    const out = document.getElementById("whoOut"); if (!out) return;
    const days = AD.cuDays === undefined ? 30 : AD.cuDays;
    out.innerHTML = `<div class="center-load"><div class="spinner"></div></div>`;
    out.scrollIntoView({ behavior: "smooth", block: "start" });
    const { data, error } = await sb.rpc("lk_admin_who_opened", { p_exam: code, p_kind: kind, p_days: days });
    if (error) { out.innerHTML = `<p class="msg err">${esc(errText(error))}</p>`; return; }
    const rows = data || [], nf = (n) => Number(n || 0).toLocaleString("fr-FR");
    const per = days === null ? "depuis le début du suivi" : `sur les ${days} derniers jours`;
    out.innerHTML = `<div class="card" style="margin-top:12px"><div class="row between"><h3 style="margin:0">${esc(cuName(code))} · ${esc(kind === "cours" && !examByCode(code) ? "Lecture" : CU_KIND[kind] || kind)} : ${nf(rows.length)} membre(s)</h3><button type="button" class="btn btn-sm btn-ghost" data-act="who-close">Fermer</button></div>
      <p class="small muted" style="margin:4px 0 8px">${esc(per)} · du plus récent au plus ancien</p>
      ${rows.length ? `<div class="st-never">${rows.map((m, i) => `<div class="st-nrow ${i >= 30 ? "st-more" : ""}"><p><b>${esc(m.name || "—")}</b> ${m.active ? `<span class="badge ok">ACTIVÉ</span>` : `<span class="badge warn">NON ACTIVÉ</span>`}<small>${esc(phonePretty(m.phone))}${m.service ? " · " + esc(serviceLabel(m.service)) : ""} · ${nf(m.n)} ouverture(s) sur ${nf(m.days)} jour(s) · dernière le ${esc(new Date(m.last_day + "T12:00:00").toLocaleDateString("fr-FR"))}</small></p>${m.phone ? `<a class="btn btn-ghost btn-sm" target="_blank" rel="noopener noreferrer" href="${esc(waTo(m.phone, "Bonjour " + String(m.name || "").split(" ")[0] + ", ici LUKOS-REVISION. "))}">💬</a>` : ""}</div>`).join("")}</div>
        ${rows.length > 30 ? `<button class="btn btn-ghost" type="button" data-act="st-more">Voir les ${rows.length - 30} autres</button>` : ""}` : emptyBox("Personne sur cette période.")}</div>`;
  }
  /* Bibliothèque juridique offerte : membres qui ont ouvert RDG-RSA, Code pénal, Constitution, Code de justice militaire */
  function libStatsHtml(t) {
    if (!t) return `<section class="adp st-sec"><h2>📚 Bibliothèque offerte</h2>${emptyBox("Statistiques indisponibles : exécutez le script 15 sur Supabase.")}</section>`;
    const nf = (n) => Number(n || 0).toLocaleString("fr-FR");
    const pc = t.par_cours || {}, list = t.liste || [];
    // textes offerts + Incontournables et Sujets corrigés (tous parcours confondus)
    const STAT_EXTRA = {
      "INCONTOURNABLES": { short: "Incontournables", icon: "bolt", c: "#D9480F", d: "#9C3309", s: "#FFE8DC", e: "*", k: "incontournables" },
      "SUJETS-CORRIGES": { short: "Sujets corrigés", icon: "file", c: "#7A4B00", d: "#553400", s: "#FFF1D6", e: "*", k: "sujets" },
      "ANNALES":         { short: "Annales", icon: "list", c: "#9A6200", d: "#6B4400", s: "#FDF0D5", e: "*", k: "annales" }
    };
    const order = LIB_ORDER.filter((k) => COURSES[k]).concat(Object.keys(STAT_EXTRA));
    const meta = (k) => STAT_EXTRA[k] || LIB_META[k] || {};
    const short = (k) => meta(k).short || (COURSES[k] || {}).name || k;
    return `<section class="adp st-sec" id="st-lib"><h2>📚 Bibliothèque offerte</h2><p class="muted small">Membres qui ont ouvert les textes offerts avec les parcours · suivi depuis le 22 novembre 2026 (Code de justice militaire et Culture générale : depuis leur mise en ligne ; Annales, tous parcours confondus : depuis leur mise en ligne ; Incontournables et Sujets corrigés, tous parcours confondus : depuis le 22 décembre 2026)</p>
      <p class="small muted" style="margin:0 0 6px">Touche une carte pour voir les membres qui l'ont ouverte.</p>
      <div class="adkpi st-kpi">${order.map((k) => { const v = pc[k] || {}, m = meta(k); return `<div class="kp" role="button" tabindex="0" style="cursor:pointer" data-act="who" data-e="${esc(m.e || k)}" data-k="${esc(m.k || "cours")}"><span class="kp-ic" style="background:${m.c};box-shadow:0 4px 0 ${m.d}">${icon(m.icon || "book", 22)}</span><small>${esc(short(k))}</small><b>${nf(v.users)} membre(s)</b><em>${nf(v.n)} ouverture(s)</em></div>`; }).join("")}</div>
      <h3 style="margin:14px 0 6px">Qui a ouvert quoi (${nf(list.length)})</h3>
      ${list.length ? `<div class="st-never">${list.map((m, i) => `<div class="st-nrow ${i >= 20 ? "st-more" : ""}"><p><b>${esc(m.name)}</b><small>${esc(phonePretty(m.phone))}${m.service ? " · " + esc(serviceLabel(m.service)) : ""} · ${nf(m.days)} jour(s) · dernière ouverture le ${esc(new Date(m.last_day + "T12:00:00").toLocaleDateString("fr-FR"))}</small><span class="lib-chips">${order.filter((k) => (m.courses || []).includes(k)).map((k) => `<span class="lib-chip" style="background:${meta(k).s};color:${meta(k).d}">${esc(short(k))}</span>`).join("")}</span></p></div>`).join("")}</div>
        ${list.length > 20 ? `<button class="btn btn-ghost" type="button" data-act="st-more">Voir les ${list.length - 20} autres</button>` : ""}` : emptyBox("Aucun membre n'a encore ouvert la bibliothèque.")}
    </section>`;
  }

  /* Statistiques de l'essai gratuit (comptes non activés qui l'ont ouvert) */
  const waTrialFollow = (m) => "https://wa.me/" + (String(m.phone || "").replace(/\D/g, "").replace(/^(?!221)/, "221")) + "?text=" + encodeURIComponent(`Bonjour ${m.name ? m.name.split(" ")[0] : ""}, ici LUKOS-REVISION. Tu as testé l'essai gratuit${m.exams && m.exams.length ? " du parcours " + m.exams.map(examName).join(", ") : ""} : qu'en as-tu pensé ? Pour accéder à toutes les questions, aux quiz illimités et au simulateur d'examen, active ton parcours (paiement unique par Wave, accès illimité).\nLien : ${location.origin + location.pathname}`);
  function trialStatsHtml(t) {
    if (!t) return `<section class="adp st-sec"><h2>🎁 Essai gratuit</h2>${emptyBox("Statistiques de l'essai indisponibles pour le moment.")}</section>`;
    const nf = (n) => Number(n || 0).toLocaleString("fr-FR");
    const pct = (a, b) => (b ? Math.round(a * 100 / b) + " %" : "—");
    const list = t.liste || [], pp = t.par_parcours || {};
    return `<section class="adp st-sec" id="st-trial"><h2>🎁 Essai gratuit</h2><p class="muted small">Comptes qui ont ouvert l'essai gratuit d'un parcours (fiches ou quiz express).</p>
      <div class="adkpi st-kpi">
        <div class="kp kp-gift"><span class="kp-ic">${icon("users", 22)}</span><small>Comptes non activés</small><b>${nf(t.non_actives_total)}</b><em>inscrits sans parcours actif</em></div>
        <div class="kp kp-month"><span class="kp-ic">${icon("gift", 22)}</span><small>Non activés ayant testé l'essai</small><b>${nf(t.testeurs_non_actives)}</b><em>${pct(t.testeurs_non_actives, t.non_actives_total)} des comptes non activés</em></div>
        <div class="kp kp-cash"><span class="kp-ic">${icon("check", 22)}</span><small>Ont activé après l'essai</small><b>${nf(t.convertis)}</b><em>${pct(t.convertis, t.testeurs)} des ${nf(t.testeurs)} testeur(s)</em></div>
        <div class="kp kp-users"><span class="kp-ic">${icon("chart", 22)}</span><small>Essais par parcours</small><b style="font-size:1rem;line-height:1.5">${Object.keys(pp).length ? Object.entries(pp).map(([k, n]) => esc(examName(k)) + " : " + nf(n)).join("<br>") : "—"}</b></div>
      </div>
      <h3 style="margin:14px 0 6px">Ont testé l'essai mais n'ont pas encore activé (${nf(list.length)})</h3>
      ${list.length ? `<div class="st-never">${list.map((m, i) => `<div class="st-nrow ${i >= 20 ? "st-more" : ""}"><p><b>${esc(m.name)}</b><small>${esc(phonePretty(m.phone))}${m.service ? " · " + esc(serviceLabel(m.service)) : ""} · ${esc((m.exams || []).map(examName).join(", "))} · dernier essai le ${esc(new Date(m.last_day + "T12:00:00").toLocaleDateString("fr-FR"))}</small></p><a class="btn btn-ok btn-sm" target="_blank" rel="noopener" href="${esc(waTrialFollow(m))}">WhatsApp</a></div>`).join("")}</div>
        ${list.length > 20 ? `<button class="btn btn-ghost" type="button" data-act="st-more">Voir les ${list.length - 20} autres</button>` : ""}` : emptyBox("Aucun compte non activé n'a encore testé l'essai.")}
    </section>`;
  }

  /* Lecture complète d'une table, 1000 lignes à la fois (limite de Supabase par requête) */
  async function fetchAll(make) {
    const out = [];
    for (let from = 0; ; from += 1000) {
      const { data, error } = await make().range(from, from + 999);
      if (error) return { data: null, error };
      out.push(...(data || []));
      if (!data || data.length < 1000) return { data: out, error: null };
    }
  }
  async function loadPeople() {
    const profQ = (cols) => fetchAll(() => sb.from("profiles").select(cols).order("created_at", { ascending: false }).order("id"));
    const payQ = (extra) => fetchAll(() => sb.from("payments").select("id,user_id,exam_code,amount_xof,method,sender_phone,transaction_reference,status,admin_note,created_at,reviewed_at" + extra).order("created_at", { ascending: false }).order("id"));
    let [p, e, pay] = await Promise.all([
      profQ(PROFILE_COLS + ",service"),
      fetchAll(() => sb.from("enrollments").select("user_id,exam_code,status,activated_at").order("user_id").order("exam_code")),
      payQ(",proof_path")
    ]);
    if (p.error && /service/i.test(p.error.message || "")) p = await profQ(PROFILE_COLS);
    if (pay.error && /proof_path/i.test(pay.error.message || "")) pay = await payQ("");
    const err = p.error || e.error || pay.error; if (err) throw err;
    const byId = new Map((p.data || []).map((x) => [x.id, x]));
    AD.people = { profiles: p.data || [], enr: e.data || [], pay: pay.data || [], byId };
    return AD.people;
  }

  async function adPayments(body) {
    const P = await loadPeople();
    const list = P.pay.filter((x) => AD.payFilter === "all" || x.status === AD.payFilter);
    const lab = { pending: "En attente", successful: "Payés", offered: "Offerts", rejected: "Refusés", all: "Tous" };
    const nPend = P.pay.filter((x) => x.status === "pending");
    const cash = P.pay.filter((x) => x.status === "successful").reduce((a, x) => a + Number(x.amount_xof || 0), 0);
    const month = new Date().toISOString().slice(0, 7);
    const cashMonth = P.pay.filter((x) => x.status === "successful" && String(x.reviewed_at || x.created_at).slice(0, 7) === month).reduce((a, x) => a + Number(x.amount_xof || 0), 0);
    body.innerHTML = `<div class="adpay-kpis">
        <div class="ak ak-warn"><span>⏳</span><b>${nPend.length}</b><small>À vérifier${nPend.some((x) => !x.proof_path) ? " · " + nPend.filter((x) => !x.proof_path).length + " sans capture" : ""}</small></div>
        <div class="ak ak-ok"><span>✅</span><b>${P.pay.filter((x) => x.status === "successful").length}</b><small>Payés · ${P.pay.filter((x) => x.status === "offered").length} offert(s)</small></div>
        <div class="ak ak-cash"><span>💰</span><b>${esc(fmtXof(cashMonth))}</b><small>Encaissé ce mois</small></div>
        <div class="ak ak-tot"><span>📈</span><b>${esc(fmtXof(cash))}</b><small>Encaissé au total</small></div></div>
      <div class="seg" style="max-width:760px;margin:14px 0">${Object.keys(lab).map((k) => `<button data-act="ad-payfilter" data-f="${k}" class="${AD.payFilter === k ? "on" : ""}">${lab[k]} (${k === "all" ? P.pay.length : P.pay.filter((x) => x.status === k).length})</button>`).join("")}</div>
      ${list.length ? `<div class="adpay-list">${list.map((x) => payCard(x, P)).join("")}</div>` : emptyBox("Aucun paiement dans cette catégorie.")}`;
    loadProofThumbs(body);
  }
  function payCard(x, P) {
    const u = P.byId.get(x.user_id) || {}, wave = x.method === "wave";
    const st = { pending: ["warn", "En attente"], successful: ["ok", "Payé"], offered: ["gift", "Offert"], rejected: ["bad", "Refusé"] }[x.status] || ["", x.status];
    const line = (k, v) => (v ? `<div><dt>${k}</dt><dd>${v}</dd></div>` : "");
    return `<article class="paycard st-${esc(x.status)} ${wave ? "m-wave" : "m-om"}">
      <header><span class="pay-av">${esc(initials(u))}</span><div class="pc-who"><b>${esc((u.first_name || "") + " " + (u.last_name || ""))}</b><small>${esc(phonePretty(u.phone))}${u.service ? " · " + esc(serviceLabel(u.service)) : ""}</small></div><span class="badge ${st[0]}">${esc(st[1]).toUpperCase()}</span></header>
      <div class="pc-body">
        <div class="pc-info">
          <div class="pc-amt">${esc(fmtXof(x.amount_xof))}</div>
          <div class="pc-chips"><span class="chip-m ${wave ? "wave" : "om"}">${wave ? "Wave" : "Orange Money"}</span><span class="chip-x">${esc(examName(x.exam_code))}</span></div>
          <dl>${line("Payeur", esc(phonePretty(x.sender_phone)))}${line("Réf. transaction", esc(x.transaction_reference || ""))}${line("Déclaré le", esc(fmtDate(x.created_at)))}${line("Traité le", x.reviewed_at ? esc(fmtDate(x.reviewed_at)) : "")}${line("Note", esc(x.admin_note || ""))}${line("Réf. LUKOS", `<span class="small">${esc(x.id)}</span>`)}</dl>
        </div>
        ${x.proof_path ? `<button class="pc-proof" data-act="ad-proof" data-proof="${esc(x.proof_path)}" aria-label="Agrandir la capture"><span class="pc-load">Chargement de la capture…</span></button>`
          : `<div class="pc-proof none"><span>📷</span><small>Pas de capture dans l'application${x.status === "pending" ? "<br>(vérifier WhatsApp)" : ""}</small></div>`}
      </div>
      <footer>${x.status === "pending" ? `<button class="btn btn-ok" data-act="ad-pay" data-id="${esc(x.id)}" data-d="approve">✓ Valider et activer</button><button class="btn btn-gift" data-act="ad-pay" data-id="${esc(x.id)}" data-d="offer">🎁 Offrir</button><button class="btn btn-bad" data-act="ad-pay" data-id="${esc(x.id)}" data-d="reject">✕ Refuser</button>` : ""}${x.status === "successful" ? `<button class="btn btn-ghost btn-sm" data-act="ad-paykind" data-id="${esc(x.id)}" data-k="offered">🎁 Marquer comme offert</button>` : ""}${x.status === "offered" ? `<button class="btn btn-ghost btn-sm" data-act="ad-paykind" data-id="${esc(x.id)}" data-k="paid">💰 Marquer comme payé</button>` : ""}${x.status === "successful" ? `<button class="btn btn-ghost btn-sm" data-act="ad-receipt" data-id="${esc(x.id)}">🧾 Reçu</button>` : ""}<a class="btn btn-ghost btn-sm" href="tel:${esc(u.phone || "")}">📞 Appeler</a></footer>
    </article>`;
  }
  const PROOF_CACHE = new Map();
  async function proofDataUrl(path) {
    if (PROOF_CACHE.has(path)) return PROOF_CACHE.get(path);
    const { data, error } = await sb.storage.from(PROOF_BUCKET).download(path);
    if (error || !data) throw error || new Error("Capture introuvable");
    const url = await new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.onerror = rej; fr.readAsDataURL(data); });
    PROOF_CACHE.set(path, url);
    return url;
  }
  async function loadProofThumbs(root) {
    const boxes = [...root.querySelectorAll(".pc-proof[data-proof]")];
    for (const b of boxes) {
      try { const url = await proofDataUrl(b.dataset.proof); b.innerHTML = `<img src="${url}" alt="Capture du paiement"><span class="pc-zoom">🔍 Agrandir</span>`; }
      catch (e) { b.innerHTML = `<span class="pc-load">Capture indisponible</span>`; }
    }
  }
  async function openProof(el) {
    let url;
    try { url = await proofDataUrl(el.dataset.proof); } catch (e) { return toast("Capture indisponible : " + errText(e), "err"); }
    const ov = document.createElement("div");
    ov.className = "proof-lightbox"; ov.setAttribute("role", "dialog"); ov.setAttribute("aria-label", "Capture du paiement");
    ov.innerHTML = `<img src="${url}" alt="Capture du paiement"><button class="btn btn-ghost" type="button">✕ Fermer</button>`;
    const close = () => { ov.remove(); document.removeEventListener("keydown", onKey); };
    const onKey = (e) => { if (e.key === "Escape") close(); };
    ov.addEventListener("click", close); document.addEventListener("keydown", onKey);
    document.body.appendChild(ov);
  }
  async function reviewPayment(id, decision) {
    let note = null;
    if (decision === "reject") { note = prompt("Motif du refus (visible par le candidat) :", "Paiement introuvable"); if (note === null) return; }
    else if (decision === "offer") { if (!confirm("Offrir ce parcours ?\nIl sera activé gratuitement et ne sera PAS compté dans l'encaissé.")) return; note = "Parcours offert"; }
    else if (!confirm("Valider ce paiement et activer le parcours du candidat ?")) return;
    const { error } = await sb.rpc("admin_review_payment", { p_payment: id, p_decision: decision, p_note: note });
    if (error) return toast(errText(error), "err");
    toast(decision === "approve" ? "Paiement validé, parcours activé." : decision === "offer" ? "Parcours offert et activé." : "Paiement refusé.", "ok");
    AD.people = null; route();
  }
  async function setPaymentKind(id, kind) {
    if (!confirm(kind === "offered" ? "Marquer ce paiement comme OFFERT ?\nLe parcours reste actif, mais le montant sort de l'encaissé." : "Marquer ce paiement comme PAYÉ ?\nLe montant sera compté dans l'encaissé.")) return;
    const { error } = await sb.rpc("admin_set_payment_kind", { p_payment: id, p_kind: kind });
    if (error) return toast(errText(error), "err");
    toast(kind === "offered" ? "Marqué comme offert : retiré de l'encaissé." : "Marqué comme payé.", "ok");
    AD.people = null; route();
  }
  function openReceipt(id) {
    const x = AD.people && AD.people.pay.find((p) => p.id === id); if (!x) return;
    const u = AD.people.byId.get(x.user_id) || {};
    const w = window.open("", "_blank", "width=720,height=860"); if (!w) return toast("Autorise les fenêtres pour imprimer le reçu.", "err");
    const line = (a, b) => `<div style="display:flex;justify-content:space-between;border-bottom:1px solid #e5eaf0;padding:10px 0"><b>${esc(a)}</b><span>${esc(b)}</span></div>`;
    w.document.write(`<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Reçu LUKOS-REVISION</title></head><body style="font-family:Arial;background:#f4f6fa;padding:24px;color:#14213a"><div style="max-width:620px;margin:auto;background:#fff;padding:28px;border-radius:16px"><h1 style="margin:0">LUKOS-REVISION</h1><p style="color:#5b6b82">Reçu de paiement</p>${line("Candidat", (u.first_name || "") + " " + (u.last_name || ""))}${line("Téléphone", u.phone || "—")}${line("Parcours", examName(x.exam_code))}${line("Mode", x.method === "wave" ? "Wave" : "Orange Money")}${line("Référence transaction", x.transaction_reference || "—")}${line("Référence LUKOS", x.id)}${line("Déclaré le", fmtDate(x.created_at))}${line("Validé le", fmtDate(x.reviewed_at))}<div style="display:flex;justify-content:space-between;padding:14px 0;font-size:22px;font-weight:900"><span>Montant</span><span>${esc(fmtXof(x.amount_xof))}</span></div><p style="text-align:center;color:#5b6b82;font-size:12px">${esc(C.AUTHOR || "")} • ${esc(C.CONTACT_DISPLAY || "")}</p></div></body></html>`);
    w.document.close(); setTimeout(() => { try { w.print(); } catch (e) { /* ignore */ } }, 300);
  }

  async function adPeople(body) {
    const P = AD.people || (await loadPeople());
    body.innerHTML = `<div class="seg" id="peopleSeg" style="max-width:720px;margin-bottom:12px"></div><div class="row" style="margin-bottom:12px"><input id="peopleSearch" placeholder="Rechercher par nom ou téléphone…" value="${esc(AD.peopleQ)}" style="flex:1;min-width:220px"><button class="btn btn-ghost" data-act="ad-reload-people">↻ Actualiser</button></div><div id="peopleList"></div>`;
    document.getElementById("peopleSearch").addEventListener("input", (e) => { AD.peopleQ = e.target.value; drawPeople(); });
    drawPeople(); void P;
  }
  function drawPeople() {
    const P = AD.people, out = document.getElementById("peopleList"); if (!out) return;
    const q = norm(AD.peopleQ).replace(/\s+/g, "");
    // catégorie de chaque compte : membre actif (paiement validé), paiement à vérifier, ou simple compte ouvert
    const cat = (u) => {
      if (P.enr.some((x) => x.user_id === u.id && x.status === "active")) return "actifs";
      if (P.pay.some((x) => x.user_id === u.id && x.status === "pending") || P.enr.some((x) => x.user_id === u.id && x.status === "pending")) return "attente";
      return "comptes";
    };
    const members = P.profiles.filter((u) => u.role !== "admin");
    const FL = { actifs: "✅ Membres actifs", attente: "⏳ Paiement à vérifier", comptes: "👤 Comptes sans paiement", tous: "Tous" };
    const seg = document.getElementById("peopleSeg");
    if (seg) seg.innerHTML = Object.keys(FL).map((k) => `<button data-act="ad-peoplefilter" data-f="${k}" class="${AD.peopleFilter === k ? "on" : ""}">${FL[k]} (${k === "tous" ? members.length : members.filter((u) => cat(u) === k).length})</button>`).join("");
    const rows = members.filter((u) => (AD.peopleFilter === "tous" || cat(u) === AD.peopleFilter) && (!q || norm(u.first_name + u.last_name + u.last_name + u.first_name + serviceLabel(u.service)).replace(/\s+/g, "").includes(q) || u.phone.replace(/\D/g, "").includes(q.replace(/\D/g, "") || "§")));
    const opts = { "": "Non inscrit", pending: "En attente", active: "Actif", suspended: "Suspendu", rejected: "Refusé" };
    const help = { actifs: "Comptes ayant au moins un parcours activé (paiement validé).", attente: "Comptes ayant déclaré un paiement qui n'a pas encore été vérifié.", comptes: "Comptes ouverts sans paiement validé ni paiement en attente. Le bouton 🎁 WhatsApp leur présente l'essai gratuit.", tous: "Tous les comptes membres." }[AD.peopleFilter] || "";
    out.innerHTML = `<p class="muted small">${rows.length} compte(s) · ${help}</p>` + (rows.slice(0, 200).map((u) => {
      const en = (c) => (P.enr.find((x) => x.user_id === u.id && x.exam_code === c) || {}).status || "";
      const c = cat(u), tag = c === "actifs" ? '<span class="badge ok">ACTIF</span>' : c === "attente" ? '<span class="badge warn">PAIEMENT À VÉRIFIER</span>' : '<span class="badge">SANS PAIEMENT</span>';
      return `<div class="card person" style="margin-bottom:10px"><div class="row between"><div><b>${esc(u.first_name + " " + u.last_name)}</b> ${tag} ${u.is_blocked ? '<span class="badge bad">BLOQUÉ</span>' : ""}<div class="small muted">${esc(phonePretty(u.phone))}${u.service ? " · <b>" + esc(serviceLabel(u.service)) + "</b>" : ""} · inscrit le ${esc(fmtDate(u.created_at))}</div></div><div class="row">${c === "comptes" ? `<a class="btn btn-ok btn-sm" target="_blank" rel="noopener" href="${esc(waTrialInvite(u))}" title="Inviter à l'essai gratuit sur WhatsApp">🎁 WhatsApp</a>` : ""}<a class="btn btn-ghost btn-sm" href="tel:${esc(u.phone)}">📞</a><button class="btn btn-ghost btn-sm" data-act="ad-block" data-id="${esc(u.id)}" data-v="${u.is_blocked ? "0" : "1"}">${u.is_blocked ? "Débloquer" : "Bloquer"}</button><button class="btn btn-bad btn-sm" data-act="ad-del" data-id="${esc(u.id)}">Supprimer</button></div></div>
        <div class="exams-line">${S.exams.map((e) => `<label class="small" style="margin:0;display:flex;align-items:center;gap:6px">${esc(e.name)} <select data-act="ad-enr" data-id="${esc(u.id)}" data-exam="${esc(e.code)}">${Object.keys(opts).map((k) => `<option value="${k}" ${en(e.code) === k ? "selected" : ""} ${k === "" ? "disabled" : ""}>${opts[k]}</option>`).join("")}</select></label>`).join("")}</div></div>`;
    }).join("") || emptyBox("Aucun compte dans cette catégorie."));
  }
  function waTrialInvite(u) {
    const t = `Bonjour ${u.first_name || ""}, ici LUKOS-REVISION 👋\nNouveau : tu peux maintenant ESSAYER GRATUITEMENT chaque parcours (DAP, DQEG, CAT-1/CAT-2, BNSP, Police) avant de payer, exactement comme il s'affichera après activation : fiches, quiz, examen blanc et Julien – IA.\nOuvre l'application et touche un parcours marqué « 🎁 ESSAI GRATUIT ».\nLien : ${location.origin + location.pathname}`;
    return "https://wa.me/" + digits(u.phone).replace(/^(?!221)/, "221") + "?text=" + encodeURIComponent(t);
  }
  async function setEnrollment(el) {
    const { id, exam } = el.dataset, v = el.value;
    if (!confirm(`Passer ce candidat à « ${el.options[el.selectedIndex].text} » pour ${examName(exam)} ?`)) { drawPeople(); return; }
    const { error } = await sb.rpc("admin_set_enrollment", { p_user: id, p_exam: exam, p_status: v });
    if (error) { toast(errText(error), "err"); drawPeople(); return; }
    toast("Statut mis à jour.", "ok"); await loadPeople(); drawPeople();
  }

  /* ----- Comptes expirés : sans parcours activé après le délai de 15 jours ----- */
  const EXP_ST = { expired: ["bad", "DÉLAI DÉPASSÉ"], reminder: ["warn", "RAPPEL EN COURS"], reminder_expired: ["bad", "RAPPEL EXPIRÉ"] };
  const isoDay = (ms) => new Date(ms).toISOString().slice(0, 10);
  async function adExpired(body) {
    refreshBadges(true);
    const { data, error } = await sb.rpc("lk_admin_expired_accounts");
    if (error) {
      if (/lk_admin_expired_accounts|does not exist|schema cache/i.test(error.message || "")) { body.innerHTML = emptyBox("Le script comptes_expires.sql n'est pas encore installé dans Supabase."); return; }
      throw error;
    }
    AD.exp = data || [];
    const min = isoDay(Date.now() + 86400000);
    if (!AD.expDate || AD.expDate < min) AD.expDate = isoDay(Date.now() + 3 * 86400000);
    body.innerHTML = `<div class="card" style="margin-bottom:12px"><p class="small muted" style="margin-top:0">Candidats sans parcours activé 15 jours après leur inscription (pour les comptes créés avant le lancement, le délai part du 17/11/2026). Aucun compte n'est supprimé sans ton action.</p>
      <div class="row"><label for="expDate" style="margin:0">Date limite du rappel</label><input type="date" id="expDate" value="${esc(AD.expDate)}" min="${min}" style="width:auto">
        <button class="btn btn-primary btn-sm" data-act="ad-exp-remind-sel">📢 Rappel aux comptes cochés</button>
        <button class="btn btn-bad btn-sm" data-act="ad-exp-del-sel">🗑 Supprimer les comptes cochés</button>
        <button class="btn btn-ghost btn-sm" data-act="ad-exp-reload">↻ Actualiser</button></div></div>
      <div class="seg" id="expSeg" style="max-width:760px;margin-bottom:12px"></div>
      <label class="check" style="margin-bottom:10px"><input type="checkbox" id="expAll" data-act="ad-exp-all"> Tout cocher (liste affichée)</label>
      <div id="expList"></div>`;
    document.getElementById("expDate").addEventListener("change", (e) => { AD.expDate = e.target.value; });
    drawExpired();
  }
  function drawExpired() {
    const out = document.getElementById("expList"); if (!out || !AD.exp) return;
    const FL = { tous: "Tous", expired: "Délai dépassé", reminder: "Rappel en cours", reminder_expired: "Rappel expiré" };
    const seg = document.getElementById("expSeg");
    if (seg) seg.innerHTML = Object.keys(FL).map((k) => `<button data-act="ad-expfilter" data-f="${k}" class="${AD.expFilter === k ? "on" : ""}">${FL[k]} (${k === "tous" ? AD.exp.length : AD.exp.filter((u) => u.state === k).length})</button>`).join("");
    const all = document.getElementById("expAll"); if (all) all.checked = false;
    const rows = AD.exp.filter((u) => AD.expFilter === "tous" || u.state === AD.expFilter);
    out.innerHTML = rows.length ? rows.map((u) => {
      const st = EXP_ST[u.state] || ["", String(u.state || "").toUpperCase()], locked = u.state === "reminder";
      return `<div class="card person" style="margin-bottom:10px"><div class="row between">
        <label class="check" style="margin:0;align-items:flex-start"><input type="checkbox" class="exp-chk" value="${esc(u.user_id)}"><span>
          <b>${esc((u.first_name || "") + " " + (u.last_name || ""))}</b> <span class="badge ${st[0]}">${st[1]}</span>${u.pending_payment ? ' <span class="badge warn">⏳ PAIEMENT À VÉRIFIER</span>' : ""}
          <span class="small muted" style="display:block">${esc(phonePretty(u.phone))}${u.service ? " · <b>" + esc(serviceLabel(u.service)) + "</b>" : ""} · inscrit le ${esc(fmtDate(u.created_at))} (il y a ${Number(u.days_since_signup) || 0} j)</span>
          <span class="small" style="display:block">${u.state === "expired" ? "Délai terminé le " : "Date limite du rappel : "}<b>${esc(fmtDay(u.deadline))}</b>${u.reminder_sent_at ? " · rappel envoyé le " + esc(fmtDate(u.reminder_sent_at)) : ""}</span></span></label>
        <div class="row"><a class="btn btn-ghost btn-sm" target="_blank" rel="noopener noreferrer" href="${esc(waRemind(u))}">💬 WhatsApp</a><button class="btn btn-soft btn-sm" data-act="ad-exp-remind" data-id="${esc(u.user_id)}">📢 Rappel</button><button class="btn btn-bad btn-sm" data-act="ad-exp-del" data-id="${esc(u.user_id)}" ${locked ? 'disabled title="Rappel en cours : attends la date limite"' : ""}>Supprimer</button></div>
      </div></div>`;
    }).join("") : emptyBox(AD.exp.length ? "Aucun compte dans cette catégorie." : "Aucun compte expiré pour le moment ✓");
  }
  function waRemind(u, day) {
    const d = day || (u.state !== "expired" ? fmtDay(u.deadline) : "");
    const open = S.exams.filter((e) => e.is_open), price = open.length ? Math.min(...open.map((e) => Number(e.price_xof) || 0)) : 2000;
    const t = `Bonjour ${u.first_name || ""}, ici LUKOS-REVISION.\nTon compte a été créé le ${new Date(u.created_at).toLocaleDateString("fr-FR")}, mais aucun parcours n'est encore activé.\n` +
      (d ? `Active un parcours (${fmtXof(price)}) avant le ${d}, sinon ton compte sera supprimé.` : `Ton délai d'activation est dépassé : active un parcours (${fmtXof(price)}) dès maintenant pour conserver ton compte.`) +
      `\nLien de l'application : ${location.origin + location.pathname}`;
    return "https://wa.me/" + digits(u.phone) + "?text=" + encodeURIComponent(t);
  }
  const expChecked = () => [...document.querySelectorAll(".exp-chk:checked")].map((c) => c.value);
  async function expReload() { const body = document.getElementById("adminBody"); if (body) await adExpired(body); }
  async function expRemind(ids, single) {
    const inp = document.getElementById("expDate"), v = inp && inp.value;
    if (!ids.length) return toast("Coche au moins un compte.", "err");
    if (!v) return toast("Choisis d'abord la date limite du rappel.", "err");
    AD.expDate = v;
    const day = new Date(v + "T12:00:00").toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
    if (!confirm(`Envoyer un rappel à ${ids.length} compte(s) avec la date limite du ${day} ?\nLe candidat le verra dans l'application.`)) return;
    let w = null;
    if (single) { try { w = window.open("", "_blank"); } catch (e) { w = null; } }
    const { data, error } = await sb.rpc("lk_admin_send_reminder", { p_users: ids, p_deadline: v });
    if (error) { if (w) w.close(); return toast(errText(error), "err"); }
    const u = single && AD.exp.find((x) => x.user_id === ids[0]);
    if (w && u) w.location.href = waRemind(u, day); else if (w) w.close();
    toast(`Rappel enregistré pour ${data} compte(s).${single ? "" : " Envoie maintenant le message WhatsApp à chacun avec le bouton 💬."}`, "ok");
    await expReload();
  }
  async function expDelete(ids) {
    if (!ids.length) return toast("Coche au moins un compte.", "err");
    const info = (id) => AD.exp.find((x) => x.user_id === id) || {};
    const lock = ids.filter((id) => info(id).state === "reminder").length, pend = ids.filter((id) => info(id).pending_payment).length;
    if (lock === ids.length) return toast("Ces comptes ont un rappel en cours : attends la date limite.", "err");
    if (!confirm(`SUPPRESSION DÉFINITIVE de ${ids.length - lock} compte(s), avec leurs paiements et leur progression.` + (pend ? `\n⚠️ ${pend} compte(s) ont un paiement à vérifier.` : "") + (lock ? `\n${lock} compte(s) avec un rappel en cours seront conservés.` : "") + "\nContinuer ?")) return;
    const { data, error } = await sb.rpc("lk_admin_delete_accounts", { p_users: ids });
    if (error) return toast(errText(error), "err");
    toast(`${data} compte(s) supprimé(s).`, "ok"); AD.people = null;
    await expReload();
  }

  async function adContent(body) {
    const code = AD.contentExam;
    const d = await loadExamData(code, true);
    body.innerHTML = `<div class="row" style="margin-bottom:14px"><label style="margin:0">Parcours</label><select id="contentExam" style="width:auto">${S.exams.map((e) => `<option value="${e.code}" ${e.code === code ? "selected" : ""}>${esc(e.name)}</option>`).join("")}</select><span class="muted small">${d.all.length} questions · ${d.allSubjects.length} matières</span></div>
      <div class="grid-2">
        <div class="card"><h3>📥 Importer des questions</h3><p class="small muted">Fichier <b>JSON</b> (liste de {"subject","question","answer"}) ou <b>CSV</b> (colonnes : matière ; question ; réponse).</p>
          <input type="file" id="importFile" accept=".json,.csv,.txt,application/json,text/csv"><label class="check"><input type="checkbox" id="importReplace"> Remplacer toutes les questions actuelles de ce parcours</label>
          <div id="importInfo" class="hint"></div><button class="btn btn-primary" data-act="ad-import" style="margin-top:10px">Importer</button></div>
        <div class="card"><h3>➕ Ajouter / modifier une question</h3><form id="qForm"><input type="hidden" id="qId">
          <label for="qSubj">Matière</label><input id="qSubj" list="subjList" required><datalist id="subjList">${d.allSubjects.map((s) => `<option value="${esc(s.name)}">`).join("")}</datalist>
          <label for="qQ">Question</label><textarea id="qQ" required style="min-height:70px"></textarea>
          <label for="qA">Réponse (une ligne commençant par « • » = puce)</label><textarea id="qA" required></textarea>
          <label class="check"><input type="checkbox" id="qActive" checked> Publiée</label>
          <div class="row" style="margin-top:10px"><button class="btn btn-dark">Enregistrer</button><button type="button" class="btn btn-ghost" data-act="ad-qreset">Vider</button></div></form></div></div>
      <div class="card" style="margin-top:14px"><h3>📚 Matières</h3>${d.allSubjects.map((s) => `<div class="row between" style="padding:6px 0;border-bottom:1px solid var(--line)"><span>${esc(s.name)} <span class="muted small">(${(d.all.filter((q) => q.subject_id === s.id)).length})</span></span><button class="btn btn-ghost btn-sm" data-act="ad-rename" data-id="${s.id}" data-name="${esc(s.name)}">Renommer</button></div>`).join("") || '<p class="muted">Aucune matière.</p>'}</div>
      <div class="card" style="margin-top:14px"><h3>❓ Questions</h3><input id="qSearch" placeholder="Rechercher une question ou une réponse…" value="${esc(AD.contentQ)}"><div id="qList" style="margin-top:12px;display:grid;gap:10px"></div></div>`;
    document.getElementById("contentExam").addEventListener("change", (e) => { AD.contentExam = e.target.value; route(); });
    document.getElementById("qSearch").addEventListener("input", (e) => { AD.contentQ = e.target.value; drawAdminQuestions(); });
    document.getElementById("importFile").addEventListener("change", readImportFile);
    drawAdminQuestions();
  }
  function drawAdminQuestions() {
    const d = S.data[AD.contentExam], out = document.getElementById("qList"); if (!d || !out) return;
    const q = norm(AD.contentQ);
    const sname = (id) => (d.allSubjects.find((s) => s.id === id) || {}).name || "";
    const rows = d.all.filter((x) => !q || norm(x.question + " " + x.answer + " " + sname(x.subject_id)).includes(q)).slice(0, 60);
    out.innerHTML = rows.map((x) => `<div class="qadmin"><div class="row between"><span class="badge acc">${esc(sname(x.subject_id))}</span>${x.is_active ? "" : '<span class="badge warn">NON PUBLIÉE</span>'}</div><p style="margin:8px 0 4px"><b>${esc(x.question)}</b></p><div class="a">${esc(x.answer)}</div><div class="row" style="margin-top:8px"><button class="btn btn-soft btn-sm" data-act="ad-qedit" data-id="${x.id}">Modifier</button><button class="btn btn-bad btn-sm" data-act="ad-qdel" data-id="${x.id}">Supprimer</button></div></div>`).join("") + (rows.length === 60 ? '<p class="muted small">60 premiers résultats — affine ta recherche.</p>' : "") || '<p class="muted">Aucune question.</p>';
  }
  function editQuestion(id) {
    const d = S.data[AD.contentExam], x = d.all.find((q) => String(q.id) === String(id)); if (!x) return;
    document.getElementById("qId").value = x.id;
    document.getElementById("qSubj").value = (d.allSubjects.find((s) => s.id === x.subject_id) || {}).name || "";
    document.getElementById("qQ").value = x.question; document.getElementById("qA").value = x.answer;
    document.getElementById("qActive").checked = !!x.is_active;
    document.getElementById("qForm").scrollIntoView({ behavior: "smooth", block: "center" });
  }
  async function saveQuestion(ev) {
    ev.preventDefault();
    const id = document.getElementById("qId").value;
    const payload = { p_id: id ? Number(id) : null, p_exam: AD.contentExam, p_subject: document.getElementById("qSubj").value.trim(), p_question: document.getElementById("qQ").value.trim(), p_answer: document.getElementById("qA").value.trim(), p_active: document.getElementById("qActive").checked };
    if (payload.p_subject.length < 2 || payload.p_question.length < 3 || !payload.p_answer) return toast("Matière, question et réponse sont obligatoires.", "err");
    const { error } = await sb.rpc("admin_save_question", payload);
    if (error) return toast(errText(error), "err");
    toast(id ? "Question modifiée." : "Question ajoutée.", "ok"); delete S.data[AD.contentExam]; route();
  }
  async function deleteQuestion(id) {
    if (!confirm("Supprimer définitivement cette question ?")) return;
    const { error } = await sb.rpc("admin_delete_question", { p_id: Number(id) });
    if (error) return toast(errText(error), "err");
    toast("Question supprimée.", "ok"); delete S.data[AD.contentExam]; route();
  }
  function parseCsv(text) {
    const first = text.split(/\r?\n/)[0] || ""; const sep = (first.match(/;/g) || []).length >= (first.match(/,/g) || []).length ? ";" : ",";
    const rows = []; let row = [], cell = "", q = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (q) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
      else if (c === '"') q = true; else if (c === sep) { row.push(cell); cell = ""; } else if (c === "\n") { row.push(cell); rows.push(row); row = []; cell = ""; } else if (c !== "\r") cell += c;
    }
    if (cell || row.length) { row.push(cell); rows.push(row); }
    if (rows.length && /mati|subject/i.test(rows[0][0] || "")) rows.shift();
    return rows.filter((r) => r.length >= 3).map((r) => ({ subject: r[0].trim(), question: r[1].trim(), answer: r.slice(2).join(sep).trim() }));
  }
  async function readImportFile(ev) {
    const f = ev.target.files[0], info = document.getElementById("importInfo"); AD.importRows = null;
    if (!f) return;
    if (f.size > 15 * 1024 * 1024) { info.textContent = "Fichier trop lourd (15 Mo maximum)."; return; }
    const text = await f.text();
    try {
      let rows = /\.json$/i.test(f.name) || /^\s*[[{]/.test(text) ? JSON.parse(text) : parseCsv(text);
      if (!Array.isArray(rows)) rows = rows.questions || [];
      rows = rows.map((r) => ({ subject: String(r.subject || r.matiere || r["matière"] || "").trim(), question: String(r.question || "").trim(), answer: String(r.answer || r.reponse || r["réponse"] || "").trim() })).filter((r) => r.subject && r.question && r.answer);
      if (!rows.length) throw new Error("aucune ligne valide");
      AD.importRows = rows;
      const subs = new Set(rows.map((r) => r.subject.toUpperCase()));
      info.textContent = `✓ ${rows.length} questions prêtes à importer dans ${subs.size} matière(s).`;
    } catch (e) { info.textContent = "Fichier illisible : " + e.message; }
  }
  async function runImport() {
    const rows = AD.importRows; if (!rows) return toast("Choisis d'abord un fichier valide.", "err");
    const replace = document.getElementById("importReplace").checked;
    if (!confirm(`Importer ${rows.length} questions dans ${examName(AD.contentExam)}${replace ? " en REMPLAÇANT toutes les questions actuelles" : ""} ?`)) return;
    const info = document.getElementById("importInfo"); let done = 0;
    try {
      for (let i = 0; i < rows.length; i += 800) {
        const { data, error } = await sb.rpc("admin_import_questions", { p_exam: AD.contentExam, p_rows: rows.slice(i, i + 800), p_replace: replace && i === 0 });
        if (error) throw error; done += data; info.textContent = `Import en cours… ${done} / ${rows.length}`;
      }
      toast(`${done} questions importées.`, "ok"); AD.importRows = null; delete S.data[AD.contentExam]; route();
    } catch (e) { toast("Import interrompu après " + done + " questions : " + errText(e), "err"); }
  }

  async function adDocs(body) {
    const lists = await Promise.all(S.exams.map((e) => sb.storage.from("lukos-docs").list(e.code, { limit: 1000 })));
    const lerr = lists.find((l) => l && l.error);
    body.innerHTML = (lerr ? `<div class="feedback bad" style="margin-bottom:14px">Stockage indisponible : ${esc(storageErr(lerr.error))}</div>` : "") + `<div class="card" style="margin-bottom:14px"><h3>Publier un document PDF</h3><div class="row"><select id="docExam" style="width:auto">${S.exams.map((e) => `<option value="${e.code}">${esc(e.name)}</option>`).join("")}</select><input type="file" id="docFile" accept="application/pdf,.pdf" style="flex:1;min-width:200px"><button class="btn btn-primary" data-act="ad-docup">Publier</button></div><div class="msg" id="docMsg"></div><p class="hint">PDF uniquement, 25 Mo maximum. Seuls les candidats actifs du parcours peuvent l'ouvrir.</p></div>
      <div class="grid">${S.exams.map((e, i) => { const files = ((lists[i] && lists[i].data) || []).filter((f) => /\.pdf$/i.test(f.name)); return `<div class="card exam-${e.code}"><h3>${esc(e.name)}</h3>${files.map((f) => `<div class="row between" style="padding:6px 0;border-bottom:1px solid var(--line)"><span class="small">📄 ${esc(f.name)}</span><span class="row"><button class="btn btn-ghost btn-sm" data-act="open-doc" data-path="${esc(e.code + "/" + f.name)}">Ouvrir</button><button class="btn btn-bad btn-sm" data-act="ad-docdel" data-path="${esc(e.code + "/" + f.name)}">✕</button></span></div>`).join("") || '<p class="muted small">Aucun document.</p>'}</div>`; }).join("")}</div>`;
  }
  async function uploadDoc() {
    const exam = document.getElementById("docExam").value, input = document.getElementById("docFile"), f = input.files[0];
    const msg = document.getElementById("docMsg") || { set textContent(v) { toast(v, "err"); }, className: "" };
    const fail = (t) => { msg.className = "msg err"; msg.textContent = t; if (!document.getElementById("docMsg")) toast(t, "err"); };
    if (!f) return fail("Choisis d'abord un fichier PDF.");
    if (f.type !== "application/pdf" && !/\.pdf$/i.test(f.name)) return fail("Le fichier doit être un PDF.");
    if (f.size > 25 * 1024 * 1024) return fail("PDF trop lourd (25 Mo maximum).");
    const safe = f.name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^A-Za-z0-9._-]+/g, "_").replace(/_+/g, "_").slice(0, 100) || "document.pdf";
    msg.className = "msg"; msg.textContent = "Envoi du document en cours…";
    const btn = document.querySelector('[data-act="ad-docup"]'); if (btn) btn.disabled = true;
    try {
      const { error } = await sb.storage.from("lukos-docs").upload(exam + "/" + (/\.pdf$/i.test(safe) ? safe : safe + ".pdf"), f, { upsert: true, contentType: "application/pdf", cacheControl: "3600" });
      if (error) return fail("Publication impossible : " + storageErr(error));
      toast("Document publié pour " + examName(exam) + ".", "ok"); route();
    } catch (e) { fail("Publication impossible : " + storageErr(e)); }
    finally { if (btn) btn.disabled = false; }
  }
  async function deleteDoc(path) {
    if (!confirm("Supprimer définitivement « " + path + " » ?")) return;
    const { error } = await sb.storage.from("lukos-docs").remove([path]);
    if (error) return toast("Suppression impossible : " + storageErr(error), "err");
    toast("Document supprimé.", "ok"); route();
  }

  async function adExams(body) {
    await loadExams();
    body.innerHTML = `<div class="grid">${S.exams.map((e) => `<form class="card exam-${e.code}" data-exam-form="${e.code}"><h3>${esc(e.name)}</h3><p class="small muted">${esc(e.full_name)}</p><label>Prix (FCFA)</label><input type="number" min="0" max="1000000" step="100" name="price" value="${e.price_xof}"><label class="check"><input type="checkbox" name="open" ${e.is_open ? "checked" : ""}> Inscriptions ouvertes</label><button class="btn btn-dark" style="margin-top:12px">Enregistrer</button></form>`).join("")}</div>`;
  }
  async function saveExam(form) {
    const code = form.dataset.examForm, price = Math.round(Number(form.price.value));
    if (!(price >= 0 && price <= 1000000)) return toast("Prix invalide.", "err");
    const { error } = await sb.rpc("admin_update_exam", { p_code: code, p_price: price, p_is_open: form.open.checked });
    if (error) return toast(errText(error), "err");
    toast("Parcours mis à jour.", "ok"); await loadExams(); route();
  }

  /* ----- Suggestions reçues ----- */
  async function adSuggestions(body) {
    refreshBadges(true);
    const { data, error } = await sb.from("suggestions").select("id,user_id,first_name,last_name,phone,service,message,created_at,is_read").order("created_at", { ascending: false }).limit(500);
    if (error) { body.innerHTML = `<div class="card"><p class="msg err">${/suggestions/i.test(error.message || "") ? "La table des suggestions n'existe pas encore : exécute le script 12_suggestions.sql dans Supabase." : esc(errText(error))}</p></div>`; return; }
    const f = AD.sugF || "toutes", all = data || [], unread = all.filter((x) => !x.is_read).length;
    const rows = f === "nonlues" ? all.filter((x) => !x.is_read) : all;
    const wa = (x) => "https://wa.me/" + digits(x.phone) + "?text=" + encodeURIComponent(`Bonjour ${x.first_name || ""}, ici LUKOS-REVISION. Merci pour ta suggestion du ${new Date(x.created_at).toLocaleDateString("fr-FR")} :\n« ${trunc(String(x.message || ""), 400)} »\n`);
    body.innerHTML = `<div class="card" style="margin-bottom:12px"><div class="row between"><p style="margin:0"><b>${all.length}</b> suggestion(s) reçue(s) · <b>${unread}</b> non lue(s)</p>
        <div class="row"><button class="btn btn-sm ${f === "toutes" ? "btn-primary" : "btn-ghost"}" data-act="sug-f" data-f="toutes">Toutes</button><button class="btn btn-sm ${f === "nonlues" ? "btn-primary" : "btn-ghost"}" data-act="sug-f" data-f="nonlues">Non lues</button></div></div></div>
      ${rows.length ? rows.map((x) => `<div class="card sug-adm ${x.is_read ? "" : "unread"}">
        <div class="row between"><div><b>${esc((x.first_name || "") + " " + (x.last_name || ""))}</b>${x.is_read ? "" : ` <span class="badge warn">NOUVELLE</span>`}
          <div class="small muted">📞 ${esc(phonePretty(x.phone))}${x.service ? " · " + esc(serviceLabel(x.service)) : ""} · envoyée le ${esc(fmtDate(x.created_at))}${x.user_id ? "" : " · compte supprimé"}</div></div></div>
        <p class="sug-msg">${esc(x.message)}</p>
        <div class="row"><a class="btn btn-sm btn-ghost" href="${wa(x)}" target="_blank" rel="noopener">💬 Répondre sur WhatsApp</a>
          ${x.is_read ? "" : `<button class="btn btn-sm btn-primary" data-act="sug-read" data-id="${x.id}">✓ Marquer comme lue</button>`}
          <button class="btn btn-sm btn-bad" data-act="sug-del" data-id="${x.id}">Supprimer</button></div></div>`).join("")
        : `<div class="card center"><p class="muted" style="margin:0">${f === "nonlues" ? "Aucune suggestion non lue." : "Aucune suggestion reçue pour l'instant."}</p></div>`}`;
  }
  async function sugAdmin(act, id) {
    const q = act === "sug-read" ? sb.from("suggestions").update({ is_read: true, read_at: new Date().toISOString() }).eq("id", id) : sb.from("suggestions").delete().eq("id", id);
    const { error } = await q; if (error) throw error;
    toast(act === "sug-read" ? "Suggestion marquée comme lue." : "Suggestion supprimée.", "ok");
    const body = document.getElementById("adminBody"); if (body) await adSuggestions(body);
  }

  async function adLog(body) {
    const { data, error } = await sb.from("audit_log").select("id,actor,action,target,details,created_at").order("id", { ascending: false }).limit(200);
    if (error) throw error;
    const P = AD.people || (await loadPeople().catch(() => null));
    const who = (id) => { const u = P && P.byId.get(id); return u ? u.first_name + " " + u.last_name : "—"; };
    body.innerHTML = `<div class="card"><div class="table-wrap"><table class="t"><tr><th>Date</th><th>Par</th><th>Action</th><th>Détails</th></tr>${(data || []).map((x) => `<tr><td>${esc(fmtDate(x.created_at))}</td><td>${esc(who(x.actor))}</td><td><b>${esc(x.action)}</b></td><td class="small muted">${esc(JSON.stringify(x.details))}</td></tr>`).join("") || '<tr><td colspan="4" class="muted">Aucune action enregistrée.</td></tr>'}</table></div></div>`;
  }

  /* ================================================================== */
  /* OUTILS D'APPRENTISSAGE ET D'ASSISTANCE                              */
  /*  1. Signaler une erreur      2. Mot de passe oublié (sans e-mail)    */
  /*  3. Questions à revoir       4. Objectif du jour / compte à rebours  */
  /*  5. Mode écoute              6. Limite d'appareils par compte        */
  /* ================================================================== */
  const LS = {
    k: (n) => "lk:" + n + ":" + ((S.session && S.session.user && S.session.user.id) || "anon"),
    get(n, d) { try { const v = localStorage.getItem(LS.k(n)); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
    set(n, v) { try { localStorage.setItem(LS.k(n), JSON.stringify(v)); } catch (e) { /* stockage plein ou indisponible */ } }
  };
  const today = () => { const d = new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };

  /* ----- 3. Questions à revoir (répétition espacée, 5 boîtes) ----- */
  const SRS_DAYS = [0, 1, 3, 7, 14];       // délai avant de revoir, selon la boîte
  const srsAll = () => LS.get("srs", {});
  function srsAdd(exam, q) {
    if (!q || q.id == null) return;
    const s = srsAll(), x = s[q.id] || { e: exam, b: 0, n: 0 };
    x.b = 0; x.n = (x.n || 0) + 1; x.due = Date.now() + 10 * 60 * 1000; x.e = exam;   // revue dans 10 min
    s[q.id] = x; LS.set("srs", s);
  }
  function srsRemove(id) { const s = srsAll(); delete s[id]; LS.set("srs", s); }
  function srsHas(id) { return !!srsAll()[id]; }
  function srsAnswer(id, ok) {
    const s = srsAll(), x = s[id]; if (!x) return;
    if (ok) { if (x.b >= SRS_DAYS.length - 1) { delete s[id]; LS.set("srs", s); return "mastered"; } x.b++; x.due = Date.now() + SRS_DAYS[x.b] * 86400000; }
    else { x.b = 0; x.n = (x.n || 0) + 1; x.due = Date.now() + 10 * 60 * 1000; }
    s[id] = x; LS.set("srs", s);
  }
  function srsStats(exam) {
    const s = srsAll(), now = Date.now(); let total = 0, due = 0;
    Object.values(s).forEach((x) => { if (x.e === exam) { total++; if (x.due <= now) due++; } });
    return { total, due };
  }

  /* ----- 4. Activité, série, objectif et date d'examen ----- */
  function trackActivity(n) {
    const a = LS.get("act", {}), t = today();
    a[t] = (a[t] || 0) + (n || 1);
    const keys = Object.keys(a).sort(); while (keys.length > 90) delete a[keys.shift()];
    LS.set("act", a);
  }
  function streak() {
    const a = LS.get("act", {}); let n = 0; const d = new Date();
    if (!a[today()]) d.setDate(d.getDate() - 1);            // la série n'est pas perdue avant la fin de la journée
    for (;;) { const k = d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); if (!a[k]) break; n++; d.setDate(d.getDate() - 1); }
    return n;
  }
  const goalCfg = () => LS.get("goal", { daily: 30, dates: {} });
  function goalCard(exam) {
    const g = goalCfg(), done = (LS.get("act", {})[today()] || 0), pct = Math.min(100, Math.round(done / g.daily * 100)), st = streak();
    const date = g.dates[exam.code];
    let jx = "";
    if (date) { const dd = Math.ceil((new Date(date + "T00:00:00") - new Date(today() + "T00:00:00")) / 86400000); jx = dd > 0 ? `<b>J-${dd}</b><small>avant l'examen</small>` : dd === 0 ? `<b>C'est le jour J</b><small>Bonne chance !</small>` : `<b>Examen passé</b><small>Change la date</small>`; }
    return `<div class="card goal-card"><div class="goal-row">
        <div class="goal-cell">${jx || `<b>📅</b><small>Date d'examen non définie</small>`}</div>
        <div class="goal-cell"><b>${done}/${g.daily}</b><small>questions aujourd'hui</small></div>
        <div class="goal-cell"><b>🔥 ${st}</b><small>jour${st > 1 ? "s" : ""} d'affilée</small></div></div>
      <div class="bar goal-bar"><i style="width:${pct}%"></i></div>
      <div class="row between" style="margin-top:8px"><span class="small muted">${pct >= 100 ? "🎉 Objectif du jour atteint !" : "Objectif du jour : " + g.daily + " questions (fiches, quiz, révision)"}</span><button class="btn btn-ghost btn-sm" data-act="goal-edit" data-exam="${exam.code}">Régler</button></div>
      <form id="goalForm" class="goal-form" hidden><label for="gDate">Date de mon examen ${esc(exam.name)}</label><input id="gDate" type="date" value="${esc(date || "")}">
        <label for="gDaily">Mon objectif quotidien</label><select id="gDaily">${[10, 20, 30, 50, 80, 100].map((n) => `<option value="${n}" ${n === g.daily ? "selected" : ""}>${n} questions par jour</option>`).join("")}</select>
        <button class="btn btn-primary btn-block" style="margin-top:12px">Enregistrer</button></form></div>`;
  }
  function saveGoal(ev) {
    ev.preventDefault();
    const code = parts()[1], g = goalCfg();
    g.daily = Number(document.getElementById("gDaily").value) || 30;
    const v = document.getElementById("gDate").value; if (v) g.dates[code] = v; else delete g.dates[code];
    LS.set("goal", g); toast("Objectif enregistré.", "ok"); route();
  }
  function reviewBanner(exam) {
    const s = srsStats(exam.code);
    return `<a class="ex-banner rv-banner" href="#/p/${exam.code}/revoir"><span class="ex-ico" aria-hidden="true">🔁</span><span><b>Mes questions à revoir${s.total ? ` · ${s.due} à revoir maintenant` : ""}</b><small>${s.total ? s.total + " question" + (s.total > 1 ? "s" : "") + " en cours de mémorisation" : "Les questions ratées aux quiz et à l'examen blanc viendront ici automatiquement"}</small></span><span class="ex-go" aria-hidden="true">${icon("next", 22)}</span></a>`;
  }
  function renderReview(exam, d) {
    const s = srsAll(), now = Date.now();
    const byId = new Map(d.questions.map((q) => [String(q.id), q]));
    const mine = Object.entries(s).filter(([id, x]) => x.e === exam.code && byId.has(String(id)));
    if (!S.rv || S.rv.exam !== exam.code) {
      const due = shuffle(mine.filter(([, x]) => x.due <= now).map(([id]) => byId.get(String(id))));
      S.rv = { exam: exam.code, list: due, i: 0, show: false, ok: 0, mastered: 0 };
    }
    const r = S.rv, q = r.list[r.i];
    const boxes = [0, 1, 2, 3, 4].map((b) => mine.filter(([, x]) => x.b === b).length);
    const head = hero(exam, "Mes questions à revoir", mine.length + " question" + (mine.length > 1 ? "s" : "") + " en cours de mémorisation", "À revoir");
    if (!q) {
      const next = mine.filter(([, x]) => x.due > now).sort((a, b) => a[1].due - b[1].due)[0];
      app.innerHTML = head + `<div class="study stack"><div class="card center">
        <div style="font-size:2.6rem">${r.list.length ? "🎉" : "✅"}</div>
        <h2>${r.list.length ? "Séance terminée !" : mine.length ? "Rien à revoir pour le moment" : "Ta liste est vide"}</h2>
        <p class="muted">${r.list.length ? `${r.ok} / ${r.list.length} sues${r.mastered ? ` · ${r.mastered} question(s) maîtrisée(s) et retirée(s) de la liste` : ""}.` : mine.length ? "Les prochaines questions reviendront " + (next ? "le " + new Date(next[1].due).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" }) : "bientôt") + "." : "Les questions ratées aux quiz et au simulateur, ou marquées « À revoir » dans les fiches, apparaîtront ici."}</p>
        <div class="row" style="justify-content:center"><a class="btn btn-primary" href="#/p/${exam.code}/quiz">Faire un quiz</a><a class="btn btn-ghost" href="#/p/${exam.code}">Retour au parcours</a></div></div>
        ${mine.length ? `<div class="card"><h3>Comment ça marche ?</h3><p class="small">Chaque bonne réponse fait avancer la question d'une étape, et elle revient de plus en plus tard (1, 3, 7 puis 14 jours). Après 5 réussites, elle est considérée comme <b>maîtrisée</b> et sort de la liste. Une erreur la fait repartir au début.</p>
          <div class="rv-boxes">${boxes.map((n, b) => `<div><b>${n}</b><small>${["Nouvelles", "1 jour", "3 jours", "7 jours", "14 jours"][b]}</small></div>`).join("")}</div></div>` : ""}</div>`;
      return;
    }
    const subj = (d.allSubjects.find((x) => x.id === q.subject_id) || {}).name || "";
    app.innerHTML = head + `<div class="study"><div class="bar" style="margin-bottom:14px"><i style="width:${(r.i / r.list.length) * 100}%"></i></div>
      <article class="qcard">${watermark()}<div class="qmeta"><span class="row" style="gap:6px"><span class="badge acc">${esc(subj)}</span><span class="badge warn">🔁 Étape ${(s[q.id] || {}).b + 1 || 1}/5</span></span><span class="muted small">${r.i + 1} / ${r.list.length}</span></div>
      <div class="qtext">${esc(q.question)}</div>
      ${r.show ? `<div class="answer">${formatAnswer(q.answer)}</div><div class="row" style="margin-top:14px;position:relative"><button class="btn btn-ok" data-act="rv-ans" data-v="1">✓ Je savais</button><button class="btn btn-bad" data-act="rv-ans" data-v="0">✗ À revoir</button></div>`
        : `<button class="btn btn-primary" style="margin-top:12px;position:relative" data-act="rv-show">Afficher la réponse</button>`}
      <div class="row" style="margin-top:10px;position:relative">${listenBtn()}${impBtn(q, exam.code)}${reportBtn("question", q.id, exam.code, q.question, q.answer)}</div></article></div>`;
  }
  function reviewAction(act, el) {
    const r = S.rv; if (!r) return;
    const q = r.list[r.i];
    if (act === "rv-show") { r.show = true; trackActivity(1); }
    if (act === "rv-ans" && q) { const ok = el.dataset.v === "1"; if (ok) r.ok++; if (srsAnswer(q.id, ok) === "mastered") { r.mastered++; toast("🎉 Question maîtrisée : retirée de ta liste.", "ok"); } r.i++; r.show = false; }
    ttsStop(); renderReview(examByCode(r.exam), S.data[r.exam]); window.scrollTo(0, 0);
  }

  /* ----- 5. Mode écoute (synthèse vocale du téléphone, gratuite) ----- */
  const TTS = { on: false, auto: false, list: null, loop: false };
  const ttsOk = () => "speechSynthesis" in window && typeof SpeechSynthesisUtterance !== "undefined";
  const listenBtn = (extra) => ttsOk() ? `<button class="btn btn-ghost btn-sm" data-act="tts" ${extra || ""}>${TTS.on ? "⏹ Arrêter" : "🔊 Écouter"}</button>` : "";
  function ttsVoice() {
    const v = speechSynthesis.getVoices() || [];
    return v.find((x) => /^fr[-_](FR|SN)/i.test(x.lang) && /google|natural|premium|enhanced/i.test(x.name)) || v.find((x) => /^fr/i.test(x.lang)) || null;
  }
  function htmlToSpeech(h) { const div = document.createElement("div"); div.innerHTML = h; div.querySelectorAll("li").forEach((li) => li.append(". ")); return (div.textContent || "").replace(/•/g, ". ").replace(/\s+/g, " ").trim(); }
  function ttsSpeak(parts, onEnd) {
    if (!ttsOk()) return toast("La lecture à voix haute n'est pas disponible sur ce téléphone.", "err");
    speechSynthesis.cancel(); TTS.on = true;
    const voice = ttsVoice(); let i = 0;
    const next = () => {
      if (!TTS.on) return;
      if (i >= parts.length) { TTS.on = false; refreshTtsButtons(); if (onEnd) onEnd(); return; }
      const u = new SpeechSynthesisUtterance(parts[i++]); u.lang = "fr-FR"; if (voice) u.voice = voice; u.rate = 0.95;
      u.onend = () => setTimeout(next, 350); u.onerror = () => { TTS.on = false; refreshTtsButtons(); };
      speechSynthesis.speak(u);
    };
    refreshTtsButtons(); next();
  }
  function ttsStop() { TTS.on = false; TTS.auto = false; TTS.list = null; try { speechSynthesis.cancel(); } catch (e) { /* */ } wakeOff(); document.querySelectorAll(".rev-item.reading").forEach((c) => c.classList.remove("reading")); refreshTtsButtons(); }
  /* Écran allumé pendant la lecture (le navigateur coupe la voix quand l'écran s'éteint) */
  let WAKE = null;
  async function wakeOn() { try { if ("wakeLock" in navigator && !WAKE && !document.hidden) { WAKE = await navigator.wakeLock.request("screen"); WAKE.addEventListener("release", () => { WAKE = null; }); } } catch (e) { WAKE = null; } }
  function wakeOff() { try { if (WAKE) WAKE.release(); } catch (e) { /* */ } WAKE = null; }
  /* Lecture du mode liste : question + réponse, page après page, en boucle si demandé */
  function ttsList(i) {
    const p = parts(), r = S.rev; if (!r || p[2] !== "revision") return;
    const exam = examByCode(p[1]), d = S.data[p[1]], subject = d && d.subjects.find((s) => String(s.id) === String(p[3]));
    if (!exam || !subject || !r.list.length) return;
    if (i >= r.list.length) { if (!TTS.loop) { ttsStop(); return toast("Lecture terminée : toutes les questions de la matière ont été lues.", "ok"); } i = 0; }
    TTS.auto = true; TTS.list = { i };
    const start = Math.floor(i / REV_PAGE) * REV_PAGE, end = Math.min(r.list.length, start + REV_PAGE);
    for (let k = start; k < end; k++) if (!r.open.has(k)) { r.open.add(k); revCount(r, exam, k); }   // mode « tout afficher »
    const newPage = start !== Math.floor(r.i / REV_PAGE) * REV_PAGE || !app.querySelector('.rev-item[data-i="' + i + '"] .answer');
    if (newPage) { r.i = start; drawRevision(exam, subject); }
    TTS.on = true;      // pour l'affichage des boutons pendant la lecture
    document.querySelectorAll(".rev-item.reading").forEach((c) => c.classList.remove("reading"));
    const card = app.querySelector('.rev-item[data-i="' + i + '"]');
    if (card) { card.classList.add("reading"); card.scrollIntoView({ behavior: "smooth", block: "start" }); }
    wakeOn();
    const q = r.list[i];
    ttsSpeak(["Question " + (i + 1) + ".", ...chunk(q.question), "Réponse.", ...chunk(htmlToSpeech(formatAnswer(q.answer)))], () => {
      if (TTS.list && TTS.auto) setTimeout(() => { if (TTS.list) ttsList(i + 1); }, 500);
    });
  }
  /* Retour sur l'application : on rallume l'écran et on reprend là où la voix a été coupée */
  document.addEventListener("visibilitychange", () => {
    if (document.hidden || !TTS.list) return;
    if (parts()[2] !== "revision") { TTS.list = null; return; }
    setTimeout(() => { if (TTS.list && !speechSynthesis.speaking) { toast("Reprise de la lecture à la question " + (TTS.list.i + 1) + ".", "ok"); ttsList(TTS.list.i); } else wakeOn(); }, 400);
  });
  function refreshTtsButtons() { document.querySelectorAll('[data-act="tts"]').forEach((b) => (b.textContent = TTS.on ? "⏹ Arrêter" : "🔊 Écouter")); const a = document.querySelector('[data-act="tts-auto"]'); if (a) a.textContent = S.rev && S.rev.mode === "liste" && parts()[2] === "revision" ? (TTS.auto ? "⏹ Arrêter la lecture" : "🎧 Écouter (lecture continue)") : (TTS.auto ? "⏹ Arrêter la lecture continue" : "🎧 Lecture continue"); }
  /* découpe en phrases courtes : plus fiable sur Android */
  const chunk = (t) => (t.match(/[^.!?;:]+[.!?;:]*/g) || [t]).map((x) => x.trim()).filter(Boolean);
  function ttsCurrent(auto) {
    if (TTS.on && !auto) return ttsStop();
    const p = parts();
    if (p[2] === "revision" && S.rev && S.rev.mode === "liste" && !S.rev.ask) {
      const di = TTS.from; TTS.from = null;
      return ttsList(di != null ? di : Math.floor(S.rev.i / REV_PAGE) * REV_PAGE);
    }
    if (p[2] === "revision" && S.rev) {
      const q = S.rev.list[S.rev.i]; if (!q) return;
      if (auto) TTS.auto = true;
      return ttsSpeak(["Question.", ...chunk(q.question), "Réponse.", ...chunk(htmlToSpeech(formatAnswer(q.answer)))], () => {
        if (!TTS.auto) return;
        if (S.rev.i < S.rev.list.length - 1) { revAction("rev-next"); setTimeout(() => ttsCurrent(true), 600); } else { TTS.auto = false; refreshTtsButtons(); }
      });
    }
    if (p[2] === "revoir" && S.rv) { const q = S.rv.list[S.rv.i]; if (q) return ttsSpeak(["Question.", ...chunk(q.question), ...(S.rv.show ? ["Réponse.", ...chunk(htmlToSpeech(formatAnswer(q.answer)))] : [])]); }
    if ((p[0] === "cours" && p[1]) || (p[0] === "droit" && p[2]) || (p[2] === "cours" && p[3])) { const b = document.querySelector(".crs-body"), h = document.querySelector(".hero h1"), t = document.querySelector(".hero p"); if (b) return ttsSpeak([(h ? h.textContent : "") + ". " + (t ? t.textContent : ""), ...chunk(htmlToSpeech(b.innerHTML))]); }
  }
  window.addEventListener("hashchange", () => { if ((TTS.on && !TTS.auto) || TTS.list) ttsStop(); });

  /* ----- 1. Signaler une erreur ----- */
  function reportBtn(kind, ref, exam, label, extra) {
    return `<button class="btn btn-ghost btn-sm report-btn" data-act="report" data-kind="${kind}" data-ref="${esc(String(ref))}" data-exam="${esc(exam || "")}" data-label="${esc(String(label || "").slice(0, 300))}" data-extra="${esc(String(extra || "").slice(0, 1500))}">⚑ Signaler une erreur</button>`;
  }
  function openReport(el) {
    if (S.offline) return toast("Connexion Internet nécessaire pour signaler une erreur.", "err");
    const old = document.getElementById("reportBox"); if (old) old.remove();
    const box = document.createElement("div"); box.id = "reportBox"; box.className = "rp-overlay";
    box.innerHTML = `<form class="rp-box" id="reportForm"><h2>⚑ Signaler une erreur</h2><p class="small muted">${esc(el.dataset.label)}</p>
      <label>Type d'erreur</label><div class="rp-types">${["Réponse fausse", "Réponse incomplète", "Faute de frappe", "Question mal posée", "Autre"].map((t, k) => `<label class="check"><input type="radio" name="rpType" value="${t}" ${k === 0 ? "checked" : ""}> ${t}</label>`).join("")}</div>
      <label for="rpMsg">Explique en quelques mots (et la bonne réponse si tu la connais)</label><textarea id="rpMsg" maxlength="1000" required></textarea>
      <div class="row" style="margin-top:12px"><button class="btn btn-primary">Envoyer</button><button type="button" class="btn btn-ghost" data-act="report-close">Annuler</button></div><div class="msg" id="rpInfo"></div></form>`;
    document.body.appendChild(box);
    box.addEventListener("click", (e) => { if (e.target === box) box.remove(); });
    document.getElementById("reportForm").addEventListener("submit", async (ev) => {
      ev.preventDefault();
      const msg = document.getElementById("rpMsg").value.trim(), info = document.getElementById("rpInfo");
      if (msg.length < 5) { info.className = "msg err"; info.textContent = "Écris au moins quelques mots."; return; }
      const type = (document.querySelector('input[name="rpType"]:checked') || {}).value || "Autre";
      info.className = "msg"; info.textContent = "Envoi…";
      const { error } = await sb.rpc("lk_report_error", { p_kind: el.dataset.kind, p_ref: el.dataset.ref, p_exam: el.dataset.exam || null, p_label: el.dataset.label, p_snapshot: el.dataset.extra || null, p_type: type, p_message: msg });
      if (error) { info.className = "msg err"; info.textContent = /lk_report_error|function/i.test(error.message || "") ? "Fonction pas encore installée (script 12)." : errText(error); return; }
      box.remove(); toast("Merci ! Ton signalement a été envoyé à l'administrateur.", "ok");
    });
    setTimeout(() => document.getElementById("rpMsg").focus(), 50);
  }

  /* ----- 2. Mot de passe oublié ----- */
  function renderForgot() {
    app.innerHTML = `<div class="auth-wrap"><div class="auth"><div class="card">
      <h2>Mot de passe oublié</h2>
      <h3 style="margin:6px 0 4px">🔑 J'ai mon code de secours</h3>
      <p class="muted small">Ton code de secours (8 caractères, ex. K7P2-M9QX) se trouve là où tu l'as gardé quand l'application te l'a montré :<br>• une <b>capture d'écran</b> dans ta galerie ;<br>• un <b>message</b> (WhatsApp, SMS…) ou une <b>note</b> sur ton téléphone ;<br>• dans <b>« Mon compte »</b>, si tu es encore connecté à LUKOS-REVISION sur un autre téléphone.</p>
      <form id="recForm" novalidate><label for="rPhone">Numéro de téléphone (celui du compte)</label><input id="rPhone" inputmode="tel" autocomplete="username" placeholder="77 000 00 00" required>
      <label for="rCode">Code de secours</label><input id="rCode" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="12" placeholder="K7P2-M9QX" required>
      <label for="rPass1">Nouveau mot de passe</label><input id="rPass1" type="password" autocomplete="new-password" minlength="6" required>
      <label for="rPass2">Confirmer le nouveau mot de passe</label><input id="rPass2" type="password" autocomplete="new-password" minlength="6" required>
      <button class="btn btn-primary btn-block" style="margin-top:16px">Changer mon mot de passe</button><div class="msg" id="rMsg"></div></form>
      <div class="sep"></div>
      <h3 style="margin:6px 0 4px">Je n'ai pas mon code</h3><p class="muted small">Indique ton numéro et ton nom. L'administrateur te communiquera un <b>mot de passe provisoire sur WhatsApp</b>, que tu pourras ensuite changer.</p>
      <form id="forgotForm" novalidate><label for="fPhone">Numéro de téléphone (celui du compte)</label><input id="fPhone" inputmode="tel" placeholder="77 000 00 00" required>
      <label for="fName">Prénom et nom</label><input id="fName" maxlength="120" required>
      <button class="btn btn-dark btn-block" style="margin-top:16px">Envoyer ma demande</button><div class="msg" id="fMsg"></div></form>
      <div class="sep"></div><p class="small center">Plus rapide : <a target="_blank" rel="noopener noreferrer" href="https://wa.me/${encodeURIComponent(C.WHATSAPP_NUMBER)}?text=${encodeURIComponent("Bonjour, j'ai oublié mon mot de passe LUKOS-REVISION. Mon numéro de compte est : ")}">écrire à l'assistance sur WhatsApp</a></p>
      <button class="btn btn-ghost btn-block" data-act="auth-mode" data-mode="login">← Retour à la connexion</button></div></div></div>`;
  }
  async function doRecover(ev) {
    ev.preventDefault(); if (busy) return;
    const msg = document.getElementById("rMsg"), phone = phoneNormalize(document.getElementById("rPhone").value);
    const code = document.getElementById("rCode").value.replace(/[^A-Za-z0-9]/g, "").toUpperCase();
    const a = document.getElementById("rPass1").value, b = document.getElementById("rPass2").value;
    msg.className = "msg err";
    if (!phone) return (msg.textContent = "Numéro invalide (70, 75, 76, 77 ou 78 suivi de 7 chiffres).");
    if (code.length !== 8) return (msg.textContent = "Le code de secours contient 8 caractères (lettres et chiffres).");
    if (a.length < 6) return (msg.textContent = "Le mot de passe doit contenir au moins 6 caractères.");
    if (a !== b) return (msg.textContent = "Les deux mots de passe ne correspondent pas.");
    busy = true; msg.className = "msg"; msg.textContent = "Vérification…";
    try {
      const { data, error } = await sb.rpc("lk_recover_password", { p_phone: phone, p_code: code, p_password: a });
      if (error) { msg.className = "msg err"; msg.textContent = errText(error); return; }
      if (data === "limit") { msg.className = "msg err"; msg.textContent = "Trop d'essais. Réessaie dans une heure, ou demande un mot de passe provisoire ci-dessous."; return; }
      if (data !== "ok") { msg.className = "msg err"; msg.textContent = "Numéro ou code de secours incorrect. Vérifie le code dans ton message WhatsApp."; return; }
      msg.className = "msg ok"; msg.textContent = "✅ Mot de passe changé. Connexion…";
      const r = await sb.auth.signInWithPassword({ email: authEmail(phone), password: a });
      if (r.error) { S.authMode = "login"; renderAuth(); toast("Mot de passe changé ✓ Connecte-toi avec ton nouveau mot de passe.", "ok"); return; }
      S.session = r.data.session; S.rec = null; await afterLogin();
      toast("Mot de passe changé ✓ Ton code de secours a été renouvelé : note le nouveau.", "ok");
    } catch (e) { msg.className = "msg err"; msg.textContent = errText(e); }
    finally { busy = false; }
  }
  /* Code de secours : affiché une fois (inscription, ou première connexion après sa mise en place), puis dans « Mon compte » */
  async function recLoad() {
    if (!S.session || !S.profile || isAdmin() || S.offline) return null;
    if (S.rec && S.rec.uid === S.session.user.id) return S.rec;
    try {
      const { data, error } = await sb.rpc("lk_my_recovery_code");
      if (error || !Array.isArray(data) || !data.length) return null;
      return (S.rec = { uid: S.session.user.id, code: data[0].code, ack: !!data[0].ack });
    } catch (e) { return null; }
  }
  const recFmt = (c) => String(c || "").slice(0, 4) + "-" + String(c || "").slice(4);
  const recText = (c) => `🔑 Mon code de secours LUKOS-REVISION : ${recFmt(c)}\nNuméro du compte : ${phonePretty(S.profile.phone)}\nEn cas de mot de passe oublié : écran de connexion › « Mot de passe oublié ? » › « J'ai mon code de secours ».`;
  /* WhatsApp sans destinataire imposé : le candidat choisit lui-même la discussion (lui-même, un proche…) */
  const recWa = (c) => "https://wa.me/?text=" + encodeURIComponent(recText(c));
  /* Bouton « Enregistrer » : partage du téléphone (SMS, notes, e-mail, WhatsApp…), sinon copie */
  function recShare(el) {
    const r = S.rec; if (!r) return;
    if (navigator.share) { navigator.share({ title: "Code de secours LUKOS-REVISION", text: recText(r.code) }).catch(() => {}); return; }
    copyText(recText(r.code), el);
  }
  const recButtons = (c) => `<button type="button" class="btn btn-primary btn-block" data-act="rec-share">📤 Enregistrer le code (notes, SMS, e-mail…)</button>
      <div class="row" style="gap:8px;margin-top:8px"><a class="btn btn-ghost" style="flex:1" target="_blank" rel="noopener noreferrer" href="${esc(recWa(c))}">💬 WhatsApp</a>
      <button type="button" class="btn btn-ghost" style="flex:1" data-act="copy-txt" data-v="${esc(recFmt(c))}" data-l="Code de secours">📋 Copier</button></div>`;
  async function showRecovery() {
    if (document.getElementById("recOverlay") || document.getElementById("welOverlay") || exRunning()) return false;
    // pas à l'inscription : seulement quand le membre a au moins un parcours activé
    if (!S.profile || isAdmin() || !S.exams.some((e) => hasAccess(e.code))) return false;
    const r = await recLoad(); if (!r || r.ack) return false;
    if (document.getElementById("recOverlay") || document.getElementById("welOverlay")) return true;
    const box = document.createElement("div");
    box.id = "recOverlay"; box.className = "wel-overlay";
    box.innerHTML = `<div class="wel-box" role="dialog" aria-modal="true" aria-labelledby="recT">
      <div class="wel-badge" aria-hidden="true" style="font-size:2rem">🔑</div>
      <p class="wel-kicker">CODE DE SECOURS</p>
      <h2 id="recT" style="letter-spacing:.12em">${esc(recFmt(r.code))}</h2>
      <p class="wel-sub">Garde ce code : si tu oublies ton mot de passe, il te permet d'en choisir un nouveau <b>toi-même, tout de suite</b>, sans attendre l'administrateur.</p>
      <p class="small" style="margin:0 0 10px"><b>Le plus simple : fais une capture d'écran maintenant</b> 📸, ou garde-le avec un des boutons ci-dessous.</p>
      ${recButtons(r.code)}
      <p class="small muted" style="margin:10px 0 0">Tu le retrouveras aussi dans « Mon compte » tant que tu es connecté.</p>
      <button type="button" class="btn btn-dark btn-block" style="margin-top:12px" data-act="rec-ok">✓ J'ai noté mon code</button></div>`;
    document.body.appendChild(box);
    document.documentElement.classList.add("inst-lock");
    return true;
  }
  function closeRecovery() {
    if (S.rec) S.rec.ack = true;
    sb.rpc("lk_recovery_ack").then(() => {}, () => {});
    const o = document.getElementById("recOverlay"); if (o) o.remove();
    document.documentElement.classList.remove("inst-lock");
    setTimeout(() => { if (!showWelcome()) lkaShow(false); }, 500);
  }
  async function doForgot(ev) {
    ev.preventDefault();
    const msg = document.getElementById("fMsg"), phone = phoneNormalize(document.getElementById("fPhone").value), name = document.getElementById("fName").value.trim();
    if (!phone) { msg.className = "msg err"; msg.textContent = "Numéro invalide."; return; }
    if (name.length < 3) { msg.className = "msg err"; msg.textContent = "Indique ton prénom et ton nom."; return; }
    msg.className = "msg"; msg.textContent = "Envoi…";
    const { error } = await sb.rpc("lk_request_password_reset", { p_phone: phone, p_name: name });
    if (error) { msg.className = "msg err"; msg.textContent = /trop|too many|déjà/i.test(error.message || "") ? "Une demande est déjà en cours pour ce numéro. Patiente, l'administrateur va te contacter." : errText(error); return; }
    msg.className = "msg ok"; msg.textContent = "✅ Demande envoyée. L'administrateur va te contacter sur WhatsApp avec un mot de passe provisoire.";
    ev.target.querySelector("button").disabled = true;
  }
  function renderMustChange() {
    app.innerHTML = `<div class="auth-wrap"><div class="auth"><div class="card"><h2>🔑 Choisis ton nouveau mot de passe</h2>
      <p class="muted small">Tu t'es connecté avec un mot de passe provisoire. Choisis maintenant ton mot de passe personnel (6 caractères minimum).</p>
      <form id="mustForm"><label for="mp1">Nouveau mot de passe</label><input id="mp1" type="password" autocomplete="new-password" minlength="6" required>
      <label for="mp2">Confirmer</label><input id="mp2" type="password" autocomplete="new-password" minlength="6" required>
      <button class="btn btn-dark btn-block" style="margin-top:16px">Enregistrer</button><div class="msg" id="mpMsg"></div></form>
      <button class="btn btn-ghost btn-block" data-act="logout" style="margin-top:8px">Déconnexion</button></div></div></div>`;
  }
  async function doMustChange(ev) {
    ev.preventDefault();
    const msg = document.getElementById("mpMsg"), a = document.getElementById("mp1").value, b = document.getElementById("mp2").value;
    if (a.length < 6) { msg.className = "msg err"; msg.textContent = "6 caractères minimum."; return; }
    if (a !== b) { msg.className = "msg err"; msg.textContent = "Les mots de passe ne correspondent pas."; return; }
    msg.className = "msg"; msg.textContent = "Enregistrement…";
    const { error } = await sb.auth.updateUser({ password: a });
    if (error) { msg.className = "msg err"; msg.textContent = errText(error); return; }
    await sb.rpc("lk_clear_must_change");
    S.profile.must_change_password = false; toast("Mot de passe enregistré.", "ok"); go("#/");
  }

  /* ----- 6. Limite d'appareils ----- */
  const DEVICE_KEY = "lk_device_id";
  function deviceId() {
    let id = null; try { id = localStorage.getItem(DEVICE_KEY); } catch (e) { /* */ }
    if (!id) { id = (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(16).slice(2)); try { localStorage.setItem(DEVICE_KEY, id); } catch (e) { /* */ } }
    return id;
  }
  function deviceLabel() {
    const ua = navigator.userAgent || "";
    const os = /iphone|ipad/i.test(ua) ? "iPhone/iPad" : /android/i.test(ua) ? "Android" : /windows/i.test(ua) ? "Ordinateur Windows" : /mac/i.test(ua) ? "Mac" : "Appareil";
    const m = ua.match(/Android [\d.]+; ([^;)]+)/); return (m ? os + " · " + m[1].trim() : os).slice(0, 80);
  }
  async function checkDevice() {
    S.deviceBlocked = false;
    if (!S.session || !S.profile || isAdmin() || S.offline) return;
    try {
      const { data, error } = await sb.rpc("lk_register_device", { p_device: deviceId(), p_label: deviceLabel() });
      if (error) return;                        // script 12 pas encore installé : pas de blocage
      const r = Array.isArray(data) ? data[0] : data;
      if (r && r.ok === false) { S.deviceBlocked = true; S.deviceMax = r.max_devices || 2; }
    } catch (e) { /* réseau : on ne bloque pas */ }
  }
  function renderDeviceBlocked() {
    // demande envoyée automatiquement à l'administrateur (À traiter › Assistance), une fois par ouverture
    if (!S.devReqSent) { S.devReqSent = true; sb.rpc("lk_device_request", { p_label: deviceLabel() }).then(() => {}, () => {}); }
    app.innerHTML = `<div class="card center" style="max-width:520px;margin:30px auto"><div style="font-size:2.6rem">📱</div><h2>Nombre d'appareils atteint</h2>
      <p>Ton compte est déjà utilisé sur <b>${S.deviceMax || 2} appareils</b>. Pour protéger ton accès, un compte ne peut pas être utilisé sur plus d'appareils.</p>
      <div class="offnote ok" style="margin:0 0 14px">✅ <b>Ta demande de libération a été envoyée automatiquement à l'assistance.</b> Dès qu'elle aura libéré tes anciens appareils, touche « Réessayer ».</div>
      <p><button class="btn btn-dark" data-act="dev-retry">🔄 Réessayer</button></p>
      <p class="small muted">Pas de réponse rapidement ? Écris aussi à l'assistance :</p>
      <a class="btn btn-primary" target="_blank" rel="noopener noreferrer" href="https://wa.me/${encodeURIComponent(C.WHATSAPP_NUMBER)}?text=${encodeURIComponent("Bonjour, je n'arrive plus à me connecter à LUKOS-REVISION (nombre d'appareils atteint). Mon numéro de compte : " + (S.profile ? phonePretty(S.profile.phone) : ""))}">Contacter l'assistance sur WhatsApp</a>
      <button class="btn btn-ghost" data-act="logout" style="margin-left:8px">Déconnexion</button></div>`;
  }

  /* ----- Administration : Signalements & Assistance comptes ----- */
  async function adReports(body) {
    refreshBadges(true);
    const st = AD.repFilter || "open";
    const { data, error } = await sb.rpc("lk_admin_reports", { p_status: st });
    if (error) { body.innerHTML = `<div class="card"><p>⚠️ ${esc(/function|lk_admin/i.test(error.message || "") ? "Le script 12_outils.sql n'est pas encore exécuté dans Supabase." : errText(error))}</p></div>`; return; }
    const rows = data || [];
    const kindL = { question: "Question", annale: "Annale", cours: "Cours" };
    body.innerHTML = `<div class="row" style="margin-bottom:12px">${[["open", "À traiter"], ["done", "Traités"], ["rejected", "Rejetés"]].map(([k, l]) => `<button class="btn btn-sm ${st === k ? "btn-dark" : "btn-ghost"}" data-act="rep-filter" data-v="${k}">${l}</button>`).join("")}</div>
      ${rows.length ? rows.map((r) => `<div class="card rp-card" style="margin-bottom:12px">
        <div class="row between"><span class="row" style="gap:6px"><span class="badge acc">${esc(kindL[r.kind] || r.kind)}${r.exam_code ? " · " + esc(r.exam_code) : ""}</span><span class="badge warn">${esc(r.err_type)}</span></span><span class="small muted">${esc(fmtDate(r.created_at))} · ${esc(r.reporter || "")}</span></div>
        <p style="margin:10px 0 4px"><b>${esc(r.label || "")}</b></p>
        <p class="rp-msg">« ${esc(r.message)} »</p>
        ${r.kind === "question" || r.kind === "annale" ? `<details><summary class="small"><b>Corriger ${r.kind === "question" ? "la question" : "l'annale"}</b></summary>
          <form class="rp-edit" data-id="${r.id}" data-kind="${r.kind}" data-ref="${esc(r.ref_id)}"><label>Question</label><textarea class="rpQ">${esc(r.cur_question || r.label || "")}</textarea><label>Réponse / corrigé</label><textarea class="rpA" style="min-height:160px">${esc(r.cur_answer || r.snapshot || "")}</textarea>
          <button class="btn btn-primary btn-sm" style="margin-top:8px">Enregistrer la correction et clore</button></form></details>` : `<p class="small muted">Correction du cours : à faire dans le fichier source (${esc(r.label || "article " + r.ref_id)}).</p>`}
        <div class="row" style="margin-top:10px">${waReport(r) ? `<a class="btn btn-ghost btn-sm" target="_blank" rel="noopener noreferrer" href="${esc(waReport(r))}">💬 Répondre sur WhatsApp</a>` : ""}${st === "open" ? `<button class="btn btn-ok btn-sm" data-act="rep-set" data-id="${r.id}" data-v="done">✓ Marquer traité</button><button class="btn btn-bad btn-sm" data-act="rep-set" data-id="${r.id}" data-v="rejected">Rejeter</button>` : ""}</div></div>`).join("") : emptyBox(st === "open" ? "Aucun signalement à traiter. 👍" : "Aucun signalement.")}`;
    body.querySelectorAll(".rp-edit").forEach((f) => f.addEventListener("submit", async (ev) => {
      ev.preventDefault();
      const { error: e2 } = await sb.rpc("lk_admin_fix_report", { p_report: Number(f.dataset.id), p_question: f.querySelector(".rpQ").value.trim(), p_answer: f.querySelector(".rpA").value.trim() });
      if (e2) return toast(errText(e2), "err");
      Object.keys(S.data).forEach((k) => delete S.data[k]); delete ANN.data.DAP; delete ANN.data.DQEG;
      toast("Correction enregistrée.", "ok"); adReports(body);
    }));
  }
  /* Lien WhatsApp vers un candidat (numéro sénégalais complété en 221…) avec un message déjà rédigé */
  const waTo = (phone, text) => { const d = digits(phone); return d ? "https://wa.me/" + (d.length === 9 ? "221" + d : d) + "?text=" + encodeURIComponent(text) : ""; };
  const shortDate = (d) => new Date(d).toLocaleDateString("fr-FR", { day: "numeric", month: "long" });
  function waSupport(r) {
    const name = String(r.account_name || r.given_name || "").split(" ")[0];
    return waTo(r.phone, `Bonjour ${name}, ici l'assistance LUKOS-REVISION.\nNous avons bien reçu ta demande « mot de passe oublié » du ${shortDate(r.created_at)} (numéro ${phonePretty(r.phone)}, nom indiqué : ${r.given_name}).\n` +
      (r.account_name ? "Je te prépare un mot de passe provisoire : tu le recevras ici dans quelques instants. À la connexion, l'application te demandera d'en choisir un nouveau."
                      : "Nous ne trouvons aucun compte avec ce numéro. Peux-tu nous confirmer le numéro que tu as utilisé à l'inscription ?"));
  }
  function waReport(r) {
    const parts = String(r.reporter || "").split("·"), name = (parts[0] || "").trim().split(" ")[0], phone = (parts[1] || "").trim();
    const st = { open: "Nous l'examinons et revenons vers toi.", done: "La correction a été faite dans l'application. Merci beaucoup !", rejected: "Après vérification, la réponse actuelle est conforme au document officiel. Merci quand même pour ta vigilance !" }[r.status] || "";
    return waTo(phone, `Bonjour ${name}, ici l'assistance LUKOS-REVISION.\nMerci pour ton signalement du ${shortDate(r.created_at)} (${r.err_type}) sur : « ${trunc(String(r.label || ""), 160)} ».\nTon message : « ${trunc(String(r.message || ""), 300)} »\n${st}`);
  }
  function recAdminHtml(rc) {
    if (!rc) return "";
    const nf = (n) => Number(n || 0).toLocaleString("fr-FR"), noted = rc.filter((r) => r.ack_at).length, used = rc.filter((r) => r.used_at).length;
    const st = (r) => r.used_at ? `<span class="badge ok">UTILISÉ</span>` : r.ack_at ? `<span class="badge ok">NOTÉ</span>` : `<span class="badge warn">PAS ENCORE NOTÉ</span>`;
    return `<div class="card" style="margin-bottom:14px"><h3>🔑 Codes de secours</h3>
      <p class="small muted">Le code est montré à chaque membre à sa connexion. « Noté » : il a touché « J'ai noté mon code ». « Utilisé » : il a changé lui-même son mot de passe grâce au code. Le code lui-même n'est jamais affiché ici.</p>
      <div class="adkpi st-kpi"><div class="kp"><small>Ont reçu un code</small><b>${nf(rc.length)}</b></div><div class="kp"><small>L'ont noté</small><b>${nf(noted)}</b></div><div class="kp"><small>L'ont utilisé</small><b>${nf(used)}</b><em>mots de passe changés sans vous</em></div></div>
      ${rc.length ? `<div class="st-never" style="margin-top:10px">${rc.map((r, i) => `<div class="st-nrow ${i >= 20 ? "st-more" : ""}"><p><b>${esc(r.name || "Compte supprimé")}</b> ${st(r)}<small>${esc(phonePretty(r.phone))} · reçu le ${esc(fmtDate(r.created_at))}${r.ack_at ? " · noté le " + esc(fmtDate(r.ack_at)) : ""}${r.used_at ? " · utilisé le " + esc(fmtDate(r.used_at)) : ""}</small></p></div>`).join("")}</div>
        ${rc.length > 20 ? `<button class="btn btn-ghost" type="button" data-act="st-more">Voir les ${rc.length - 20} autres</button>` : ""}` : emptyBox("Aucun membre n'a encore reçu de code.")}
    </div>`;
  }
  async function adSupport(body) {
    refreshBadges(true);
    const [{ data, error }, dv, rc] = await Promise.all([sb.rpc("lk_admin_password_requests"), sb.rpc("lk_admin_device_requests").then((r) => (r.error ? null : r.data), () => null),
      sb.rpc("lk_admin_recovery_list").then((r) => (r.error ? null : r.data), () => null)]);
    if (error) { body.innerHTML = `<div class="card"><p>⚠️ ${esc(/function|lk_admin/i.test(error.message || "") ? "Le script 12_outils.sql n'est pas encore exécuté dans Supabase." : errText(error))}</p></div>`; return; }
    const rows = data || [];
    const devs = dv || [];
    const devMsg = (r) => "Bonjour " + String(r.name || "").split(" ")[0] + ", ici l'assistance LUKOS-REVISION. Tes anciens appareils ont été libérés : ouvre l'application et touche « Réessayer » (ou reconnecte-toi). Bonne révision !";
    body.innerHTML = `<div class="card" style="margin-bottom:14px"><h3>📱 Appareils à libérer (${devs.length})</h3><p class="small muted">Membres bloqués par « Nombre d'appareils atteint » : la demande arrive ici automatiquement. « Libérer » efface leurs appareils enregistrés ; ils se reconnectent ensuite sur leur téléphone.</p>
      ${dv === null ? `<p class="msg err">Exécutez le script 16 sur Supabase.</p>` : devs.length ? devs.map((r) => `<div class="st-nrow" style="margin-top:8px"><p><b>${esc(r.name)}</b><small>${esc(phonePretty(r.phone))} · demandé le ${esc(fmtDate(r.created_at))} depuis ${esc(r.label || "un appareil")} · ${Number(r.devices || 0)} appareil(s) enregistré(s)${r.device_labels ? " : " + esc(r.device_labels) : ""}</small></p>
        <div class="row"><button class="btn btn-ok btn-sm" data-act="sup-devrel" data-id="${esc(r.id)}" data-wa="${esc(waTo(r.phone, devMsg(r)))}">Libérer</button><button class="btn btn-ghost btn-sm" data-act="sup-devno" data-id="${esc(r.id)}">Refuser</button></div></div>`).join("") : `<p class="small muted" style="margin:0">Aucune demande en attente.</p>`}</div>
      <div class="card" style="margin-bottom:14px"><h3>🔑 Demandes « mot de passe oublié » (${rows.length})</h3>
      ${rows.length ? `<div class="table-wrap"><table class="t"><tr><th>Date</th><th>Nom indiqué</th><th>Téléphone</th><th>Compte trouvé</th><th></th></tr>${rows.map((r) => `<tr><td>${esc(fmtDate(r.created_at))}</td><td>${esc(r.given_name)}</td><td>${esc(phonePretty(r.phone))}</td><td>${r.account_name ? esc(r.account_name) : `<span class="badge bad">Aucun compte à ce numéro</span><div class="sup-sugg small" data-name="${esc(r.given_name)}" data-to="${esc(r.phone)}"><span class="muted">Recherche par nom…</span></div>`}</td><td><a class="btn btn-ok btn-sm" target="_blank" rel="noopener noreferrer" href="${esc(waSupport(r))}">💬 WhatsApp</a> ${r.account_name ? `<button class="btn btn-primary btn-sm" data-act="sup-reset" data-phone="${esc(r.phone)}" data-name="${esc(r.account_name)}">Mot de passe provisoire</button>` : ""} <button class="btn btn-ghost btn-sm" data-act="sup-close" data-id="${r.id}">Clore</button></td></tr>`).join("")}</table></div>` : `<p class="muted">Aucune demande en attente.</p>`}</div>
      ${recAdminHtml(rc)}
      <div class="card"><h3>👤 Aider un candidat</h3><p class="small muted">Saisis le <b>numéro</b> ou le <b>nom</b> du candidat (avec ou sans parcours actif) pour lui donner un mot de passe provisoire ou libérer ses appareils.</p>
      <form id="supForm" class="row"><input id="supPhone" placeholder="77 000 00 00 ou nom" style="max-width:260px"><button class="btn btn-dark">Rechercher</button></form><div id="supRes" style="margin-top:12px"></div></div>
      <div id="supOut"></div>`;
    document.querySelectorAll(".sup-sugg").forEach(async (box) => {
      const found = await supFindByName(box.dataset.name);
      box.innerHTML = found.length ? `<div class="muted" style="margin-top:6px">Compte(s) au nom proche :</div>${supMatchList(found, box.dataset.to)}` : `<span class="muted">Aucun compte au nom proche : la personne n'est peut-être pas inscrite.</span>`;
    });
    document.getElementById("supForm").addEventListener("submit", async (ev) => {
      ev.preventDefault();
      const raw = document.getElementById("supPhone").value, phone = phoneNormalize(raw), out = document.getElementById("supRes");
      if (!phone) {
        if (!/[a-zà-ÿ]{3,}/i.test(raw)) { out.innerHTML = `<p class="msg err">Saisis un numéro valide ou au moins 3 lettres du nom.</p>`; return; }
        out.innerHTML = `<p class="muted small">Recherche…</p>`;
        const found = await supFindByName(raw);
        out.innerHTML = found.length ? supMatchList(found, "") : `<p class="msg err">Aucun compte à ce nom.</p>`;
        return;
      }
      const { data: u, error: e3 } = await sb.rpc("lk_admin_find_user", { p_phone: phone });
      if (e3) { out.innerHTML = `<p class="msg err">${esc(errText(e3))}</p>`; return; }
      const x = Array.isArray(u) ? u[0] : u;
      if (!x) { out.innerHTML = `<p class="msg err">Aucun compte avec ce numéro.</p>`; return; }
      out.innerHTML = `<div class="row between"><div><b>${esc(x.full_name)}</b><br><span class="small muted">${esc(phonePretty(x.phone))} · ${x.devices} appareil(s) enregistré(s)${x.device_labels ? " : " + esc(x.device_labels) : ""}</span></div>
        <div class="row"><button class="btn btn-primary btn-sm" data-act="sup-reset" data-phone="${esc(x.phone)}" data-name="${esc(x.full_name)}">Mot de passe provisoire</button><button class="btn btn-ghost btn-sm" data-act="sup-devices" data-uid="${esc(x.id)}">Libérer les appareils</button></div></div>`;
    });
  }
  /* Recherche de comptes par nom (admin) : utile quand le membre écrit avec un autre numéro que celui de son compte */
  async function supFindByName(text) {
    const words = String(text || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().split(/[^a-z]+/).filter((w) => w.length >= 3).slice(0, 4);
    if (!words.length) return [];
    const cond = words.map((w) => `first_name.ilike.%${w}%,last_name.ilike.%${w}%`).join(",");
    const { data, error } = await sb.from("profiles").select("id,first_name,last_name,phone,role").or(cond).neq("role", "admin").limit(40);
    if (error || !data) return [];
    const norm = (x) => String(x || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
    return data.map((u) => ({ u, sc: words.filter((w) => norm(u.first_name + " " + u.last_name).includes(w)).length }))
      .sort((a, b) => b.sc - a.sc).slice(0, 5).map((x) => Object.assign({ score: x.sc }, x.u));
  }
  function supMatchList(list, to) {
    return list.map((u) => { const name = ((u.first_name || "") + " " + (u.last_name || "")).trim();
      return `<div class="row between" style="margin-top:6px;gap:8px"><div><b>${esc(name)}</b> <span class="muted">· compte ${esc(phonePretty(u.phone))}</span></div>
        <div class="row"><button class="btn btn-primary btn-sm" data-act="sup-reset" data-phone="${esc(u.phone)}" data-name="${esc(name)}" data-to="${esc(to || u.phone)}">Mot de passe provisoire</button><button class="btn btn-ghost btn-sm" data-act="sup-devices" data-uid="${esc(u.id)}">Libérer les appareils</button></div></div>`; }).join("");
  }
  async function supportAction(act, el) {
    if (act === "sup-reset") {
      if (!confirm("Créer un mot de passe provisoire pour " + el.dataset.name + " ? L'ancien mot de passe ne fonctionnera plus.")) return;
      const { data, error } = await sb.rpc("lk_admin_reset_password", { p_phone: el.dataset.phone });
      if (error) return toast(errText(error), "err");
      const pass = typeof data === "string" ? data : (data && data.temp_password) || "";
      const to = el.dataset.to || el.dataset.phone, other = to.replace(/\D/g, "").slice(-9) !== el.dataset.phone.replace(/\D/g, "").slice(-9);
      const msg = "Bonjour " + el.dataset.name + ", voici ton mot de passe provisoire LUKOS-REVISION : " + pass + "\n" + (other ? "⚠️ Ton compte est enregistré au numéro " + phonePretty(el.dataset.phone) + " : connecte-toi avec CE numéro et ce mot de passe." : "Connecte-toi avec ton numéro et ce mot de passe.") + " L'application te demandera ensuite d'en choisir un nouveau.";
      const out = document.getElementById("supOut") || document.getElementById("adminBody");
      out.insertAdjacentHTML("afterbegin", `<div class="card" style="margin:14px 0;border:2px solid #1e9e5a"><h3>✅ Mot de passe provisoire : <span style="font-family:monospace;font-size:1.3rem">${esc(pass)}</span></h3><p class="small">Pour ${esc(el.dataset.name)} · ${esc(phonePretty(el.dataset.phone))}</p><a class="btn btn-ok" target="_blank" rel="noopener noreferrer" href="https://wa.me/${esc(to.replace(/\D/g, ""))}?text=${encodeURIComponent(msg)}">Envoyer par WhatsApp${other ? " (au " + esc(phonePretty(to)) + ")" : ""}</a></div>`);
      return;
    }
    if (act === "sup-close") { await sb.rpc("lk_admin_close_password_request", { p_id: Number(el.dataset.id) }); return route(); }
    if (act === "sup-devrel" || act === "sup-devno") {
      const rel = act === "sup-devrel";
      if (!rel && !confirm("Refuser cette demande ? Les appareils du membre restent bloqués.")) return;
      el.disabled = true;
      const { error } = await sb.rpc("lk_admin_device_handle", { p_id: Number(el.dataset.id), p_release: rel });
      if (error) { el.disabled = false; return toast(errText(error), "err"); }
      toast(rel ? "Appareils libérés." : "Demande refusée.", "ok");
      if (rel && el.dataset.wa && confirm("Appareils libérés ✓\nPrévenir le membre sur WhatsApp ?")) window.open(el.dataset.wa, "_blank", "noopener");
      return route();
    }
    if (act === "sup-devices") {
      if (!confirm("Libérer tous les appareils de ce candidat ? Il pourra se reconnecter sur son nouveau téléphone.")) return;
      const { error } = await sb.rpc("lk_admin_reset_devices", { p_user: el.dataset.uid });
      if (error) return toast(errText(error), "err");
      toast("Appareils libérés.", "ok"); document.getElementById("supForm").dispatchEvent(new Event("submit"));
    }
  }
  /* ----- Rappel quotidien dans l'application (série en jeu) ----- */
  function streakNudge() {
    if (!S.session || !S.profile || isAdmin() || S.deviceBlocked) return;
    const h = new Date().getHours(), done = LS.get("act", {})[today()] || 0, g = goalCfg(), st = streak();
    if (h < 16 || done >= g.daily || LS.get("nudge", "") === today()) return;
    LS.set("nudge", today());
    toast(st ? `🔥 Ta série de ${st} jour${st > 1 ? "s" : ""} est en jeu : encore ${g.daily - done} question(s) aujourd'hui !` : `🎯 Objectif du jour : ${g.daily} questions. Une petite séance ?`, "ok");
  }
  /* Aiguillage des clics de ces outils (appelé par le gestionnaire principal) */
  function toolsClick(act, el) {
    if (act === "report") { openReport(el); return true; }
    if (act === "report-close") { const b = document.getElementById("reportBox"); if (b) b.remove(); return true; }
    if (act === "tts") { TTS.from = el.dataset.i != null ? Number(el.dataset.i) : null; ttsCurrent(false); return true; }
    if (act === "tts-auto") { TTS.from = null; if (TTS.auto) ttsStop(); else ttsCurrent(true); refreshTtsButtons(); return true; }
    if (act === "tts-loop") { TTS.loop = !TTS.loop; LS.set("ttsloop", TTS.loop); el.textContent = TTS.loop ? "🔁 En boucle : oui" : "🔁 En boucle : non"; return true; }
    if (act === "rv-show" || act === "rv-ans") { reviewAction(act, el); return true; }
    if (act === "srs-toggle") { const p = parts(), q = S.rev && S.rev.list[el.dataset.i != null ? Number(el.dataset.i) : S.rev.i]; if (q) { if (srsHas(q.id)) { srsRemove(q.id); toast("Retirée de tes questions à revoir."); } else { srsAdd(p[1], q); toast("Ajoutée à tes questions à revoir.", "ok"); } el.textContent = srsHas(q.id) ? "🔁 Dans « À revoir » ✓" : "🔁 À revoir"; } return true; }
    if (act === "goal-edit") { const f = document.getElementById("goalForm"); if (f) f.hidden = !f.hidden; return true; }
    if (act === "imp-toggle") { impClick(el); return true; }
    if (act === "inc-f" || act === "inc-one" || act === "inc-quiz") { incAction(act, el); return true; }
    if (/^dir-/.test(act)) { dirAction(act, el); return true; }
    if (act === "forgot") { S.authMode = "forgot"; renderForgot(); return true; }
    if (act === "rep-filter") { AD.repFilter = el.dataset.v; route(); return true; }
    if (act === "rep-set") { sb.rpc("lk_admin_set_report", { p_report: Number(el.dataset.id), p_status: el.dataset.v }).then(({ error }) => { if (error) toast(errText(error), "err"); else route(); }); return true; }
    if (/^sup-/.test(act)) { supportAction(act, el); return true; }
    if (act === "wel-close") { closeWelcome(el.dataset.code); return true; }
    if (act === "rec-ok") { closeRecovery(); return true; }
    if (act === "rec-share") { recShare(el); return true; }
    if (act === "dash-per") { AD.dashPer = Number(el.dataset.n) || 14; if (AD.dash) { AD.dash.per = AD.dashPer; dashChart(); } return true; }
    if (act === "dev-retry") { el.disabled = true; S.deviceBlocked = false; checkDevice().then(() => { if (S.deviceBlocked) { toast("Tes appareils ne sont pas encore libérés. Réessaie dans quelques minutes.", "err"); renderDeviceBlocked(); } else { toast("Appareils libérés : bienvenue !", "ok"); route(); } }, () => { S.deviceBlocked = true; renderDeviceBlocked(); }); return true; }
    return false;
  }


  /* ------------------------------------------------------------------ */
  /* Progression : questions déjà vues, par parcours (gardé sur le téléphone) */
  /* ------------------------------------------------------------------ */
  const SEEN = {};
  function seenSet(code) { if (!SEEN[code]) SEEN[code] = new Set(LS.get("seen:" + code, []) || []); return SEEN[code]; }
  function seenAdd(code, id) {
    if (!code || id == null || isAdmin()) return;
    const s = seenSet(code); if (s.has(id)) return;
    s.add(id);
    clearTimeout(seenAdd.t);
    seenAdd.t = setTimeout(() => { for (const c in SEEN) LS.set("seen:" + c, [...SEEN[c]]); }, 600);
  }
  function seenPct(code, list) {
    if (!list || !list.length) return 0;
    const s = seenSet(code); let n = 0;
    for (const q of list) if (s.has(q.id)) n++;
    return Math.round(n * 100 / list.length);
  }
  function progCard(exam, d) {
    if (!d.questions.length) return "";
    const s = seenSet(exam.code), vu = d.questions.filter((q) => s.has(q.id)).length, pct = Math.round(vu * 100 / d.questions.length);
    const rows = d.subjects.map((sj) => { const l = d.bySubject.get(sj.id) || []; return { sj, n: l.length, p: seenPct(exam.code, l) }; }).filter((x) => x.n);
    const todo = rows.filter((x) => x.p < 100).sort((a, b) => a.p - b.p)[0];
    return `<div class="card prog-card"><div class="row between"><b>📈 Ma progression dans le programme</b><span><b>${pct} %</b> vu</span></div>
      <div class="bar" style="margin:8px 0"><i style="width:${pct}%"></i></div>
      <p class="small muted" style="margin:0">${vu} question${vu > 1 ? "s" : ""} vue${vu > 1 ? "s" : ""} sur ${d.questions.length} (réponse affichée en révision ou question faite en quiz).${todo ? ` À travailler en priorité : <b>${esc(todo.sj.name)}</b> (${todo.p} %).` : " 🎉 Tout le programme a été vu au moins une fois !"}</p>
      <details style="margin-top:8px"><summary class="small"><b>Voir par matière</b></summary>
      ${rows.map((x) => `<a href="#/p/${exam.code}/revision/${x.sj.id}" style="display:block;margin:10px 0;color:inherit;text-decoration:none"><div class="row between small"><span>${esc(x.sj.name)}</span><b>${x.p} %</b></div><div class="bar" style="height:6px"><i style="width:${x.p}%"></i></div></a>`).join("")}
      </details></div>`;
  }

  /* ------------------------------------------------------------------ */
  /* Les incontournables : questions déjà tombées à l'examen (étiquettes  */
  /* « Tombé en … ») + questions marquées « Susceptible de tomber » par  */
  /* le membre (gardées sur le téléphone, comme « Mes questions à revoir ») */
  /* ------------------------------------------------------------------ */
  (function () {
    const st = document.createElement("style");
    st.textContent = ".badge.imp-badge{background:#fff4d1;color:#7a5b00;border:1px solid #f5d77a}.inc-banner{border-color:#f5c26b}.inc-seg{margin-bottom:12px}.inc-top{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-bottom:12px}.inc-top .muted{flex:1;min-width:200px}";
    document.head.appendChild(st);
  })();
  const impAll = () => LS.get("imp", {}) || {};
  const impHas = (id) => id != null && !!impAll()[id];
  function impToggle(exam, id) {
    const s = impAll();
    if (s[id]) delete s[id]; else s[id] = { e: exam, at: Date.now() };
    LS.set("imp", s); return !!s[id];
  }
  const impBtn = (q, code) => (q && q.id != null ? `<button class="btn btn-ghost btn-sm" data-act="imp-toggle" data-id="${esc(String(q.id))}" data-exam="${esc(code)}">${impHas(q.id) ? "⭐ Susceptible de tomber ✓" : "☆ Susceptible de tomber"}</button>` : "");
  /* nombre d'années où la question est tombée (« Tombé en 2019 · 2021 » => 2) */
  const tombeN = (q) => { const t = (Array.isArray(q && q.tags) ? q.tags : []).find((x) => /^Tombé en/.test(x)); return t ? t.split("·").length : 0; };
  const INC_F = [["top", "🔥 Incontournables"], ["tombe", "🎯 Déjà tombées"], ["mine", "⭐ Mes questions marquées"]];
  function incPool(d, f) {
    const imp = impAll();
    const ok = { top: (q) => tombeN(q) >= 2 || !!imp[q.id], tombe: (q) => tombeN(q) >= 1, mine: (q) => !!imp[q.id] }[f];
    if (!ok || !d) return [];
    return d.questions.filter(ok).sort((a, b) => (tombeN(b) - tombeN(a)) || ((imp[b.id] ? 1 : 0) - (imp[a.id] ? 1 : 0)));
  }
  function incBanner(exam, d) {
    const n = incPool(d, "top").length, multi = d.questions.filter((q) => tombeN(q) >= 2).length, mine = incPool(d, "mine").length;
    const sub = (multi ? multi + " question" + (multi > 1 ? "s" : "") + " déjà tombée" + (multi > 1 ? "s" : "") + " plusieurs fois à l'examen" : "Les questions à ne pas rater") +
      (mine ? " · " + mine + " marquée" + (mine > 1 ? "s" : "") + " ⭐ par toi" : " · marque ⭐ celles qui peuvent tomber");
    return `<a class="ex-banner inc-banner" href="#/p/${exam.code}/incontournables"><span class="ex-ico" aria-hidden="true">🔥</span><span><b>Les incontournables${n ? " · " + n + " question" + (n > 1 ? "s" : "") : ""}</b><small>${esc(sub)}${d.trial ? " · 🎁 essai : questions ouvertes" : ""}</small></span><span class="ex-go" aria-hidden="true">${icon("next", 22)}</span></a>`;
  }
  function incOpts(d) {
    const L = INC_F.map(([k, l]) => [k, l, incPool(d, k).length]).filter((x) => x[2]);
    const out = L.length ? `<optgroup label="🔥 Les incontournables">${L.map(([k, l, n]) => `<option value="inc:${k}" ${S.qzPre === "inc:" + k ? "selected" : ""}>${esc(l)} (${n})</option>`).join("")}</optgroup>` : "";
    S.qzPre = null;
    return out;
  }
  const INC = { f: "top", open: new Set() };
  function renderInc(exam, d) {
    const f = INC.f, list = incPool(d, f), shown = list.slice(0, 150);
    const sname = (id) => (d.allSubjects.find((s) => s.id === id) || {}).name || "";
    const empty = {
      top: d.questions.some((q) => tombeN(q)) ? "Aucune question n'est encore tombée plusieurs fois parmi " + (d.trial ? "les questions ouvertes de l'essai." : "les questions de ce parcours.") + " Marque ⭐ les questions qui peuvent tomber : elles apparaîtront ici."
        : "Les années d'examen ne sont pas encore indiquées pour ce parcours. Marque toi-même ⭐ les questions susceptibles de tomber (dans les fiches, les quiz ou « À revoir ») : elles apparaîtront ici avec leur étiquette.",
      tombe: "Aucune question de ce parcours n'a encore l'étiquette « Tombé en … ».",
      mine: "Tu n'as encore marqué aucune question. Touche « ☆ Susceptible de tomber » sous une question (fiches, quiz, « À revoir » ou ici) pour la retrouver dans cette liste."
    }[f];
    app.innerHTML = hero(exam, "Les incontournables", "Les questions déjà tombées plusieurs fois à l'examen, et celles que tu as marquées susceptibles de tomber.", "Incontournables") +
      `<div class="study">
      <div class="seg inc-seg">${INC_F.map(([k, l]) => `<button type="button" data-act="inc-f" data-f="${k}" class="${f === k ? "on" : ""}">${l} (${incPool(d, k).length})</button>`).join("")}</div>
      ${list.length ? `<div class="inc-top"><span class="small muted">${list.length} question${list.length > 1 ? "s" : ""}${f !== "mine" ? ", les plus souvent tombées d'abord" : ""}.</span><button class="btn btn-primary btn-sm" data-act="inc-quiz">🎯 Quiz sur cette sélection</button></div>
        ${shown.map((q) => `<article class="qcard" style="margin-bottom:14px">${watermark()}
          <div class="qmeta"><span class="row" style="gap:6px"><span class="badge acc">${esc(sname(q.subject_id))}</span>${qTags(q)}</span></div>
          <div class="qtext">${esc(q.question)}</div>
          ${INC.open.has(q.id) ? `<div class="answer">${formatAnswer(q.answer)}</div>` : ""}
          <div class="row" style="margin-top:12px;position:relative"><button class="btn ${INC.open.has(q.id) ? "btn-ghost" : "btn-primary"} btn-sm" data-act="inc-one" data-id="${esc(String(q.id))}">${INC.open.has(q.id) ? "Masquer la réponse" : "Afficher la réponse"}</button>${impBtn(q, exam.code)}${reportBtn("question", q.id, exam.code, q.question, q.answer)}</div></article>`).join("")}
        ${list.length > shown.length ? `<p class="hint center">${shown.length} premières questions affichées : lance un quiz pour travailler toute la sélection.</p>` : ""}`
      : emptyBox(empty)}
      ${d.trial ? trialCta(exam, "Toutes les questions déjà tombées sont dans le parcours complet") : ""}</div>`;
  }
  function rerenderInc() {
    const p = parts(), exam = examByCode(p[1]), d = S.data[p[1]]; if (!exam || !d) return;
    const y = window.scrollY; renderInc(exam, d); window.scrollTo(0, y);
  }
  function incAction(act, el) {
    const code = parts()[1];
    if (act === "inc-f") { INC.f = el.dataset.f; INC.open = new Set(); renderInc(examByCode(code), S.data[code]); return window.scrollTo(0, 0); }
    if (act === "inc-quiz") { S.qzPre = "inc:" + INC.f; if (S.quiz && S.quiz.exam === code && !S.quiz.finished) { if (!confirm("Un quiz est en cours. L'abandonner pour lancer un quiz sur cette sélection ?")) return; S.quiz = null; } return go("#/p/" + code + "/quiz"); }
    if (act === "inc-one") {
      const id = Number(el.dataset.id);
      if (INC.open.has(id)) INC.open.delete(id); else { INC.open.add(id); trackActivity(1); seenAdd(code, id); }
      rerenderInc();
    }
  }
  function impClick(el) {
    const on = impToggle(el.dataset.exam, el.dataset.id);
    toast(on ? "⭐ Ajoutée à tes incontournables." : "Retirée de tes incontournables.", on ? "ok" : "");
    if (parts()[2] === "incontournables") return rerenderInc();
    el.textContent = on ? "⭐ Susceptible de tomber ✓" : "☆ Susceptible de tomber";
    const card = el.closest(".qcard"), meta = card && card.querySelector(".qmeta .row");
    if (card) card.querySelectorAll(".imp-badge").forEach((b) => b.remove());
    if (on && meta) meta.insertAdjacentHTML("beforeend", `<span class="badge imp-badge">⭐ Susceptible de tomber</span>`);
  }

  /* ------------------------------------------------------------------ */
  /* Directive 2027 : programme officiel de préparation, thème par thème */
  /* (DQEG par bimestre, DAP par mois). Chaque thème contient seulement  */
  /* les numéros des questions du parcours : les textes restent protégés */
  /* dans la base et suivent les corrections faites dans l'Admin.        */
  /* Format : { p: période, m: [[matière, [[thème, [numéros]], …]], …] } */
  /* ------------------------------------------------------------------ */
  const DIRECTIVE = {
    DQEG: [
      { p: "1er bimestre", m: [
        ["Droits et devoirs",[["Protection des personnes et des biens",[573,5537,5817,571,734]],["Refus des missions occultes",[732]],["Lutte contre la corruption",[597,1290,1291,1292,5780,5974]],["Action en uniforme",[6017,5704,6991,6992,731,6988,1466]],["Secours aux personnes en danger",[574,6976,6977,6978,5853,1481]],["Droit d'identification",[1574]],["Droit d'arrestation",[539,540,541,544,545,546,552,5549,5655,5624,5690,5563,6078,5878,5870,5431,6954,6955,6958,6959,6960,6961,6990,1575,1576]],["Droit de conduire par mesure de police",[528,529,1577]],["Droit d'entrée et de passage",[1585]]]],
        ["Correspondance militaire",[["Généralités sur la correspondance militaire et privée",[1647,1648,1649,1650,1651,5550,5778,5828,5611,5649,6076,5670,6927,6929,6930,6933]],["La lettre",[1652,5460,5631,6067,5843,6928,6931,6932,6934]],["Le bulletin de correspondance",[1658]],["Le compte rendu",[1654]],["La déclaration",[1655]]]],
        ["Maintien de l'ordre",[["Généralités sur le M.O. (données psychologiques…)",[624,625,626,627,628,629,630,631,632,636,637,638,649,669,5621,5722,5917,5989,5939]],["Rapports de l'autorité civile et militaire",[639,640,641,642,643,644,645,646,647,648,692,693,5534,5646,6072,5958,5496]],["Composition des unités au M.O.",[652,653,654,655,658,5482,5769]],["Opérations de mouvement (marche, rassemblements, déplacement)",[651,656,657,659,660,6082,6020]],["Les haies",[670,671,672,673,674,675,6030,6014,5454]],["Les escortes",[677,1572,5842]],["La vague de ratissage",[678,679,5683,5599]],["Le barrage d'arrêt fixe fermé (BAF)",[680,681,682,683]],["Les formes dérivées des BAF",[5859]],["L'usage des armes et de la force",[688,689,690,691,692,693,694,695,696,5679,5554]]]],
        ["Droit international humanitaire",[["Aperçu sur le DIH",[1605,1606,1607,1608,1609,1611,1612,1613,1614,1615,1624,1626,1637,1638,1639,1640]],["Conventions de Genève et protocoles additionnels",[1609,1610]],["Règles relatives à la conduite des hostilités",[1615,1616,1617,1618,1619,1620,1621,1622,1630,1631,1632,1633,1634,1635,1636,1641,1642,1643,1644,1645,1646]]]],
        ["Culture générale",[["Géographie",[1664,1665,1666,1667,1668,1669,1670,1671,1672,1673,1674,1675,1682,1683,1684,1685,1686,1687,1688,1689,1701,5396,5402,5466,5498,5502,5530,5547,5772,5775,5782,5794,5881,5961,5980,6012,6023,6033,6041,6064,6088]],["Histoire",[1699]],["Économie",[1692,1676,1677,1678,1679,1680,1681,5971,5875,5596,5918,5694,6057,5818,5614,5785,5942,5962,5438,6011,5445,5490,5928,6065,5766,5682,5399,5733,5461,5686,5715,5654,5449,5806,5864]],["La défense",[]],["Valeurs culturelles",[1700]],["Institutions et organisations",[1690,1691,1693,1694,1695,1696,1697,1698,5616,5831,5548,5513,5425,5966,5796,5973,5913,5699,5724,5787,5407,5401]]]],
        ["Instruction générale",[["Grammaire : pronoms et adjectifs, adjectifs numéraux",[]],["Mathématiques : pourcentage, règle de trois, capital, intérêt, taux",[]],["Géographie : le Sénégal (situation, limites, étendue, relief)",[1664,1665,1666,1667,1668,5396,6012]]]],
        ["Droit pénal général",[["Les circonstances aggravantes",[1153,1162,1163,1164,1165,1166,5480,5600,5420,5696,5894,5481]],["Les circonstances atténuantes",[1181,1182,1187,5629,5590,5671]],["Les excuses",[1183,1184,1185,1186,1187,5824,5930,5663,5791,6058,5394]],["La récidive",[1167,1168,1169,1170,1171,1172,1173,1174,1175,1180,5606,5592,6063,5993,5886,5927,6036,7075]]]],
        ["Procédure pénale théorique",[["Organisation judiciaire du Sénégal",[1067,1068,1069,1071,1072,1076,1077,1079,5401,5464,5462,5988,5719,6000,5825,5789,5788,5578,851]],["Le ministère public",[916,917,933,934,935,936,937,938,939,940,941,942,943,944,945,946,5910,6079,5703,5701,5907,5648,5512]],["L'action civile",[925,926,927,928,929,930,931,932,5777,5478,5594,5994,5848,5893]],["L'action publique",[913,914,915,918,919,920,921,922,923,924,932,5583,6015,5710,5830,5617,5867,593,5947]],["La juridiction d'instruction",[1014,1017,1018,1019,1020,1021,1022,1023,1024,1025,1026,1027,1028,1029,1030,1031,1055,1056,1057,1058,1059,1060,1061,6010,5999,5584,6040,5740,5711,5892,5511,5888]],["L'enquête préliminaire",[752,825,826,827,1006,1007,1008,1009,1010,1011,5475,5731,6053,5552,5535,5955,5700,5573]],["L'enquête de crime ou délit flagrant",[542,543,828,829,830,831,832,977,978,979,980,981,982,983,984,985,986,5673,5404,5642,6951,6952,1559,1560]]]],
        ["Procédure pénale pratique",[["Les enquêtes judiciaires (généralités)",[761,762,763,764,822,823,824,5819]],["Le rôle de l'enquêteur",[744,819,820,6039,5527,7031]],["Notion sur la direction d'enquête",[827,832,945,956,5476]],["Les procès-verbaux (généralités, classification, valeur)",[765,769,770,771,5556,5895,5941,5935,5687,1470,1539,1540,1541,1542,1543,1544,1546,1548,5434,5620,5615]],["Transport sur les lieux : alerte et préparation",[5981]],["Dispositions à prendre à l'arrivée sur les lieux",[986]],["Le gel des lieux",[747,751]],["Constatations et mesures prises",[745,746,749,750,5573]],["Le rôle du gradé",[]],["Croquis et planche photographique",[748,7002]],["Perquisitions et saisies",[512,513,514,515,516,517,524,530,531,532,533,534,535,536,538,757,988,989,1547,1580,1582,5471,5597,5662,5702,5938,5964,6944,6946,6948,6949,7008,7009,7010]],["Les scellés",[537,622,758,759,5827,6950]]]]] },
      { p: "2e bimestre", m: [
        ["Police administrative",[["Surveillance des foires et marchés",[1363,1364,1365,1366]],["Individus dangereux pour la sécurité publique",[1409,1410,1411,1298,1299,5965,6038,5474,5803]],["Répression de l'ivresse publique et manifeste",[1396,5770]],["Protection de l'environnement (faune et flore)",[1377,1378,1379,1319,6083,5985,5501]],["Réglementation de la chasse et de la pêche",[1380,1381,1382,1383,1384,1385,1386,1387,1388,5432,5577,5748,5493,6068,5763,5835]],["Commerce et détention des armes et explosifs",[]],["Police des constructions",[]],["Police de la presse et de l'affichage",[]],["Police de la navigation aérienne",[]],["Santé publique : épidémie, épizootie",[1371,1372,1373,1374,1375,1376,5572,5689,5919,5739,5809,5866]],["Police des zones rurales",[1482]],["Police des voies de communication",[1398,1399,1401,1405,5500,5863,6031,5543,5883]],["Événements calamiteux : cas général",[1329,1402,1403,1404,1406,1478,1538,5757,5853,5607]],["Accident d'aéronef",[1408,5799,5786]],["Inondation",[1407,5833]],["Incendie de village et de forêts",[1478,5607]]]],
        ["Organisation et statut",[["Commandement de la Gendarmerie territoriale",[869,870,871,888,1512,6049]],["Commandement de la Gendarmerie mobile",[872,873,888,5484,5609,5665,6055,5801,5953,5970,5506]],["Commandement des Écoles",[874,5716,5675,5602,5483]],["Dispositions communes aux officiers et sous-officiers",[893,5428]],["Dispositions particulières aux officiers",[895,6090]],["Dispositions particulières aux sous-officiers",[896,898,909,6004,5455]],["La notation",[]],["L'avancement",[906]],["Le perfectionnement",[902,903,904,905,5750,5871,6066]],["Les départs et renvois",[899,907,910,911,912,5634,5637,6005,6051]],["Dispositions diverses",[894,5712,5759,908]],["Les gendarmes auxiliaires",[897,901]]]],
        ["Correspondance militaire",[["La correspondance privée",[]],["Le télégramme officiel",[1656]],["La note de service",[1657]],["Le procès-verbal",[1659]],["Le bordereau d'envoi",[1660]],["Le transmis",[]],["Le rapport (circonstancié, de punition, d'enquête, de convenance…)",[1661,5726,7129]],["Protection et transmission des correspondances",[1648,1662,1663,5559]]]],
        ["Droits et devoirs",[["Responsabilités civile et pénale du militaire",[587,588,589,590,591,592,619,6985,6986,6987,6989]],["Droit de faire des barrages",[565,566,1578,5567,790,791,792,793,5636,5613,5956]],["Droit d'usage des armes",[564,1579,5523,5865,5978,6963,6964,6965,6966,6967,6968,6969,6970,6971,6972,6973]],["Droit de perquisition",[512,513,514,515,516,517,524,1580,5702,5938,6943,6944,6945,6946]],["Droit de fouille",[518,519,520,521,522,523,1581,6956]],["Droit de saisie",[530,531,532,533,534,535,536,537,538,1582,5964,5827,5662,5597,5870,6948,6949,6950]]]],
        ["Maintien de l'ordre",[["La vague de refoulement",[684,685,686,679,5532,5457]],["Le bond offensif",[687]],["La charge",[684,685,5816,5457]],["Usage des armes en unité constituée",[688,689,690,691,692,693,694,5679]],["Légitime défense individuelle et collective",[695,696,5554]],["Les arrestations au M.O.",[711,712,713,714,715,716,717,6008,5685]],["L'escorte des individus appréhendés",[718,719,720]]]],
        ["Police de la circulation routière",[["Conduite sous l'empire d'un état alcoolique",[567,568,569,570,1584,5943,5882,5435,5972,6974,6975]],["Accident : alerte, préparation, transport sur les lieux",[1474,1476,1556,5924,5397]],["Accident : protection des lieux, poste de régulation",[454,1476,1556]],["Accident : constatations sur les lieux et les véhicules",[436,1476]],["Accident : croquis et planches photographiques",[1475,748]],["Accident : les auditions",[760,5688]],["Rédaction : PV d'infraction au code de la route",[432,433]],["Rédaction : infraction entraînant l'annulation du permis",[472,5684]],["Rédaction : accident corporel de la circulation",[436]]]],
        ["Service dans la Gendarmerie",[["Les visites des communes",[]],["Les patrouilles à la résidence",[1473,5742]],["La surveillance des personnes gardées à vue",[7140,5729,6009]],["Les transfèrements",[839,840,841,842,843,844,845,846,5996,7034,7035,7036,7037,7038,7039,1570,5795]],["Attributions des personnels",[1517,1518,1520,1521,1522,5528]],["Police des personnes",[1341,1345,1350,1356,1362,818]],["Salubrité publique",[1479,6035,5544]],["Travaux aux frontières",[1483,5676]]]],
        ["Droit international humanitaire",[["Le comportement dans l'action",[1615,1633]],["Armes interdites et comportements prohibés",[1616,1617,1619]],["Étude des signes distinctifs",[1620,1633]],["Traitement des prisonniers de guerre",[1610]],["Protection de la population et des biens civils",[1608,1621,1635,1636]]]],
        ["Culture générale",[["Géographie",[1664,1665,1666,1667,1668,1669,1670,1671,1672,1673,1674,1675,1682,1683,1684,1685,1686,1687,1688,1689,1701,5396,5402,5466,5498,5502,5530,5547,5772,5775,5782,5794,5881,5961,5980,6012,6023,6033,6041,6064,6088]],["Histoire",[1699]],["Économie",[1692,1676,1677,1678,1679,1680,1681,5971,5875,5596,5918,5694,6057,5818,5614,5785,5942,5962,5438,6011,5445,5490,5928,6065,5766,5682,5399,5733,5461,5686,5715,5654,5449,5806,5864]],["La défense",[]],["Valeurs culturelles",[1700]],["Institutions et organisations",[1690,1691,1693,1694,1695,1696,1697,1698,5616,5831,5548,5513,5425,5966,5796,5973,5913,5699,5724,5787,5407,5401]]]],
        ["Instruction générale",[["Grammaire : le verbe (voix, conjugaisons, modes, temps, participe passé)",[]],["Mathématiques : longueur, capacité, poids, surfaces, mesures agraires",[]]]],
        ["Droit pénal général",[["La complicité",[1148,1149,1150,1151,1152,1153]],["La coaction",[1150,1151,5477]],["Le concours d'infractions",[1177,1178,1179,1180,5526,5586,5626,6032]],["Les peines",[1114,1155,1156,1157,1158,1159,1160,1161,1201,1202,5408,5709]],["Le sursis",[1196,1197,5810,7076,7077,7078,7079,7080,7083]]]],
        ["Procédure pénale théorique",[["La délégation judiciaire",[516,1045,1046,1047,1048,1049,5751,5932,5645,5415]],["Les voies de recours",[1081,1082,1083,1084,1085,1086,5426,5738,5647,5758,5946,5850,5610,5781,5579,5969,5560,5880,5589,5697]],["Protection légale du domicile",[498,499,500,501,502,503,504,505,506,507,508,509,510,511,526,527,5909,5406,5666,6943,6945,6953]],["Liberté individuelle et droit d'arrestation",[539,540,541,542,543,544,545,546,583,585,1575,1576,5549,5655,5624,5690,6954,6955,6990]],["La garde à vue (flagrant délit)",[548,549,550,551,991,992,993,994,995,996,997,998,999,1000,1001,1013,1545,1561,5612,5650,5991,6069,5540,5489,5860,6048,5836,6957]],["La rédaction des procès-verbaux",[770,5895,5556,5935,5687,1539,1540,1541,1542,1543,1546,1548]],["Les perquisitions",[512,513,514,515,516,517,524,1547,1580,5702,5938,6944,6946]]]],
        ["Police judiciaire militaire",[["La justice militaire (fonctionnement, composition, organisation)",[1413,1415,1416,1417,1418,1419,1420,1421,1422,1423,1424,1425,1426,1431,1432,1433,1434,1435,5638,5753,5469,5508,5525,5868,5925,5986,7101,7102,7103,7104]],["Les personnes chargées de la justice militaire",[1427,1428,1429,1430,1553,5429,5773,5555,7106,7107]],["La rébellion",[1460,1294]],["La désertion",[1448,1449,1450,1451,1452,1453,1454,5854,5902,5804,1277,7112,7113]],["L'insoumission",[1442,1443,1444,1445,1446,1447,5902,7111]],["Les atteintes à la sûreté de l'État",[1278,1279,1412,1457,5447,5841,5998,5916,5568]],["Exercice : arrestation d'un insoumis",[1444,1447]],["Exercice : arrestation de déserteurs",[1450,1453,7113]],["Gestion et administration des réserves",[1566,5581,5576,5619,5756,7118,7119,7120]]]]] },
      { p: "3e bimestre", m: [
        ["Droits et devoirs",[["Droit de réquisition",[555,556,557,558,559,560,561,562,563,1583,5427,6962]],["Droit de prescrire l'examen du sang",[567,568,569,570,1584,5943,5882,5435,5972,6974,6975]],["Devoir de respecter la liberté individuelle",[540,5655,583,584,585,1281,5692]],["Devoir de discrétion professionnelle",[576,577,578,579,580,1586,5423,6019,6979,6980,6981,6982]],["Devoir de liaison avec les services de police",[1587]],["Respect des droits de l'Homme",[]],["Abus d'autorité",[553,584,586]],["Abus de pouvoir",[554,583,584]]]],
        ["Service dans la Gendarmerie",[["La recherche de malfaiteurs",[778,779,780,781,782,783,784,785,786,787,788,789,5693,5672,5705,5771,6087,7013,7014,7021]],["L'identification systématique",[803,804,805,806,807,808,809,810,5539,5761,5707,7022,7023,7024,7025]],["Les affaires à suivre",[794,795,796,5661,5468,7017]],["Les recherches spéciales",[797,798,799,800,801,802,5957,5444,5514,7015,7018,7019,7020]],["Service du fichier de la Gendarmerie",[807,808,811,812,813,814,815,5485,5765,5749,6094,5869,5623,5718,5944,7026]]]],
        ["Maintien de l'ordre",[["L'évacuation de locaux occupés",[723]],["Le poste",[721]],["La patrouille",[722]],["M.O. rural : principes d'action",[727]],["M.O. rural : mécanismes de progression",[728]],["M.O. rural : importance et rôle des appuis",[]]]],
        ["Droit international humanitaire",[["Le rôle du CICR en cas de conflits armés",[1637,1638,1639,1640]],["Les infractions au DIH",[1622,1623]],["Responsabilités internationales des États",[1607,1623,1626,1628]]]],
        ["Culture générale",[["Géographie",[1664,1665,1666,1667,1668,1669,1670,1671,1672,1673,1674,1675,1682,1683,1684,1685,1686,1687,1688,1689,1701,5396,5402,5466,5498,5502,5530,5547,5772,5775,5782,5794,5881,5961,5980,6012,6023,6033,6041,6064,6088]],["Histoire",[1699]],["Économie",[1692,1676,1677,1678,1679,1680,1681,5971,5875,5596,5918,5694,6057,5818,5614,5785,5942,5962,5438,6011,5445,5490,5928,6065,5766,5682,5399,5733,5461,5686,5715,5654,5449,5806,5864]],["La défense",[]],["Valeurs culturelles",[1700]],["Institutions et organisations",[1690,1691,1693,1694,1695,1696,1697,1698,5616,5831,5548,5513,5425,5966,5796,5973,5913,5699,5724,5787,5407,5401]]]],
        ["Instruction générale",[["Grammaire : la phrase, les propositions, les mots invariables",[]],["Mathématiques : distances, vitesse, conversions des mesures agraires",[]]]]] }],
    DAP: [
      { p: "Octobre", m: [
        ["Organisation et statut",[["Organisation de la Gendarmerie (généralités)",[4382,4436,4451,4461]],["Le Haut Commandement",[4383,4384,4385,4386,4387,4388,4389,4434,4439,4444,4445,4450,4452,4454,4455,4456,4458,6855,6860,6909]],["L'inspection de la Gendarmerie nationale",[4390,4435]],["Commandement de la Gendarmerie mobile",[4391,4392,4393,4394,4395,4396,4397,4398,4399,4400,4438,4446,4459]],["Commandement de la Gendarmerie territoriale",[4403,4404,4440,4449,4457,6856,6906]],["Les écoles de Gendarmerie",[4405,4408,4443,6907]],["Les services d'administration et de soutien",[4406,4407,4409]],["Les formations spécialisées",[4401,4402,4411,4453]],["Le pôle judiciaire",[6857]],["La Légion de Quartier Général",[4436]]]],
        ["Méthodes et techniques",[["L'action en uniforme",[4219,4220,4221,4222]],["Les missions occultes",[4223]],["Prévention / Répression",[4224,4225,4226,4227]],["Connaissance des infractions par la Gendarmerie",[4228,4229,4230,4231,4232,4233,4234,4235,4236,4237,4238]],["Les constatations",[4239,4244,4245,4246,4379]],["Empreintes et traces",[4247,4248,4249,4250,4251,4252,4370,4378]],["L'état des lieux",[4240,4241,4242,4243,6910]],["Le signalement",[4253,4284]],["L'audition",[4259,4268,4274]],["Le témoignage",[4269,4270,4271,4272,4273]],["La prise de déclaration",[4277,4278,4279,4280,4281]]]],
        ["Maintien de l'ordre",[["Généralités sur le M.O.",[4105,4106,4107,4108,4109,4112,4113,4114,4115,4117,4150,4211,4212,4215,4217,4218]],["Données psychologiques",[4110,4111,4213]],["Rapports de l'autorité civile et de l'autorité militaire",[4116,4118,4119,4120,4121,4122,4123,4124,4125,4126,4127,4128,4129,4130,6862,6863]],["Mouvements élémentaires au M.O.",[4133,4134,4135,4140,4141,4142,4143]],["Les attroupements interdits (provocation, participation)",[4146,4147,4148,4149,4185,4186,4214]],["Outrage à commandant ou agent de la force publique",[4190]]]],
        ["Service de la Gendarmerie",[["La surveillance",[5110,5149,6869]],["La police des personnes",[4885,5110]],["Principes généraux de l'action de la Gendarmerie",[5091,5092,5093,5094,5095,5096,5150,5152,5156,5158,6912]],["Les attributions des personnels",[5104,5105,5106,5107]],["Police de la route et accidents de la circulation",[5111,5112,5113,6867,6926]],["Le service d'ordre",[5115,6864]],["Le maintien de l'ordre",[5116]]]],
        ["Droits et devoirs",[["Devoirs généraux de la Gendarmerie",[4012,4084,4085]],["Protection des personnes et des biens",[4084,4086,4087]],["Secours aux personnes en danger",[4088]]]],
        ["Police de la route",[["La signalisation routière",[3888,3889,3890,3891,3892,3893,3894,3895,3896,3897,3898,3899,3900,3980,3981,3982,3983,3984,3985,4010]],["Dispositions applicables à tous les usagers",[3901,3902,3903,3905,3906,3907,3908,3909,3910,3911,3912,3913,3914,3915,3916,3917,3918,3919,3920,3921,4004,4007]],["Dispositions applicables aux véhicules automobiles",[3904,3959,3960,3961,3969,3970,3971,3972,3973,3974,3975,3995,3996,3997,3998]]]],
        ["Service intérieur",[["Obligations et devoirs des chefs de tous grades",[5162]],["Le drapeau",[5234]],["Les traditions",[5164,5184,5185]],["Les emblèmes",[5232,5233,5235,5236,5237,5238,5239]],["L'esprit de corps",[]]]],
        ["Police et organisation administratives",[["Le Président de la République",[4829,4832]],["Le Gouvernement et les ministères",[4833,4834]],["L'Assemblée nationale",[4830,4835]],["Le pouvoir judiciaire (généralités)",[4828,4831]],["Le Conseil constitutionnel",[4836,4584]],["La Cour suprême",[4583]],["La Cour des comptes",[4839,4587]],["Le Conseil supérieur de la magistrature",[]]]],
        ["Police judiciaire",[["La classification des infractions",[4646,4647,4648,4649,4650,6922]]]]] },
      { p: "Novembre", m: [
        ["Organisation et statut",[["Organismes d'administration et de soutien (SSGN, CAGN, CSM, CAI, CSIG)",[4406,4407,4409,4410,6858,6859,6908]]]],
        ["Droits et devoirs",[["Droit de réquisition dans l'enquête préliminaire",[4067,4068,4069]],["Protection légale du domicile",[4015,4016,4017,4018,4019,4020,4021,4022,4023,4024,4025,4026,4027,4028,4029,4037,4097,6870,6915]],["Droit de saisie",[4040,4041,4042,4043,4044,4045,4046,4057,4100,4101,6873,6874]],["Respect de la liberté individuelle",[4048,4085,6878]],["Protection des personnes et des biens",[4084,4086,4087]],["Secours aux personnes",[4088]],["Discrétion et secret professionnel",[4090,4091,4092,4104]],["Le serment",[4093,4094,5186]]]],
        ["Service intérieur",[["Le Haut-commandant de la Gendarmerie nationale",[4445,5226,6855,6860]],["Le Haut-commandant en second",[4386,4458,6909]]]],
        ["Maintien de l'ordre",[["Violences et voies de fait à agent de la force publique",[4191]],["Violation de domicile",[4195]],["Violences commises par commandant ou agent de la force publique",[4196]]]],
        ["Méthodes et techniques",[["Les transfèrements",[4359,4360,4361,4362,4363,4364,4365,4366,5140]]]],
        ["Police de la route",[["Le gendarme et l'usager de la route",[3881,3882,3883,3884,3885,3886,3976,3977,3978,3979]],["Les postes",[3947,3948,3949,4009,6883]],["Les patrouilles",[3951]],["Prévention / Répression",[3883,3887,3945,3946]],["Le relevé des infractions",[3925,3935,3936,3937,3938,3939,3994]]]],
        ["Géographie",[["Situation",[5253,5254,5356]],["Limites",[5255,5336]],["Étendue",[5256,5361,6905]],["Relief",[5257,5344,5353,5360]],["Côtes",[5258,5358]],["Climats",[5259,5343]],["Régions naturelles",[5260]],["Cours d'eau",[5261,5262,5263,5340]],["Lacs",[5264,5346,5355]]]],
        ["Police judiciaire",[["Notions sommaires de droit pénal général",[4640,4641,4642,4643,4661,4674,6894]],["Notions sommaires de procédure pénale",[4462,4475,4483,4494,4547,4630,4635]],["Notions de droit pénal spécial",[4777,4784,4785,4788,4789,4790,4794]]]],
        ["Police judiciaire militaire",[["La justice militaire",[4998,4999,5000,5001,5002,5003,5004,5005,5006,5008,5009,5021,5022,5023,5025,5032,5033,5034,5075,5076,5079,5080,5082,5083,5087,6901,6902,6903]],["Les personnes chargées de la police judiciaire militaire",[5010,5026,5031,5085]]]],
        ["Police et organisation administratives",[["Le pouvoir central",[4827,4828,4829,4832,4833]],["Les ministres",[4834]],["Le ministre de l'Intérieur",[]],["Gouverneur, préfet, sous-préfet, chef d'arrondissement",[]],["Le maire",[4852]],["La région et les services régionaux",[4849,4850]],["La commune et les services communaux",[4851,4852]],["La communauté rurale",[4853,4854]]]]] },
      { p: "Décembre", m: [
        ["Organisation et statut",[["Statut du personnel sous-officier",[4414,4415,4417,4418,4419,4421,4422,4423,4424,4425,4426,4427,4428,4429,4430,4431,4432,4433,4442,4447,4448]]]],
        ["Maintien de l'ordre",[["Les arrestations au M.O.",[4197,4198,4199,4200,4201,4202]],["L'escorte des personnes appréhendées",[4203,4204,4205,6861]],["L'usage des armes et de la force",[4175,4176,4177,4178,6862,6863]],["Formation d'ensemble du M.O.",[4136,4137,4138,4139,4140,4141,4142]],["La légitime défense",[4179,4180,4181]],["Port d'armes prohibées apparentes ou cachées",[4189]]]],
        ["Service intérieur",[["Attributions du commandant de la GT",[]],["Attributions des commandants de légion territoriale",[5227]],["Attributions des commandants de compagnie",[5228]],["Attributions des adjoints au commandant de compagnie",[]]]],
        ["Police de la route",[["La circulation militaire et son contrôle",[3952,3953,3954,3955,3956,3957,3958]],["Les permis de conduire",[3962,3963,3964,3965,3966,3967,3968,4006]],["Contrôles et sanctions",[3926,3927,3928,3929,3930,3931,3932,3933,3934,3950,3993,4008]],["Dispositions diverses",[3986,3987,3988,3989,3990,3991,3992,3999,4000,4001,4002,4003]]]],
        ["Service de la Gendarmerie",[["Concours de la Justice",[5114,5138,5139,5140,5141]],["Réquisition et demande de concours",[4122,4123,4124,4125,4126,4858,4859,4994,4995]],["Service d'honneur et d'escorte",[5143]]]],
        ["Droits et devoirs",[["Droit d'identification",[]],["Droit d'arrestation",[4047,4048,4049,4050,4051,4052,4053,4054,4055,4056,4057,4058,4059,4062,4066,6875]],["Droit de conduire par mesure de police",[4039,5144]]]],
        ["Géographie",[["Ressources",[5267,5268,5269,5270,5271,5272,5359]],["Élevage",[5273,5274,5275]],["Pêche",[5288,5289,5290,5291]],["Agriculture",[5278,5279,5280,5281,5282,5283,5284,5285,5286,5334]],["Industrie",[5287]]]],
        ["Police et organisation administratives",[["Renseignements d'intérêt général et d'intérêt local",[4863,4864,4865,4866,4867,4997]]]],
        ["Police judiciaire",[["Les faits punissables",[4641,4645]],["Éléments constitutifs de l'infraction",[4642,4643]],["La tentative",[4652,4653,4654,4655,4656,4657,4658,4659,6895]],["La complicité",[4671,4672,6896]],["Le recel (choses, cadavres, malfaiteurs)",[4673,4794,4795,4796]]]]] },
      { p: "Janvier", m: [
        ["Droits et devoirs",[["Droit de faire des barrages",[4075,4102]],["Droit d'usage des armes",[4072,4073,4074]],["Droit de réquisition",[4067,4068,4069,4070,4071,6876,6877]],["Droit de prescrire l'examen du sang",[4076,4077,4078,4079,4080,4081,4082,4083]],["Droit d'entrée et de passage dans certains lieux",[4019,4038]]]],
        ["Maintien de l'ordre",[["Bris de clôture",[4192]],["Destructions, dégradations, dommages",[4193]],["Destruction et dégradation de monuments",[4194]]]],
        ["Service intérieur",[["Attributions du commandant de la GM",[4459]],["Attributions des commandants de légion mobile",[5227]],["Attributions des commandants d'escadron",[5228]]]],
        ["Service de la Gendarmerie",[["Missions particulières en temps de guerre",[5135,5136]],["Défense civile et protection civile",[5137,5159]]]],
        ["Méthodes et techniques",[["Recherche des infractions dans le flagrant délit",[4282,4283,4285,4286,4287,4288,4289,4290,4291,4292,4293,4294,4295,4296,4297,4298,4299,4300,4301,4302,4303,4304,4349,4350,4351,6899]],["L'identification systématique",[4316,4317,4320,4321,4322,4323,4326]],["Les fichiers de la brigade",[4328,4329,4330,4331,4332,4333,4334,4335,4336,4337,4338,5203,6900]],["Utilisation des fiches et imprimés",[4314,4324,4325,4327,4339]]]],
        ["Police de la route",[["Délit de fuite",[3923,4005]],["Refus d'obtempérer",[3922,3924]],["Les accidents de circulation",[3940,3941,5112,5113,6867,6926]]]],
        ["Géographie",[["Les voies de communication",[5292,5293,5294,5295,5296,5297,5298,5299,5300,5301,5302,5339,5352,5357]],["Commerce intérieur et extérieur",[5303,5304,5305,5306,5307,5308,5309]],["Population et villes",[5310,5312,5362]]]],
        ["Police et organisation administratives",[["Police des étrangers",[4868,4869,4870,4871,4872,4873,4874,4875,4876,4877,4878,4879,4880,4881,4882,4883,4884]],["Police de la chasse",[4931,4932,4933,4934,4935,4936,4937,4938,4939,5170,6921]],["Police des marchés et foires",[4917,4918,4919,4920,6889,6890,6891]]]],
        ["Police judiciaire",[["Définition et classification des peines",[4674,4675,4676,4677,4678,4679,4680]],["L'extrait de jugement et l'extrait d'arrêt",[4354,4355,4572,5114]],["La contrainte par corps",[4356,4357,4358,4573]],["Le casier judiciaire",[4700,4701,4702]],["Les mandats",[4352,4562,4563,4564,4565,4566,4567,4568,4569,4570,4571]]]]] },
      { p: "Février", m: [
        ["Méthodes et techniques",[["Les mandats",[4352,4562,4563,4564,4565,4566,4567,4568,4569,4570,4571]],["Mise en exécution des mandats",[4052,4053,5138]],["Autres décisions de justice",[4353,4354,4355,4356,4357,4358,6911]]]],
        ["Service intérieur",[["Le commandant de brigade",[5204,5207,5247,6919]],["Les sous-officiers adjoints au commandant de brigade",[6885]],["Le commandant de l'escadron mobile",[5228]]]],
        ["Maintien de l'ordre",[["Atteinte à la liberté du travail",[4187]],["L'usage des armes et de la force",[4175,4176,4177,4178,6862,6863]]]],
        ["Police de la route",[["Le casier des contraventions",[3942,3943,3944]],["Les permis de conduire",[3962,3963,3964,3965,3966,3967,3968,4006]]]],
        ["Service de la Gendarmerie",[["Cataclysme et sinistre",[5117,5118,6914]]]],
        ["Droits et devoirs",[["L'arrestation hors le cas de flagrant délit",[4050,4051,4052,4053,4054,4055]]]],
        ["Géographie",[["Organisation administrative",[5313,5345,5350,5363]],["Les régions",[5311,5338,5348]],["La commune de Dakar",[5314]]]],
        ["Police et organisation administratives",[["Police sanitaire des animaux",[4948,4949,4950,4951,4952,4953,6892]],["Police municipale",[4965]],["Protection des bois et forêts",[4847,5333]],["Protection des végétaux et des récoltes",[]]]],
        ["Police judiciaire",[["L'enquête préliminaire : généralités",[4346,4539,4540,4541,4542,4543]],["L'enquête préliminaire : pouvoirs des enquêteurs",[4347,4348,4544,4545,6897,6923]]]],
        ["Police judiciaire militaire",[["La désertion",[5051,5052,5053,5054,5084,5088,5090,5132,6904,6925]],["Le pillage",[5062]]]]] },
      { p: "Mars", m: [
        ["Droits et devoirs",[["Attentats à la liberté contre les particuliers",[4062,4063,4065,4775,4800,6878,6879]],["Attentats à la liberté contre la chose publique",[4064,4801,4802,6880,6917]]]],
        ["Maintien de l'ordre",[["Formation d'ensemble du M.O.",[4136,4137,4138,4139,4140,4141,4142]],["La légitime défense",[4179,4180,4181]],["Port d'armes prohibées apparentes ou cachées",[4189]]]],
        ["Service intérieur",[["Communication des ordres",[5202,5222]],["Le cahier de service",[4367,5154,5197,5198,5199]],["Le bulletin de service",[5153,5200,5201,6884]],["Le fichier de surveillance",[4331,4336,4337]]]],
        ["Police de la route",[["Contrôles et sanctions",[3926,3927,3928,3929,3930,3931,3932,3933,3934,3950,3993,4008]],["Dispositions diverses",[3986,3987,3988,3989,3990,3991,3992,3999,4000,4001,4002,4003]]]],
        ["Service de la Gendarmerie",[["Salubrité publique",[5119,5145]],["Travaux aux frontières",[5120]],["Application des textes spéciaux",[5121]]]],
        ["Police judiciaire",[["Notions de droit pénal spécial",[4777,4784,4785,4788,4789,4790,4794]],["Refus de prêter main-forte",[]],["Corruption de fonctionnaires",[4803,4804,4805]]]],
        ["Géographie",[["Population et villes",[5310,5312,5362]]]],
        ["Police et organisation administratives",[["Salubrité publique : épidémie, aliénés, stupéfiants",[4925,4944,4945,4946,4947,4823,4824]],["Salubrité publique : épizootie, transhumance",[4948,4949,4950,4951,4952,4953,6892]],["La voirie",[4967,4968,4969,4970,4971]],["Les événements calamiteux",[4866,4867,4972,4973,4974,4975,4976,4977,4978,4979,4980,6893]]]],
        ["Police judiciaire militaire",[["Les atteintes à la sûreté de l'État",[4797,4798,4799,4989,4990,4991,4992,5064]]]]] },
      { p: "Avril", m: [
        ["Droits et devoirs",[["Responsabilité pénale et civile des militaires",[4013,4014,6881,6882]],["Cas où ils sont considérés en service",[4095]]]],
        ["Service intérieur",[["Ordre intérieur des casernes",[5174,5175,5176,5177,5178,5179,5180,5181,5182,5183,5213,5216,5217,5218,5219,5242,5244,5245,5249,5250]]]],
        ["Service de la Gendarmerie",[["Concours au ministre des Finances",[5142,5157,6868]]]],
        ["Maintien de l'ordre",[["Bris de clôture",[4192]]]],
        ["Géographie",[["OMVS",[5315,5316,5317,5318,5319]],["OMVG",[5320]],["CILSS",[5321]],["UEMOA",[5322,5323,5326]],["CEDEAO",[5324,5325,5326]]]],
        ["Police et organisation administratives",[["Voyageurs et logeurs : obligations et responsabilité",[6887,6888]],["Voyageurs et logeurs : rôle de la Gendarmerie",[4341,4899]]]],
        ["Police judiciaire",[["Les incendies (volontaires ou involontaires)",[4821,4822]],["Coups et blessures volontaires",[4756,4757,4758,4759,4760,4761,4762,4763]],["Coups et blessures involontaires",[4769,4770,4771]]]],
        ["Police judiciaire militaire",[["L'exercice de la police judiciaire militaire",[5011,5012,5013,5020,5027,5028,5029,5030,5045,5077,5086]]]]] },
      { p: "Mai", m: [
        ["Méthodes et techniques",[["Les mandats",[4352,4562,4563,4564,4565,4566,4567,4568,4569,4570,4571]],["Mise en exécution des mandats",[4052,4053,5138]],["Autres décisions de justice",[4353,4354,4355,4356,4357,4358,6911]]]],
        ["Service intérieur",[["Les écritures",[5204,5220,5221,5223,5247,5252]],["L'instruction",[5187,5188,5189,5190,5191,5192]]]],
        ["Maintien de l'ordre",[["Destructions, dégradations, pillage",[4193]],["Destruction et dégradation de monuments",[4194]]]],
        ["Police de la route",[["Délit de fuite",[3923,4005]],["Refus d'obtempérer",[3922,3924]],["Les accidents de circulation",[3940,3941,5112,5113,6867,6926]]]],
        ["Service de la Gendarmerie",[["Le ministre des Forces armées",[]],["Les autorités militaires",[4862]]]],
        ["Police et organisation administratives",[["L'interdiction de séjour",[4886,4887,4888,4889,4890,4891,4892,4893,4894,4895,4896,4897,4898,4993,6886]],["La police des spectacles",[4921,4922,4923,4924]]]],
        ["Police judiciaire militaire",[["Principales infractions d'ordre militaire",[5046,5047,5048,5049,5055,5056,5057,5058,5059,5060,5061,5063,5064,5065,5066,5067,5068,5069,5070,5071,5072,5073,5074,5089]],["L'insoumission",[5050,5078,5132]],["L'absence illégale",[5035,5128]]]],
        ["Police judiciaire",[["Le meurtre",[4812,4813]],["L'assassinat",[4813,4815,4816]],["Le parricide",[]],["L'infanticide",[4814]],["L'empoisonnement",[4766]]]],
        ["Géographie",[["Le Sénégal dans le monde",[5327,5328,5329,5330,5331,5332]]]]] },
      { p: "Juin", m: [
        ["Maintien de l'ordre",[["Atteinte à la liberté du travail",[4187]]]],
        ["Police de la route",[["Le casier des contraventions",[3942,3943,3944]]]],
        ["Service de la Gendarmerie",[["Le ministre de la Justice",[]],["Les autorités judiciaires",[4861,5123]]]],
        ["Police judiciaire",[["L'homicide et les blessures involontaires",[4769,4770,4771,4772]],["Constatation des accidents : croquis, photographies",[4243,6867]],["Le ministère public : organisation, caractères",[4483,4484,4485,4486,4487,4488,4489,4490,4491,4492,4493,4628,4634,6898]]]],
        ["Police et organisation administratives",[["Individus dangereux pour la sécurité publique",[4981,4982,4983,4984,4985,4986,4987,4988]],["Individus dangereux pour la sûreté de l'État",[4981,4989,4990,4991,4992]],["Les délits de chasse",[4939]]]]] }]
  };
  (function () {
    const st = document.createElement("style");
    st.textContent = ".dir-tabs{display:flex;gap:8px;overflow-x:auto;padding:2px 2px 10px;margin-bottom:6px;-webkit-overflow-scrolling:touch}.dir-tabs a{flex:1 0 auto;min-width:96px;min-height:44px;padding:8px 12px;border-radius:12px;border:1px solid var(--line,#e3e8f0);background:#fff;color:#0b1f3a;text-align:center;text-decoration:none;font-weight:700}.dir-tabs a small{display:block;font-weight:500;opacity:.8}.dir-tabs a.on{background:#0b1f3a;border-color:#0b1f3a;color:#fff}.dir-m{background:#fff;color:#0b1f3a;border:1px solid var(--line,#e3e8f0);border-radius:14px;margin-bottom:10px;overflow:hidden}.dir-m summary{display:flex;align-items:center;gap:10px;padding:14px;min-height:48px;cursor:pointer;font-weight:800;list-style:none}.dir-m summary::-webkit-details-marker{display:none}.dir-m summary span{flex:1}.dir-m summary small{font-weight:600;color:#5b6780;white-space:nowrap}.dir-m summary::after{content:\"▾\";color:#5b6780}.dir-m[open] summary::after{content:\"▴\"}.dir-t{display:flex;align-items:center;gap:10px;padding:12px 14px;min-height:48px;border-top:1px solid var(--line,#e3e8f0);color:inherit;text-decoration:none}.dir-t span{flex:1;min-width:0}.dir-t small{display:block;color:#5b6780}.dir-t b{color:#1f4fa8}.dir-t.off{color:#5b6780}.dir-mq{padding:12px 14px;border-top:1px solid var(--line,#e3e8f0)}.dir-find{width:100%;min-height:46px;margin-bottom:12px;font-size:16px}";
    document.head.appendChild(st);
  })();
  const dirOf = (code) => (Object.prototype.hasOwnProperty.call(DIRECTIVE, code) ? DIRECTIVE[code] : null);
  const DIRP = { open: new Set(), key: "", q: "" };
  /* questions d'un thème (t), d'une matière (t vide) ou d'une période (m et t vides), sans doublon ;
     une question supprimée ou désactivée dans l'Admin disparaît d'elle-même */
  function dirPool(code, d, b, m, t) {
    const per = (dirOf(code) || [])[b]; if (!per || !d) return [];
    const mats = m == null ? per.m : per.m[m] ? [per.m[m]] : [];
    const ids = new Set();
    mats.forEach((x) => (t == null ? x[1] : x[1][t] ? [x[1][t]] : []).forEach((y) => y[1].forEach((id) => ids.add(id))));
    if (!d.byId) d.byId = new Map(d.questions.map((q) => [Number(q.id), q]));
    return [...ids].map((id) => d.byId.get(id)).filter(Boolean);
  }
  /* « 1.0.3 » = 2e période, 1re matière, 4e thème */
  function dirRef(code, ref) {
    const L = dirOf(code), a = String(ref || "").split(".").map((x) => (/^\d+$/.test(x) ? Number(x) : null));
    const per = L && a[0] != null ? L[a[0]] : null; if (!per) return null;
    const mat = a[1] != null ? per.m[a[1]] : null, th = mat && a[2] != null ? mat[1][a[2]] : null;
    if ((a.length > 1 && !mat) || (a.length > 2 && !th)) return null;
    return { b: a[0], m: mat ? a[1] : null, t: th ? a[2] : null, title: th ? th[0] : mat ? mat[0] + " (" + per.p + ")" : per.p, per: per.p, mat: mat ? mat[0] : "" };
  }
  const dirNb = (n) => n + " question" + (n > 1 ? "s" : "");
  function dirBanner(exam, d) {
    const L = dirOf(exam.code); if (!L) return "";
    return `<a class="ex-banner" href="#/p/${exam.code}/directive"><span class="ex-ico" aria-hidden="true">📋</span><span><b>Directive 2027</b><small>Le programme officiel 2026-2027 ${L.length > 4 ? "mois par mois" : "bimestre par bimestre"} : choisis un thème, lis les questions et fais des quiz${d.trial ? ` <span class="lk-lock">🔒 après activation</span>` : ""}</small></span><span class="ex-go" aria-hidden="true">${icon("next", 22)}</span></a>`;
  }
  function dirDefault(code) {                             // dernière période ouverte, sinon le mois en cours (DAP)
    const L = dirOf(code), k = LS.get("dirper:" + code, null);
    if (Number.isInteger(k) && L[k]) return k;
    const i = L.findIndex((x) => norm(x.p) === norm(new Date().toLocaleDateString("fr-FR", { month: "long" })));
    return i < 0 ? 0 : i;
  }
  function renderDirective(exam, d, rest) {
    const code = exam.code, L = dirOf(code); if (!L) return go("#/p/" + code);
    if (rest.length > 1) {
      const x = dirRef(code, [Number(rest[0]) - 1, Number(rest[1]) - 1, Number(rest[2]) - 1].join("."));
      return x && x.t != null ? drawDirTheme(exam, d, x) : go("#/p/" + code + "/directive");
    }
    const asked = Number(rest[0]) - 1, b = L[asked] ? asked : dirDefault(code);
    LS.set("dirper:" + code, b); DIRP.q = "";
    app.innerHTML = hero(exam, "Directive 2027", "Programme officiel de préparation " + exam.name + " 2026-2027, thème par thème.", "Directive 2027") +
      `<div class="study"><nav class="dir-tabs" aria-label="Périodes du programme">${L.map((x, i) => `<a href="#/p/${code}/directive/${i + 1}" class="${i === b ? "on" : ""}" ${i === b ? 'aria-current="page"' : ""}>${esc(x.p)}<small>${dirNb(dirPool(code, d, i).length)}</small></a>`).join("")}</nav>
      <input id="dirFind" class="dir-find" type="search" placeholder="Chercher un thème (ex. réquisition)" aria-label="Chercher un thème">
      <div id="dirList"></div>
      <button class="btn btn-primary btn-block" data-act="dir-quiz" data-ref="${b}">🎯 Quiz sur tout le programme : ${esc(L[b].p)}</button></div>`;
    const f = document.getElementById("dirFind");
    f.addEventListener("input", () => { DIRP.q = f.value; drawDirList(exam, d, b); });
    drawDirList(exam, d, b);
    const on = app.querySelector(".dir-tabs a.on"); if (on) on.parentNode.scrollLeft = on.offsetLeft - on.parentNode.offsetLeft - 40;
  }
  function drawDirList(exam, d, b) {
    const code = exam.code, q = norm(DIRP.q).trim(), last = LS.get("dirmat:" + code, null);
    const box = document.getElementById("dirList"); if (!box) return;
    box.innerHTML = dirOf(code)[b].m.map(([mat, ths], m) => {
      const all = dirPool(code, d, b, m), rows = ths.map(([name], t) => ({ name, t })).filter((x) => !q || norm(x.name + " " + mat).includes(q));
      if (!rows.length) return "";
      return `<details class="dir-m" ${q || (last ? last === b + "." + m : m === 0) ? "open" : ""}><summary><span>${esc(mat)}</span><small>${all.length ? dirNb(all.length) : ""}</small></summary>
        ${rows.map(({ name, t }) => { const l = dirPool(code, d, b, m, t);
          return l.length ? `<a class="dir-t" href="#/p/${code}/directive/${b + 1}/${m + 1}/${t + 1}"><span>${esc(name)}<small>${dirNb(l.length)} · ${seenPct(code, l)} % vu</small></span><b aria-hidden="true">${icon("next", 20)}</b></a>`
            : `<div class="dir-t off"><span>${esc(name)}<small>Questions bientôt disponibles</small></span></div>`; }).join("")}
        ${!q && all.length ? `<div class="dir-mq"><button class="btn btn-soft btn-sm" data-act="dir-quiz" data-ref="${b}.${m}">🎯 Quiz sur toute la matière</button></div>` : ""}</details>`;
    }).join("") || emptyBox("Aucun thème ne correspond à cette recherche dans cette période.");
  }
  const DIR_PAGE = 20;
  function drawDirTheme(exam, d, x) {
    const code = exam.code, ref = x.b + "." + x.m + "." + x.t, list = dirPool(code, d, x.b, x.m, x.t);
    LS.set("dirper:" + code, x.b); LS.set("dirmat:" + code, x.b + "." + x.m);
    if (DIRP.key !== code + ref) { DIRP.key = code + ref; DIRP.open = new Set(); DIRP.n = DIR_PAGE; }
    const shown = list.slice(0, DIRP.n), allOpen = shown.length && shown.every((q) => DIRP.open.has(Number(q.id)));
    const sname = (id) => (d.allSubjects.find((s) => s.id === id) || {}).name || "";
    app.innerHTML = hero(exam, x.title, x.per + " · " + x.mat + " · " + dirNb(list.length), "Directive 2027") +
      `<div class="study"><p style="margin:0 0 10px"><a class="btn btn-ghost btn-sm" href="#/p/${code}/directive/${x.b + 1}">← Tous les thèmes</a></p>
      ${list.length ? `<div class="row" style="gap:8px;margin-bottom:14px;flex-wrap:wrap"><button class="btn btn-primary btn-sm" data-act="dir-quiz" data-ref="${ref}">🎯 Quiz sur ce thème</button><button class="btn btn-ghost btn-sm" data-act="dir-all">${allOpen ? "Masquer les réponses" : "Afficher les réponses"}</button></div>
      ${shown.map((q, i) => { const o = DIRP.open.has(Number(q.id)); return `<article class="qcard" style="margin-bottom:14px">${watermark()}
        <div class="qmeta"><span class="row" style="gap:6px"><span class="badge acc">${esc(sname(q.subject_id))}</span>${qTags(q)}</span><span class="muted small">${i + 1} / ${list.length}</span></div>
        <div class="qtext">${esc(q.question)}</div>
        ${o ? `<div class="answer">${formatAnswer(q.answer)}</div>` : ""}
        <div class="row" style="margin-top:12px;position:relative"><button class="btn ${o ? "btn-ghost" : "btn-primary"} btn-sm" data-act="dir-one" data-id="${esc(String(q.id))}">${o ? "Masquer la réponse" : "Afficher la réponse"}</button>${impBtn(q, code)}${reportBtn("question", q.id, code, q.question, q.answer)}</div></article>`; }).join("")}
      ${list.length > shown.length ? `<button class="btn btn-soft btn-block" data-act="dir-more">Voir les questions suivantes (${list.length - shown.length})</button>` : ""}` : emptyBox("Les questions de ce thème seront bientôt disponibles.")}</div>`;
  }
  function dirAction(act, el) {
    const p = parts(), code = p[1], exam = examByCode(code), d = S.data[code]; if (!exam || !d || !dirOf(code)) return;
    if (act === "dir-quiz") {
      if (S.quiz && S.quiz.exam === code && !S.quiz.finished && !confirm("Un quiz est en cours. L'abandonner pour lancer un quiz sur cette sélection ?")) return;
      S.quiz = null; S.dirPre = { code, ref: el.dataset.ref };
      return go("#/p/" + code + "/quiz");
    }
    const x = dirRef(code, [Number(p[3]) - 1, Number(p[4]) - 1, Number(p[5]) - 1].join(".")); if (!x || x.t == null) return;
    const see = (q) => { DIRP.open.add(Number(q.id)); trackActivity(1); seenAdd(code, q.id); };
    if (act === "dir-one") {                              // mise à jour sur place, sans bouger la page
      const id = Number(el.dataset.id), q = d.byId && d.byId.get(id), card = el.closest(".qcard"); if (!q || !card) return;
      if (DIRP.open.has(id)) { DIRP.open.delete(id); const a = card.querySelector(".answer"); if (a) a.remove(); }
      else { see(q); card.querySelector(".qtext").insertAdjacentHTML("afterend", `<div class="answer">${formatAnswer(q.answer)}</div>`); }
      const o = DIRP.open.has(id); el.textContent = o ? "Masquer la réponse" : "Afficher la réponse";
      el.classList.toggle("btn-primary", !o); el.classList.toggle("btn-ghost", o);
      return;
    }
    const y = window.scrollY;
    if (act === "dir-more") DIRP.n += DIR_PAGE;
    if (act === "dir-all") {
      const shown = dirPool(code, d, x.b, x.m, x.t).slice(0, DIRP.n), all = shown.every((q) => DIRP.open.has(Number(q.id)));
      shown.forEach((q) => { if (all) DIRP.open.delete(Number(q.id)); else if (!DIRP.open.has(Number(q.id))) see(q); });
    }
    drawDirTheme(exam, d, x); window.scrollTo(0, y);
  }
  /* page « Quiz » ouverte depuis la directive : la sélection est déjà choisie */
  function dirOpts(code, d) {
    const pre = S.dirPre; S.dirPre = null;
    const x = pre && pre.code === code && !d.trial ? dirRef(code, pre.ref) : null, n = x ? dirPool(code, d, x.b, x.m, x.t).length : 0;
    return n ? `<optgroup label="📋 Directive 2027"><option value="dir:${esc(pre.ref)}" selected>${esc(x.title)} (${n})</option></optgroup>` : "";
  }

  /* ------------------------------------------------------------------ */
  /* Culture générale : quiz QCM et question du jour (culture-quiz.json) */
  /* ------------------------------------------------------------------ */
  const CGQ = { data: null };
  const cgqOk = () => !!COURSES["CULTURE-GEN"] && crsOk(COURSES["CULTURE-GEN"]);
  async function cgqLoad() {
    if (CGQ.data) return CGQ.data;
    let rows = null;
    if (!S.offline) {
      try { rows = await cloudJson("Offert/culture-quiz.json", "Quiz de culture générale"); if (rows && rows.length) await idb.set("cgquiz", rows); } catch (e) { rows = null; }
    }
    if (!rows || !rows.length) rows = await idb.get("cgquiz");
    if (!rows || !rows.length) throw new Error("Le quiz de culture générale n'est pas encore sur ce téléphone. Connecte-toi une fois à Internet pour le télécharger.");
    CGQ.data = rows; return rows;
  }
  /* Deux quiz QCM partagent le même moteur : culture générale (cg) et lexique des sigles (lx) */
  const LXQ = { data: null };
  async function lxqLoad() {
    if (LXQ.data) return LXQ.data;
    const lex = await crsLoad(COURSES.LEXIQUE);
    const ent = lex.filter((r) => r.s && r.m), out = [];
    const pick = (list, good, key) => { const seen = new Set([good]), w = [];
      for (const x of shuffle(list)) { const v = x[key]; if (!seen.has(v)) { seen.add(v); w.push(v); } if (w.length >= 3) break; }
      return w; };
    ent.forEach((r) => {
      const same = ent.filter((x) => x.part_no === r.part_no && x !== r), other = ent.filter((x) => x.part_no !== r.part_no);
      const wm = pick(same, r.m, "m"), ws = pick(same, r.s, "s");
      if (wm.length < 3) wm.push(...pick(other, r.m, "m").filter((v) => !wm.includes(v)).slice(0, 3 - wm.length));
      if (ws.length < 3) ws.push(...pick(other, r.s, "s").filter((v) => !ws.includes(v)).slice(0, 3 - ws.length));
      out.push({ id: "m" + r.article_no, t: r.part_title, q: "Que signifie « " + r.s + " » ?", a: r.m, w: wm, e: r.e });
      out.push({ id: "s" + r.article_no, t: r.part_title, q: "Quel est le sigle de « " + r.m + " » ?", a: r.s, w: ws, e: r.s + " : " + r.m + ". " + r.e });
    });
    return (LXQ.data = out);
  }
  const QZ = {
    cg: { code: "CULTURE-GEN", title: "Quiz de culture générale", hist: "cgq:hist", load: () => cgqLoad(), all: "Tous les thèmes", lbl: "Thème",
      sub: (n) => n + " questions sur le Sénégal, l'Afrique, le monde, le sport et l'actualité.", fiches: "fiches de culture générale",
      verdict: ["Excellent, ta culture générale est solide !", "Relis les fiches de culture générale puis réessaie."] },
    lx: { code: "LEXIQUE", title: "Quiz des sigles", hist: "lxq:hist", load: () => lxqLoad(), all: "Tous les domaines", lbl: "Domaine",
      sub: (n) => (n / 2) + " sigles : « Que signifie… ? » et « Quel est le sigle de… ? ».", fiches: "fiches du lexique",
      verdict: ["Excellent, tu maîtrises tes sigles !", "Relis le lexique puis réessaie."] }
  };
  let QZK = "cg";
  const qzSt = () => (S.qzs || (S.qzs = {}))[QZK];
  const qzSet = (v) => { (S.qzs || (S.qzs = {}))[QZK] = v; };
  async function renderCgq(k) {
    QZK = k || "cg"; const Q = QZ[QZK], C0 = COURSES[Q.code];
    crsUse(Q.code); homeBottomNav("home"); document.body.className = "crs-page";
    if (!crsOk(C0)) {
      app.innerHTML = `${crsHero(Q.title, "Ouvert à tous les membres ayant au moins un parcours activé.", "Quiz")}<div class="card center crs-lock"><div style="font-size:2.6rem">🔒</div><h2>Réservé aux membres actifs</h2><p>Ce quiz s'ouvre <b>gratuitement</b> dès que tu as au moins un parcours activé.</p><a class="btn btn-primary" href="#/">Activer un parcours</a></div>`;
      return;
    }
    const z0 = qzSt();
    if (z0 && !z0.finished) return drawCgq();
    if (z0 && z0.finished) return drawCgqEnd();
    app.innerHTML = `<div class="center-load"><div class="spinner"></div><p>Chargement du quiz…</p></div>`;
    const rows = await Q.load();
    const themes = [...new Set(rows.map((x) => x.t))];
    const hist = LS.get(Q.hist, []) || [];
    app.innerHTML = crsHero(Q.title, Q.sub(rows.length), "Quiz") +
      `<div class="card study"><form id="cgqForm">
        <label for="cgTh">${Q.lbl}</label><select id="cgTh"><option value="">${Q.all} (${rows.length} questions)</option>${themes.map((t) => `<option value="${esc(t)}">${esc(t)} (${rows.filter((x) => x.t === t).length})</option>`).join("")}</select>
        <label for="cgN">Nombre de questions</label><select id="cgN">${[10, 20, 30].map((n) => `<option ${n === 10 ? "selected" : ""}>${n}</option>`).join("")}</select>
        <p class="hint">Choisis la bonne réponse parmi 4. Après chaque réponse, tu vois la bonne réponse et, si besoin, une explication. Pour réviser avant, ouvre les <a href="${C0.base}">${Q.fiches}</a>.</p>
        <button class="btn btn-primary btn-block" style="margin-top:14px">Lancer le quiz</button></form></div>
      ${hist.length ? `<div class="card" style="margin-top:14px"><h3 style="margin:0 0 8px">Mes derniers quiz</h3><div class="table-wrap"><table class="t"><tr><th>Date</th><th>${Q.lbl}</th><th>Score</th></tr>${hist.slice(0, 8).map((h) => `<tr><td>${esc(new Date(h.at).toLocaleDateString("fr-FR"))}</td><td>${esc(h.t || Q.all)}</td><td><b>${h.ok}/${h.n}</b></td></tr>`).join("")}</table></div></div>` : ""}`;
  }
  async function startCgq(ev) {
    ev.preventDefault();
    const Q = QZ[QZK], rows = await Q.load().catch(() => []); if (!rows.length) return toast("Quiz indisponible pour le moment.", "err");
    const t = document.getElementById("cgTh").value, n = Number(document.getElementById("cgN").value) || 10;
    const pool = t ? rows.filter((x) => x.t === t) : rows;
    const used = new Set(), items = [];          // un même sigle n'apparaît qu'une fois par quiz
    for (const q of shuffle(pool)) { const key = QZK === "lx" ? String(q.id).slice(1) : q.id; if (used.has(key)) continue; used.add(key); items.push({ q, options: shuffle([q.a].concat(q.w)), chosen: null, ok: null }); if (items.length >= n) break; }
    qzSet({ t, items, i: 0, finished: false });
    track(Q.code, "quiz");
    drawCgq(); window.scrollTo(0, 0);
  }
  function drawCgq() {
    const Q = QZ[QZK], z = qzSt(), it = z.items[z.i];
    if (z.finished) return drawCgqEnd();
    const answered = it.chosen !== null, score = z.items.filter((x) => x.ok).length;
    app.innerHTML = crsHero(Q.title, "Question " + (z.i + 1) + " sur " + z.items.length + " · score actuel " + score, "Quiz") +
      `<div class="study"><div class="bar" style="margin-bottom:14px"><i style="width:${((z.i + 1) / z.items.length) * 100}%"></i></div>
      <article class="qcard"><div class="qmeta"><span class="badge acc">${esc(it.q.t)}</span><span class="muted small">${z.i + 1} / ${z.items.length}</span></div>
      <div class="qtext">${esc(it.q.q)}</div>
      <div class="choices">${it.options.map((o, k) => { let cls = "choice"; if (answered) { if (o === it.q.a) cls += " good"; else if (k === it.chosen) cls += " bad"; }
        return `<button class="${cls}" data-act="cg-pick" data-k="${k}" ${answered ? "disabled" : ""}><span class="letter">${"ABCD"[k]}</span><span class="ctext">${esc(o)}</span></button>`; }).join("")}</div>
      ${answered ? `<div class="feedback ${it.ok ? "ok" : "bad"}">${it.ok ? "✓ Bonne réponse !" : "✗ La bonne réponse est : " + esc(it.q.a)}</div>${it.q.e ? `<div class="answer">${esc(it.q.e)}</div>` : ""}` : ""}</article>
      <div class="nav-q"><button class="btn btn-ghost" data-act="cg-quit">Abandonner</button>${answered ? `<button class="btn btn-primary" data-act="cg-next">${z.i < z.items.length - 1 ? "Question suivante →" : "Voir mon résultat"}</button>` : ""}</div></div>`;
  }
  function drawCgqEnd() {
    const Q = QZ[QZK], z = qzSt(), ok = z.items.filter((x) => x.ok).length, pct = Math.round(ok * 100 / z.items.length), wrong = z.items.filter((x) => !x.ok);
    if (!z.saved) { const h = LS.get(Q.hist, []) || []; h.unshift({ at: Date.now(), t: z.t, n: z.items.length, ok }); LS.set(Q.hist, h.slice(0, 20)); z.saved = true; }
    const verdict = pct >= 80 ? Q.verdict[0] : pct >= 60 ? "Bon résultat, continue ainsi." : pct >= 40 ? "Pas mal, relis les fiches pour progresser." : Q.verdict[1];
    app.innerHTML = crsHero("Résultat du quiz", verdict, "Quiz") +
      `<div class="study"><div class="card center"><div class="score-ring" style="--p:${pct}"><div>${pct}%</div></div><h2>${ok} / ${z.items.length} bonnes réponses</h2>
      <div class="row" style="justify-content:center"><button class="btn btn-primary" data-act="cg-again">Nouveau quiz</button><a class="btn btn-ghost" href="${COURSES[Q.code].base}">Lire les fiches</a></div></div>
      ${wrong.length ? `<div class="card" style="margin-top:14px"><h3 style="margin:0 0 8px">À retenir (${wrong.length})</h3>${wrong.map((x) => `<div class="review-item"><b>${esc(x.q.q)}</b><div class="answer">${esc(x.q.a)}${x.q.e ? "<br><small>" + esc(x.q.e) + "</small>" : ""}</div></div>`).join("")}</div>` : ""}</div>`;
  }
  function cgqAction(act, el) {
    if (act === "cg-again") { qzSet(null); return route(); }
    const z = qzSt(); if (!z) return;
    const it = z.items[z.i];
    if (act === "cg-pick" && it.chosen === null) { it.chosen = Number(el.dataset.k); it.ok = it.options[it.chosen] === it.q.a; trackActivity(1); }
    if (act === "cg-next") { if (z.i < z.items.length - 1) z.i++; else z.finished = true; }
    if (act === "cg-quit") { if (!confirm("Abandonner ce quiz ?")) return; qzSet(null); return route(); }
    drawCgq(); window.scrollTo(0, 0);
  }

  /* ----- Question du jour : la même pour tout le monde, une par jour, sur la page d'accueil ----- */
  const dayNo = (s) => Math.floor(new Date(s + "T12:00:00").getTime() / 86400000);
  /* Tirage pseudo-aléatoire reproductible (même question et même ordre pour tous, le même jour).
     Le numéro du jour est d'abord brassé et les premiers tirages sont jetés : sans cela, les numéros de jour
     voisins donnaient toujours le même premier tirage et la bonne réponse finissait toujours en dernière position. */
  function seeded(seed) {
    let x = (Math.imul(seed ^ 0x5bd1e995, 2654435761) >>> 0) % 2147483647; if (x <= 0) x += 2147483646;
    const r = () => (x = x * 16807 % 2147483647) / 2147483647;
    for (let k = 0; k < 8; k++) r();
    return r;
  }
  /* Déjà répondu aujourd'hui : la carte n'est plus affichée (elle revient demain avec une nouvelle question) */
  function qdjSlot() {
    if (!cgqOk() || (LS.get("qdj", {}) || {}).date === today()) return "";
    return `<section class="card qdj" id="qdj" aria-label="Question du jour"><p class="muted small center">Chargement de la question du jour…</p></section>`;
  }
  function qdjHide() {
    clearTimeout(qdjHide.t);
    const b = document.getElementById("qdj"); if (!b) return;
    b.style.transition = "opacity .4s"; b.style.opacity = "0"; setTimeout(() => b.remove(), 420);
  }
  async function qdjFill(fresh) {
    const box = document.getElementById("qdj"); if (!box) return;
    let rows; try { rows = await cgqLoad(); } catch (e) { box.remove(); return; }
    const t = today(), dn = dayNo(t), q = rows[(dn * 37) % rows.length];
    const rnd = seeded(dn), opts = [q.a].concat(q.w);
    for (let i = opts.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [opts[i], opts[j]] = [opts[j], opts[i]]; }
    const st = LS.get("qdj", {}) || {}, done = st.date === t ? st : null;
    if (done && !fresh) { box.remove(); return; }       // déjà répondu (autre onglet, retour sur la page…) : on masque
    const serie = st.date === t || st.date === qdjYesterday() ? (st.streak || 0) : 0;
    box.dataset.id = q.id;
    box.innerHTML = `<div class="row between"><span class="label-up" style="margin:0">❓ QUESTION DU JOUR</span>${serie ? `<span class="small"><b>🔥 ${serie} jour${serie > 1 ? "s" : ""}</b> d'affilée</span>` : ""}</div>
      <div class="qtext" style="margin-top:6px">${esc(q.q)}</div>
      <div class="choices">${opts.map((o, k) => { let cls = "choice"; if (done) { if (o === q.a) cls += " good"; else if (k === done.k) cls += " bad"; }
        return `<button class="${cls}" data-act="qdj-pick" data-k="${k}" data-ok="${o === q.a ? 1 : 0}" ${done ? "disabled" : ""}><span class="letter">${"ABCD"[k]}</span><span class="ctext">${esc(o)}</span></button>`; }).join("")}</div>
      ${done ? `<div class="feedback ${done.ok ? "ok" : "bad"}">${done.ok ? "✓ Bravo, bonne réponse !" : "✗ La bonne réponse est : " + esc(q.a)}</div>${q.e ? `<p class="small muted">${esc(q.e)}</p>` : ""}
        <div class="row between" style="margin-top:8px"><span class="small muted">Nouvelle question demain. Cette carte va disparaître.</span><span class="row" style="gap:6px"><a class="btn btn-soft btn-sm" href="#/culture/quiz">Faire un quiz →</a><button type="button" class="btn btn-ghost btn-sm" data-act="qdj-close">✓ OK</button></span></div>` : `<p class="small muted" style="margin:8px 0 0">Une question de culture générale par jour : réponds pour garder ta série.</p>`}`;
    if (done) { clearTimeout(qdjHide.t); qdjHide.t = setTimeout(qdjHide, 10000); }   // le temps de lire la correction
  }
  function qdjYesterday() { const d = new Date(); d.setDate(d.getDate() - 1); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); }
  function qdjPick(el) {
    const t = today(), st = LS.get("qdj", {}) || {};
    if (st.date === t) return;
    const streakN = st.date === qdjYesterday() ? (st.streak || 0) + 1 : 1;
    LS.set("qdj", { date: t, k: Number(el.dataset.k), ok: el.dataset.ok === "1", streak: streakN, best: Math.max(streakN, st.best || 0) });
    trackActivity(1); track("CULTURE-GEN", "quiz");
    qdjFill(true);
  }

  /* ------------------------------------------------------------------ */
  /* ANNONCES : message de l'administrateur affiché sur tous les comptes */
  /* 4 types : information, Oui / Non, choix multiple, réponse libre.    */
  /* L'annonce reste à l'écran tant que le candidat n'a pas répondu ;    */
  /* toutes les vérifications sont refaites par le serveur (RPC).        */
  /* ------------------------------------------------------------------ */
  (function () {
    const st = document.createElement("style");
    st.textContent = ".lka-box{text-align:center;max-width:440px}.lka-badge{width:64px;height:64px;border-radius:50%;display:grid;place-items:center;margin:0 auto 12px}.lka-kick{margin:0 0 6px;font-size:.72rem;font-weight:800;letter-spacing:.14em}.lka-k-info .lka-badge{background:#fff7e6;color:#7a4b00}.lka-k-info .lka-kick{color:#7a4b00}.lka-k-yes_no .lka-badge{background:#e8efff;color:#1f4fa8}.lka-k-yes_no .lka-kick{color:#1f4fa8}.lka-k-choice .lka-badge{background:#ecfdf3;color:#13804a}.lka-k-choice .lka-kick{color:#13804a}.lka-k-text .lka-badge{background:#fff4f8;color:#8a3a57}.lka-k-text .lka-kick{color:#8a3a57}.lka-box h2{margin:0 0 8px;font-size:1.35rem;line-height:1.25}.lka-body{margin:0 0 6px;color:#3d4b61;line-height:1.55;white-space:pre-line}.lka-meta{margin:0;font-size:.78rem;color:#5b6b82}.lka-btns{display:grid;gap:10px;margin-top:16px}.lka-yn{min-height:52px;border:2px solid #1f4fa8;border-radius:14px;background:#fff;color:#1f4fa8;font:inherit;font-size:1rem;font-weight:700;cursor:pointer}.lka-yn:hover{background:#f0f5ff}.lka-yn:disabled,.lka-opt:disabled{opacity:.6;cursor:default}.lka-opt{display:flex;align-items:center;gap:12px;width:100%;min-height:52px;padding:10px 16px;border:2px solid #e3e8f0;border-radius:14px;background:#fff;font:inherit;font-weight:600;color:#0b1f3a;text-align:left;cursor:pointer}.lka-opt i{flex:none;width:20px;height:20px;border-radius:50%;border:2px solid #9aa8bd;box-sizing:border-box}.lka-opt[aria-checked=\"true\"]{border-color:#1f4fa8;background:#f0f5ff;font-weight:700}.lka-opt[aria-checked=\"true\"] i{border:6px solid #1f4fa8}.lka-txt{text-align:left;margin-top:16px}.lka-txt label{font-weight:700;font-size:.85rem}.lka-txt textarea{width:100%;box-sizing:border-box;min-height:110px;margin-top:6px;padding:12px 14px;border:2px solid #c9d4e5;border-radius:14px;font:inherit;line-height:1.5;resize:vertical}.lka-txt textarea:focus{border-color:#1f4fa8;outline:none}.lka-cnt{display:block;text-align:right;font-size:.78rem;color:#5b6b82;margin-top:4px}.lka-send{min-height:54px;margin-top:14px}.lka-foot{margin:12px 0 0;font-size:.78rem;color:#5b6b82}.lka-res{display:grid;gap:8px;margin:10px 0}.lka-res p{display:flex;justify-content:space-between;gap:10px;margin:0 0 3px;font-size:.9rem}.lka-bar{height:10px;border-radius:6px;background:#e9edf3;overflow:hidden}.lka-bar i{display:block;height:100%;background:#1f4fa8;border-radius:6px}.lka-ans{margin:10px 0 0;padding:10px 12px;border-radius:12px;background:#f5f8ff;border:1px solid #e3e8f0}";
    document.head.appendChild(st);
  })();
  const LKA = { uid: null, list: null, at: 0, busy: false, cur: null, pick: null, preview: false };
  const LKA_TXT_MAX = 500;
  const LKA_K = {
    info:   { kick: "ANNONCE", ic: "bell" },
    yes_no: { kick: "TON AVIS COMPTE", ic: "check" },
    choice: { kick: "QUESTION RAPIDE", ic: "list" },
    text:   { kick: "À TOI LA PAROLE", ic: "chat" }
  };
  const LKA_LABEL = { info: "Information", yes_no: "Oui / Non", choice: "Choix multiple", text: "Réponse libre" };
  const LKA_FIXED = { info: ["J'ai compris"], yes_no: ["Oui", "Non"], text: [] };
  const lkaOk = () => !!(configured && S.session && S.profile && !isAdmin() && !S.offline && !S.profile.is_blocked && !S.deviceBlocked && !S.profile.must_change_password);
  // pas pendant un examen ou un quiz en cours, ni par-dessus une autre fenêtre
  const lkaBusyScreen = () => exRunning() || (S.quiz && !S.quiz.finished && parts()[2] === "quiz") || !!document.querySelector("#welOverlay,#recOverlay,#lkaOverlay,#trialNews,#reportBox,.inst-overlay:not([hidden])");
  const lkaDrop = (id) => { if (LKA.list) LKA.list = LKA.list.filter((x) => x.id !== id); };

  async function lkaLoad(force) {
    if (!lkaOk()) return [];
    if (LKA.uid !== S.session.user.id) { LKA.uid = S.session.user.id; LKA.list = null; }
    if (!force && LKA.list && Date.now() - LKA.at < 120000) return LKA.list;
    try {
      const { data, error } = await sb.rpc("lk_my_announcements");
      if (!error) { LKA.list = data || []; LKA.at = Date.now(); }
    } catch (e) { /* réseau : nouvel essai plus tard */ }
    return LKA.list || [];
  }
  async function lkaShow(force) {
    if (LKA.busy || !lkaOk() || lkaBusyScreen()) return false;
    LKA.busy = true;
    try {
      const list = await lkaLoad(force);
      if (!list.length || !lkaOk() || lkaBusyScreen()) return false;
      lkaRender(list[0], false);
      return true;
    } finally { LKA.busy = false; }
  }
  function lkaRender(a, preview) {
    lkaClose(true);
    const k = LKA_K[a.kind] || LKA_K.info, opts = Array.isArray(a.options) ? a.options : [];
    LKA.cur = a; LKA.pick = null; LKA.preview = !!preview;
    let ans;
    if (a.kind === "choice") ans = `<div class="lka-btns" role="radiogroup" aria-labelledby="lkaT">${opts.map((o, i) => `<button type="button" class="lka-opt" role="radio" aria-checked="false" data-act="lka-pick" data-i="${i}"><i aria-hidden="true"></i><span>${esc(o)}</span></button>`).join("")}</div>
        <button type="button" class="btn btn-primary btn-block lka-send" data-act="lka-send" disabled>Valider ma réponse</button>`;
    else if (a.kind === "text") ans = `<div class="lka-txt"><label for="lkaTxt">Ta réponse</label><textarea id="lkaTxt" maxlength="${LKA_TXT_MAX}" rows="4" placeholder="Écris ta réponse ici…"></textarea><span class="lka-cnt" id="lkaCnt">0 / ${LKA_TXT_MAX}</span></div>
        <button type="button" class="btn btn-primary btn-block lka-send" data-act="lka-send" disabled>Envoyer ma réponse</button>`;
    else if (a.kind === "yes_no") ans = `<div class="lka-btns">${opts.map((o, i) => `<button type="button" class="lka-yn" data-act="lka-ans" data-i="${i}">${esc(o)}</button>`).join("")}</div>`;
    else ans = `<button type="button" class="btn btn-primary btn-block lka-send" data-act="lka-ans" data-i="0">${esc(opts[0] || "J'ai compris")}</button>`;
    const foot = preview ? "Aperçu : rien n'est envoyé." : a.kind === "info" ? "" : "Réponds pour continuer · une seule réponse possible";
    const day = new Date(a.created_at || Date.now()).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });
    const box = document.createElement("div");
    box.id = "lkaOverlay"; box.className = "wel-overlay";
    box.innerHTML = `<div class="wel-box lka-box lka-k-${esc(a.kind)}" role="dialog" aria-modal="true" aria-labelledby="lkaT">
      <div class="lka-badge" aria-hidden="true">${icon(k.ic, 30)}</div>
      <p class="lka-kick">${k.kick}</p>
      <h2 id="lkaT">${esc(a.title)}</h2>
      ${a.body ? `<p class="lka-body">${esc(a.body)}</p>` : ""}
      <p class="lka-meta">${esc(day)} · Équipe LUKOS</p>
      ${ans}
      ${foot ? `<p class="lka-foot">${foot}</p>` : ""}
      <p class="msg err" id="lkaMsg" hidden></p>
      ${preview ? `<button type="button" class="wel-later" data-act="lka-close">Fermer l'aperçu</button>` : ""}</div>`;
    document.body.appendChild(box);
    document.documentElement.classList.add("inst-lock");
    const t = box.querySelector("#lkaTxt");
    if (t) t.addEventListener("input", () => {
      box.querySelector("#lkaCnt").textContent = t.value.length + " / " + LKA_TXT_MAX;
      box.querySelector('[data-act="lka-send"]').disabled = t.value.trim().length < 2;
    });
    const f = box.querySelector("textarea, button:not([disabled])"); if (f) f.focus();
  }
  function lkaClose(silent) {
    const o = document.getElementById("lkaOverlay"); if (o) o.remove();
    if (!document.querySelector("#welOverlay,#recOverlay,.inst-overlay:not([hidden])")) document.documentElement.classList.remove("inst-lock");
    if (!silent) { LKA.cur = null; LKA.preview = false; }
  }
  function lkaSendState(box) {
    const a = LKA.cur, s = box && box.querySelector('[data-act="lka-send"]'); if (!a || !s) return;
    const t = box.querySelector("#lkaTxt");
    s.disabled = a.kind === "choice" ? LKA.pick == null : a.kind === "text" ? !t || t.value.trim().length < 2 : false;
  }
  async function lkaSend(val) {
    const a = LKA.cur, box = document.getElementById("lkaOverlay"); if (!a || !box) return;
    if (val == null || val === "" || (a.kind === "text" && val.length < 2)) return;
    if (LKA.preview) { lkaClose(); toast("Aperçu : la réponse « " + trunc(String(val), 60) + " » n'a pas été envoyée."); return; }
    const msg = box.querySelector("#lkaMsg"), ctrls = box.querySelectorAll("button, textarea");
    ctrls.forEach((b) => (b.disabled = true)); msg.hidden = true;
    try {
      const { error } = await sb.rpc("lk_answer_announcement", { p_id: a.id, p_choice: val });
      if (error) throw error;
    } catch (e) {
      // annonce arrêtée ou terminée entre-temps : on la retire simplement
      if (/introuvable|terminée/i.test(String((e && e.message) || ""))) { lkaDrop(a.id); lkaClose(); setTimeout(() => lkaShow(false), 600); return; }
      msg.textContent = errText(e); msg.hidden = false;
      ctrls.forEach((b) => (b.disabled = false)); lkaSendState(box);
      return;
    }
    lkaDrop(a.id); lkaClose();
    if (a.kind !== "info") toast("Merci pour ta réponse !", "ok");
    setTimeout(() => lkaShow(false), 700);       // annonce suivante, s'il y en a une
  }
  const lkaRun = (p) => { Promise.resolve(p).catch((e) => toast(errText(e), "err")); return true; };
  function lkaClick(act, el) {
    if (act === "t3-ok") { t3Hide(); return true; }
    if (!/^lka-/.test(act)) return false;
    if (act === "lka-pick") {
      document.querySelectorAll("#lkaOverlay .lka-opt").forEach((b) => b.setAttribute("aria-checked", String(b === el)));
      LKA.pick = Number(el.dataset.i); lkaSendState(document.getElementById("lkaOverlay")); return true;
    }
    if (act === "lka-ans") return lkaRun(lkaSend(((LKA.cur && LKA.cur.options) || [])[Number(el.dataset.i)]));
    if (act === "lka-send") {
      const a = LKA.cur; if (!a) return true;
      if (a.kind === "text") { const t = document.getElementById("lkaTxt"); return lkaRun(lkaSend(t ? t.value.trim() : "")); }
      return lkaRun(lkaSend((a.options || [])[LKA.pick]));
    }
    if (act === "lka-close") { lkaClose(); return true; }
    if (act === "lka-ad-preview") { lkaPreview(); return true; }
    if (act === "lka-ad-stop" || act === "lka-ad-start") return lkaRun(lkaSetActive(el.dataset.id, act === "lka-ad-start"));
    if (act === "lka-ad-del") return lkaRun(lkaDelete(el.dataset.id));
    if (act === "lka-ad-resp") return lkaRun(lkaResponses(el));
    return false;
  }
  // nouvelles annonces publiées pendant que l'application est ouverte : vérifiées toutes les 5 min
  setInterval(() => { if (document.visibilityState === "visible") lkaShow(true); }, 5 * 60000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) setTimeout(() => lkaShow(false), 1500); });

  /* ----- Annonces : espace administration ----- */
  async function adAnnonces(body) {
    const [{ data, error }, t3] = await Promise.all([sb.rpc("lk_admin_announcements"), sb.rpc("lk_admin_top3").then((r) => (r.error ? null : r.data), () => null)]);
    if (error) { body.innerHTML = `<div class="card"><p class="msg err">${/lk_admin_announcements|function/i.test(error.message || "") ? "Les annonces ne sont pas encore installées dans Supabase." : esc(errText(error))}</p></div>`; return; }
    const list = data || [];
    const kindOpts = Object.entries(LKA_LABEL).map(([v, l]) => `<option value="${v}">${l}</option>`).join("");
    const examOpts = `<option value="">Tous les candidats</option>` + S.exams.map((e) => `<option value="${esc(e.code)}">Inscrits ${esc(e.name)} seulement</option>`).join("");
    body.innerHTML = `${t3 ? t3AdminHtml(t3, list) : ""}<form class="card" id="lkaForm" novalidate>
        <h3 style="margin-top:0">Nouvelle annonce</h3>
        <label for="lkaKind">Type d'annonce</label><select id="lkaKind">${kindOpts}</select>
        <p class="hint" id="lkaKindHint"></p>
        <label for="lkaTitle">Titre</label><input id="lkaTitle" maxlength="120" required placeholder="Ex. : Top 3 de la semaine">
        <label for="lkaBody">Message (facultatif)</label><textarea id="lkaBody" maxlength="2000" rows="4" placeholder="Ex. : Veux-tu qu'on affiche chaque fin de semaine le top 3 des candidats les plus assidus ?"></textarea>
        <div id="lkaOptsWrap" hidden><label for="lkaOpts">Réponses proposées (une par ligne, de 2 à 6)</label><textarea id="lkaOpts" rows="4" placeholder="Samedi matin&#10;Samedi soir&#10;Dimanche"></textarea></div>
        <label for="lkaExam">Destinataires</label><select id="lkaExam">${examOpts}</select>
        <label for="lkaEnd">Date de fin (facultatif)</label><input id="lkaEnd" type="datetime-local">
        <div class="row" style="margin-top:14px"><button type="button" class="btn btn-ghost" data-act="lka-ad-preview">Aperçu</button><button class="btn btn-primary">Publier l'annonce</button></div>
        <div class="msg" id="lkaFormMsg"></div></form>
      <div class="label-up" style="margin-top:18px">ANNONCES (${list.length})</div>
      ${list.length ? list.map(lkaAdCard).join("") : `<div class="card center"><p class="muted" style="margin:0">Aucune annonce pour l'instant.</p></div>`}`;
    const sel = document.getElementById("lkaKind");
    const hints = { info: "Un seul bouton « J'ai compris ». Idéal pour annoncer une mise à jour.", yes_no: "Deux boutons : « Oui » et « Non ».", choice: "Le candidat choisit une réponse parmi celles que tu écris.", text: "Le candidat écrit sa réponse (" + LKA_TXT_MAX + " caractères maximum)." };
    const upd = () => { document.getElementById("lkaOptsWrap").hidden = sel.value !== "choice"; document.getElementById("lkaKindHint").textContent = hints[sel.value] || ""; };
    sel.addEventListener("change", upd); upd();
    t3AdminBind();
  }
  function lkaAdCard(a) {
    const now = Date.now(), ended = a.ends_at && new Date(a.ends_at).getTime() <= now, later = new Date(a.starts_at).getTime() > now;
    const st = !a.is_active ? ["bad", "ARRÊTÉE"] : ended ? ["", "TERMINÉE"] : later ? ["warn", "PROGRAMMÉE"] : ["ok", "EN COURS"];
    const id = Number(a.id), n = Number(a.responses || 0), aud = Number(a.audience || 0), pc = (x, t) => (t ? Math.round(x * 100 / t) : 0);
    const res = a.kind === "text" ? "" : `<div class="lka-res">${(a.results || []).map((r) => `<div><p><span>${esc(r.choice)}</span><b>${Number(r.n)} · ${pc(Number(r.n), n)} %</b></p><div class="lka-bar"><i style="width:${pc(Number(r.n), n)}%"></i></div></div>`).join("")}</div>`;
    return `<div class="card" style="margin-bottom:12px">
      <div><b>${esc(a.title)}</b> <span class="badge ${st[0]}">${st[1]}</span>
        <div class="small muted">${esc(LKA_LABEL[a.kind] || a.kind)} · ${a.exam_code ? "Inscrits " + esc(examName(a.exam_code)) : "Tous les candidats"} · créée le ${esc(fmtDate(a.created_at))}${a.ends_at ? " · fin le " + esc(fmtDate(a.ends_at)) : ""}</div></div>
      ${a.body ? `<p class="small" style="white-space:pre-line">${esc(a.body)}</p>` : ""}
      <p style="margin:10px 0 0"><b>${n}</b> réponse(s) sur <b>${aud}</b> candidat(s) concerné(s) · ${pc(n, aud)} %</p>
      ${res}
      <div id="lkaDet${id}" hidden></div>
      <div class="row" style="margin-top:10px">
        ${n ? `<button class="btn btn-sm btn-ghost" data-act="lka-ad-resp" data-id="${id}" data-kind="${esc(a.kind)}">${a.kind === "text" ? "Lire les réponses" : "Voir qui a répondu"}</button>` : ""}
        ${a.is_active ? `<button class="btn btn-sm btn-ghost" data-act="lka-ad-stop" data-id="${id}">Arrêter</button>` : `<button class="btn btn-sm btn-ghost" data-act="lka-ad-start" data-id="${id}">Relancer</button>`}
        <button class="btn btn-sm btn-bad" data-act="lka-ad-del" data-id="${id}">Supprimer</button></div></div>`;
  }
  function lkaFormVals() {
    const v = (id) => document.getElementById(id).value;
    const kind = v("lkaKind"), title = v("lkaTitle").trim(), body = v("lkaBody").trim();
    const opts = kind === "choice" ? v("lkaOpts").split("\n").map((s) => s.trim()).filter(Boolean) : null;
    const end = v("lkaEnd") ? new Date(v("lkaEnd")) : null;
    if (!title) return { err: "Écris un titre." };
    if (kind === "choice" && (opts.length < 2 || opts.length > 6)) return { err: "Écris entre 2 et 6 réponses, une par ligne." };
    if (kind === "choice" && opts.some((o) => o.length > 80)) return { err: "Chaque réponse doit faire 80 caractères au maximum." };
    if (kind === "choice" && new Set(opts.map((o) => o.toLowerCase())).size !== opts.length) return { err: "Deux réponses proposées sont identiques." };
    if (end && !(end.getTime() > Date.now())) return { err: "La date de fin doit être dans le futur." };
    return { kind, title, body, opts, exam: v("lkaExam") || null, end };
  }
  function lkaPreview() {
    const f = lkaFormVals(), m = document.getElementById("lkaFormMsg");
    if (f.err) { m.className = "msg err"; m.textContent = f.err; return; }
    m.className = "msg"; m.textContent = "";
    lkaRender({ id: 0, title: f.title, body: f.body, kind: f.kind, options: f.opts || LKA_FIXED[f.kind], created_at: new Date().toISOString() }, true);
  }
  async function lkaCreate(ev) {
    ev.preventDefault();
    const f = lkaFormVals(), m = document.getElementById("lkaFormMsg");
    if (f.err) { m.className = "msg err"; m.textContent = f.err; return; }
    const who = f.exam ? "aux inscrits " + examName(f.exam) : "à tous les candidats";
    if (!confirm("Publier cette annonce ?\nElle s'affichera " + who + " jusqu'à ce qu'ils répondent.")) return;
    const btn = ev.target.querySelector("button.btn-primary"); if (btn) btn.disabled = true;
    m.className = "msg"; m.textContent = "Publication…";
    const { error } = await sb.rpc("lk_admin_save_announcement", { p_id: null, p_title: f.title, p_body: f.body || null, p_kind: f.kind, p_options: f.opts, p_exam: f.exam, p_starts: null, p_ends: f.end ? f.end.toISOString() : null, p_active: true });
    if (btn) btn.disabled = false;
    if (error) { m.className = "msg err"; m.textContent = errText(error); return; }
    toast("Annonce publiée ✓", "ok");
    const body = document.getElementById("adminBody"); if (body) await adAnnonces(body);
  }
  async function lkaResponses(el) {
    const box = document.getElementById("lkaDet" + Number(el.dataset.id)); if (!box) return;
    if (!box.hidden) { box.hidden = true; return; }
    box.hidden = false; box.innerHTML = `<p class="small muted">Chargement…</p>`;
    const { data, error } = await sb.rpc("lk_admin_announcement_responses", { p_id: Number(el.dataset.id) });
    if (error) { box.innerHTML = `<p class="msg err">${esc(errText(error))}</p>`; return; }
    const L = data || [];
    if (!L.length) { box.innerHTML = `<p class="small muted">Aucune réponse.</p>`; return; }
    box.innerHTML = el.dataset.kind === "text"
      ? L.map((r) => `<div class="lka-ans"><div class="small muted"><b>${esc(r.name)}</b>${r.service ? " · " + esc(serviceLabel(r.service)) : ""} · ${esc(phonePretty(r.phone))} · ${esc(fmtDate(r.at))}</div><p style="margin:6px 0 0;white-space:pre-line">${esc(r.choice)}</p></div>`).join("")
      : `<div class="table-wrap"><table class="t"><tr><th>Candidat</th><th>Corps</th><th>Téléphone</th><th>Réponse</th><th>Date</th></tr>${L.map((r) => `<tr><td>${esc(r.name)}</td><td>${esc(serviceLabel(r.service) || "—")}</td><td>${esc(phonePretty(r.phone))}</td><td><b>${esc(r.choice)}</b></td><td class="small">${esc(fmtDate(r.at))}</td></tr>`).join("")}</table></div>`;
  }
  async function lkaSetActive(id, on) {
    if (!on && !confirm("Arrêter cette annonce ?\nElle ne s'affichera plus. Les réponses déjà reçues sont conservées.")) return;
    const { error } = await sb.rpc("lk_admin_set_announcement_active", { p_id: Number(id), p_active: on });
    if (error) return toast(errText(error), "err");
    toast(on ? "Annonce relancée." : "Annonce arrêtée.", "ok");
    const body = document.getElementById("adminBody"); if (body) await adAnnonces(body);
  }
  async function lkaDelete(id) {
    if (!confirm("Supprimer définitivement cette annonce et toutes ses réponses ?")) return;
    const { error } = await sb.rpc("lk_admin_delete_announcement", { p_id: Number(id) });
    if (error) return toast(errText(error), "err");
    toast("Annonce supprimée.", "ok");
    const body = document.getElementById("adminBody"); if (body) await adAnnonces(body);
  }

  /* ------------------------------------------------------------------ */
  /* TOP 3 DE LA SEMAINE : carte sur la page « Parcours », activée par   */
  /* l'admin ; nom et corps uniquement (jamais le téléphone). Le bouton  */
  /* « OK » (ou ✕) la masque sur ce téléphone jusqu'au lundi suivant.    */
  /* ------------------------------------------------------------------ */
  (function () {
    const st = document.createElement("style");
    st.textContent = ".t3-card{background:#0b1f3a;color:#fff;border-radius:20px;padding:18px;margin:0 0 16px}.t3-head{display:flex;align-items:center;gap:12px}.t3-head>div{flex:1;min-width:0}.t3-ic{width:44px;height:44px;border-radius:12px;background:#f5c26b;color:#0b1f3a;display:grid;place-items:center;flex:none}.t3-kick{margin:0;font-size:.7rem;font-weight:800;letter-spacing:.14em;color:#f5c26b}.t3-card h2{margin:2px 0 0;font-size:1.05rem;line-height:1.3;color:#fff}.t3-x{flex:none;width:44px;height:44px;border:0;border-radius:12px;background:transparent;color:#c9d4e5;font-size:1.1rem;cursor:pointer}.t3-x:hover{background:rgba(255,255,255,.08)}.t3-list{list-style:none;margin:14px 0;padding:0;display:grid;gap:8px}.t3-list li{display:flex;align-items:center;gap:12px;padding:10px 12px;border-radius:14px;background:rgba(255,255,255,.06);border:1px solid transparent}.t3-list li.t3-r1{background:rgba(245,194,107,.16);border-color:rgba(245,194,107,.55)}.t3-n{width:32px;height:32px;border-radius:50%;display:grid;place-items:center;font-weight:800;color:#0b1f3a;flex:none;background:#c9d4e5}.t3-r1 .t3-n{background:#f5c26b}.t3-r3 .t3-n{background:#d9a273}.t3-who{flex:1;min-width:0}.t3-who b{display:block;color:#fff;overflow-wrap:anywhere}.t3-who small{display:block;color:#c9d4e5}.t3-st{text-align:right;white-space:nowrap;font-size:.8rem}.t3-st b{display:block;color:#fff}.t3-r1 .t3-st b{color:#f5c26b}.t3-st small{display:block;color:#c9d4e5}.t3-foot{margin:0 0 12px;font-size:.78rem;line-height:1.5;color:#c9d4e5}.t3-ok{display:block;width:100%;background:#f5c26b;color:#0b1f3a;border:0;font-weight:800;min-height:48px}.t3-sw{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:12px 14px;border-radius:14px;border:2px solid #e3e8f0;cursor:pointer;margin:12px 0}.t3-sw.on{border-color:#13804a;background:#ecfdf3}.t3-sw small{display:block}.t3-sw input{width:24px;height:24px;flex:none;accent-color:#13804a}";
    document.head.appendChild(st);
  })();
  const T3 = { at: 0, data: null, uid: null };
  const T3_IC = '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 21h8"/><path d="M12 17v4"/><path d="M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M17 5h3v2a3 3 0 0 1-3 3"/><path d="M7 5H4v2a3 3 0 0 0 3 3"/></svg>';
  const t3Min = (m) => { m = Number(m) || 0; const h = Math.floor(m / 60), r = m % 60; return h ? h + " h " + String(r).padStart(2, "0") : r + " min"; };
  function t3Week(s, e) {
    const a = new Date(s + "T12:00:00"), b = new Date(e + "T12:00:00");
    const m = (d) => d.toLocaleDateString("fr-FR", { month: "short" }).replace(".", "");
    return "Du lundi " + a.getDate() + (a.getMonth() !== b.getMonth() ? " " + m(a) : "") + " au dimanche " + b.getDate() + " " + m(b) + ".";
  }
  function t3Html(d) {
    return `<section class="t3-card" aria-labelledby="t3T">
      <div class="t3-head"><span class="t3-ic">${T3_IC}</span><div><p class="t3-kick">TOP 3 DE LA SEMAINE</p><h2 id="t3T">${esc(t3Week(d.start, d.end))}</h2></div>
        <button type="button" class="t3-x" data-act="t3-ok" aria-label="Masquer le top 3 jusqu'à lundi">✕</button></div>
      <ol class="t3-list">${d.rows.map((r) => `<li class="t3-r${Number(r.rank)}"><span class="t3-n">${Number(r.rank)}</span><span class="t3-who"><b>${esc(r.name)}</b><small>${esc(serviceLabel(r.service) || "")}</small></span><span class="t3-st"><b>${Number(r.days)} jour${Number(r.days) > 1 ? "s" : ""}</b><small>${esc(t3Min(r.minutes))}</small></span></li>`).join("")}</ol>
      <p class="t3-foot">Classement : jours de révision dans la semaine, puis temps passé. Reviens chaque jour pour y figurer la semaine prochaine !</p>
      <button type="button" class="btn btn-block t3-ok" data-act="t3-ok">OK</button></section>`;
  }
  async function t3Fill() {
    if (!document.getElementById("t3Slot") || S.offline || !S.session) return;
    if (T3.uid !== S.session.user.id) { T3.uid = S.session.user.id; T3.data = null; }
    if (!T3.data || Date.now() - T3.at > 10 * 60000) {
      try { const { data, error } = await sb.rpc("lk_top3_home"); if (error) return; T3.data = data; T3.at = Date.now(); }
      catch (e) { return; }
    }
    const slot = document.getElementById("t3Slot"), d = T3.data; if (!slot) return;
    slot.innerHTML = d && d.enabled && (d.rows || []).length && LS.get("top3hide", "") !== d.start ? t3Html(d) : "";
  }
  function t3Hide() {
    if (T3.data && T3.data.start) LS.set("top3hide", T3.data.start);   // revient tout seul avec la semaine suivante
    const slot = document.getElementById("t3Slot"); if (slot) slot.innerHTML = "";
  }
  /* Admin : interrupteur + résultat du sondage « Top 3 » (annonce Oui / Non dont le titre contient « Top 3 ») */
  function t3AdminHtml(t, list) {
    const poll = (list || []).find((a) => a.kind === "yes_no" && /top\s*3/i.test(a.title || ""));
    const n = poll ? Number(poll.responses || 0) : 0, pc = (x) => (n ? Math.round(Number(x) * 100 / n) : 0);
    const res = poll
      ? `<p class="small muted" style="margin:10px 0 0">Sondage « ${esc(poll.title)} » · ${n} réponse(s)</p><div class="lka-res">${(poll.results || []).map((r) => `<div><p><span>${esc(r.choice)}</span><b>${Number(r.n)} · ${pc(r.n)} %</b></p><div class="lka-bar"><i style="width:${pc(r.n)}%;background:${r.choice === "Oui" ? "#13804a" : "#9aa8bd"}"></i></div></div>`).join("")}</div>`
      : `<p class="small muted" style="margin:10px 0 0">Aucun sondage trouvé : crée une annonce « Oui / Non » dont le titre contient « Top 3 » pour voir son résultat ici.</p>`;
    const rows = (t.rows || []).length
      ? `<ol style="margin:4px 0 0;padding-left:20px">${t.rows.map((r) => `<li><b>${esc(r.name)}</b>${r.service ? " · " + esc(serviceLabel(r.service)) : ""} · ${Number(r.days)} j · ${esc(t3Min(r.minutes))}</li>`).join("")}</ol>`
      : `<p class="small muted" style="margin:4px 0 0">Pas encore de classement pour cette semaine-là.</p>`;
    return `<section class="card" style="margin-bottom:14px"><h3 style="margin:0">🏆 Top 3 de la semaine</h3>${res}
      <label class="t3-sw ${t.enabled ? "on" : ""}" for="t3On"><span><b>Afficher aux candidats</b><small class="muted">En haut de la page « Parcours », mis à jour chaque lundi</small></span><input type="checkbox" id="t3On" ${t.enabled ? "checked" : ""}></label>
      <p class="small" style="margin:0"><b>${t.enabled ? "Affiché" : "Serait affiché"} cette semaine</b> (${esc(t3Week(t.start, t.end))})</p>${rows}
      <p class="small muted" style="margin:10px 0 0">Nom et corps uniquement, jamais le téléphone.</p></section>`;
  }
  function t3AdminBind() {
    const cb = document.getElementById("t3On"); if (!cb) return;
    cb.addEventListener("change", async () => {
      const on = cb.checked;
      if (!confirm(on ? "Afficher le top 3 de la semaine à tous les candidats ?" : "Ne plus afficher le top 3 aux candidats ?")) { cb.checked = !on; return; }
      cb.disabled = true;
      const { error } = await sb.rpc("lk_admin_set_top3", { p_on: on });
      cb.disabled = false;
      if (error) { cb.checked = !on; return toast(errText(error), "err"); }
      T3.at = 0; toast(on ? "Top 3 affiché aux candidats ✓" : "Top 3 masqué pour tous.", "ok");
      const body = document.getElementById("adminBody"); if (body) await adAnnonces(body);
    });
  }

  /* ------------------------------------------------------------------ */
  /* Événements (délégation, aucun gestionnaire inline)                 */
  /* ------------------------------------------------------------------ */
  document.addEventListener("click", async (ev) => {
    const el = ev.target.closest("[data-act]"); if (!el || el.tagName === "SELECT") return;
    const act = el.dataset.act;
    try {
      if (lkaClick(act, el)) return;
      if (annClick(act, el)) return;
      if (toolsClick(act, el)) return;
      if (act === "reload") return location.reload();
      if (act === "retry-online") { if (!navigator.onLine) return toast("Toujours pas de connexion Internet.", "err"); await leaveOffline(); if (S.offline) toast("Connexion impossible pour le moment.", "err"); return; }
      if (act === "logout") return logout();
      if (/^ct-/.test(act)) return await contribAdmin(act, el);
      if (act === "sug-f") { AD.sugF = el.dataset.f; const b = document.getElementById("adminBody"); if (b) await adSuggestions(b); return; }
      if (act === "sug-read") return await sugAdmin(act, el.dataset.id);
      if (act === "sug-del") { if (!confirm("Supprimer définitivement cette suggestion ?")) return; return await sugAdmin(act, el.dataset.id); }
      if (act === "auth-mode") { S.authMode = el.dataset.mode; return renderAuth(); }
      if (act === "open-exam") return go("#/p/" + el.dataset.exam);
      if (act === "open-course") return go((COURSES[el.dataset.course] || COURSES["RDG-RSA"]).base);
      if (act === "refresh-account") { await loadAccount(); toast(hasAccess(parts()[1]) ? "Parcours activé !" : "Toujours en attente de validation.", hasAccess(parts()[1]) ? "ok" : ""); return route(); }
      if (act === "copy-txt") { ev.preventDefault(); const pm = el.closest(".pm"); if (pm) pm.querySelector("input").checked = true; return copyText(el.dataset.v, el); }
      if (act === "pay-proof") return sendPendingProof(el.dataset.id);
      if (act === "ad-proof") return openProof(el);
      if (act.startsWith("rev-")) return revAction(act, el);
      if (act === "qz-again") { S.quiz = null; return route(); }
      if (act.startsWith("cg-")) return cgqAction(act, el);
      if (act === "qdj-pick") return qdjPick(el);
      if (act === "qdj-close") return qdjHide();
      if (act === "ex-again") { if (exRunning()) return; S.exam = null; return route(); }
      if (act === "exs-self") return exSelf(el);
      if (act.startsWith("ex-")) return exAction(act, el);
      if (act.startsWith("qz-")) return quizAction(act, el);
      if (act === "open-doc") return openDoc(el.dataset.path);
      if (act === "act-go") { const l = document.querySelector(".exam-list"); if (l) l.scrollIntoView({ behavior: "smooth", block: "start" }); return; }
      if (act === "bk-go") return runBackup(el);
      if (act === "rj-reload") return rjRefresh(true);
      if (act === "rj-f") { AD.rjF = el.dataset.f; return rjList(); }
      if (act === "ad-expfilter") { AD.expFilter = el.dataset.f; return drawExpired(); }
      if (act === "ad-exp-all") { document.querySelectorAll(".exp-chk").forEach((c) => (c.checked = el.checked)); return; }
      if (act === "ad-exp-reload") return expReload();
      if (act === "ad-exp-remind") return expRemind([el.dataset.id], true);
      if (act === "ad-exp-remind-sel") return expRemind(expChecked(), false);
      if (act === "ad-exp-del") return expDelete([el.dataset.id]);
      if (act === "ad-exp-del-sel") return expDelete(expChecked());
      if (act === "ad-payfilter") { AD.payFilter = el.dataset.f; return route(); }
      if (act === "ad-peoplefilter") { AD.peopleFilter = el.dataset.f; return drawPeople(); }
      if (act === "ad-pay") return reviewPayment(el.dataset.id, el.dataset.d);
      if (act === "ad-paykind") return setPaymentKind(el.dataset.id, el.dataset.k);
      if (act === "who") return await whoOpened(el.dataset.e, el.dataset.k);
      if (act === "who-close") { const o = document.getElementById("whoOut"); if (o) o.innerHTML = ""; return; }
      if (act === "cu-days") { AD.cuDays = el.dataset.d === "" ? null : Number(el.dataset.d); const o = document.getElementById("whoOut"); if (o) o.innerHTML = ""; return await cuRender(); }
      if (act === "st-more") { document.querySelectorAll(".st-more").forEach((x) => x.classList.remove("st-more")); el.remove(); return; }
      if (act === "ad-receipt") return openReceipt(el.dataset.id);
      if (act === "ad-reload-people") { await loadPeople(); return drawPeople(); }
      if (act === "ad-block") { if (!confirm(el.dataset.v === "1" ? "Bloquer ce compte ? Il perdra tout accès." : "Débloquer ce compte ?")) return; const { error } = await sb.rpc("admin_set_blocked", { p_user: el.dataset.id, p_blocked: el.dataset.v === "1" }); if (error) throw error; toast("Compte mis à jour.", "ok"); await loadPeople(); return drawPeople(); }
      if (act === "ad-del") { if (!confirm("SUPPRESSION DÉFINITIVE du compte, de ses paiements et de sa progression. Continuer ?")) return; const { error } = await sb.rpc("admin_delete_user", { p_user: el.dataset.id }); if (error) throw error; toast("Compte supprimé.", "ok"); await loadPeople(); return drawPeople(); }
      if (act === "ad-import") return runImport();
      if (act === "ad-qedit") return editQuestion(el.dataset.id);
      if (act === "ad-qdel") return deleteQuestion(el.dataset.id);
      if (act === "ad-qreset") { document.getElementById("qForm").reset(); document.getElementById("qId").value = ""; return; }
      if (act === "ad-rename") { const n = prompt("Nouveau nom de la matière :", el.dataset.name); if (!n || !n.trim()) return; const { error } = await sb.rpc("admin_rename_subject", { p_id: Number(el.dataset.id), p_name: n.trim() }); if (error) throw error; toast("Matière renommée.", "ok"); delete S.data[AD.contentExam]; return route(); }
      if (act === "ad-docup") return uploadDoc();
      if (act === "ad-docdel") return deleteDoc(el.dataset.path);
    } catch (e) { toast(errText(e), "err"); }
  });
  document.addEventListener("change", (ev) => { const el = ev.target; if (el.matches && el.matches('select[data-act="ad-enr"]')) setEnrollment(el); });
  document.addEventListener("submit", (ev) => {
    const id = ev.target.id;
    const map = { loginForm: doLogin, signupForm: doSignup, recForm: doRecover, contribForm: submitContrib, quizForm: startQuiz, cgqForm: startCgq, examForm: startExam, serviceForm: saveService, payForm: submitPayment, passForm: changePass, qForm: saveQuestion, forgotForm: doForgot, mustForm: doMustChange, goalForm: saveGoal, lkaForm: lkaCreate };
    if (map[id]) return map[id](ev);
    if (ev.target.dataset.examForm) { ev.preventDefault(); saveExam(ev.target); }
  });

  /* ------------------------------------------------------------------ */
  /* Julien – IA : assistant de révision (recherche intelligente)        */
  /* ------------------------------------------------------------------ */
  const JIA = { open: false, msgs: [], ctx: "", index: {}, busy: false };
  const JIA_STOP = new Set("le la les l un une des du de d au aux a et ou en dans par pour sur sous avec sans que qu qui quoi quel quels quelle quelles est sont ce c cet cette ces se s son sa ses leur leurs il ils elle elles on y ne n pas plus tout tous toute toutes comment pourquoi quand combien donner donnez citer citez definir definissez definition expliquer expliquez dire dis moi me je j tu t peux peut veux voudrais savoir question reponse c'est qu'est qu'est-ce ce quoi faut doit etc svp stp merci comprend comprends comprendre compris comprenne rien aide aider aidez help besoin utiliser utilise utilisation vraiment".split(" "));
  const JIA_ABBR = {
    cat: "conduite a tenir", mgo: "marche generale operations", ari: "appareil respiratoire isolant", aricf: "appareil respiratoire isolant circuit ferme",
    arico: "appareil respiratoire isolant circuit ouvert", erp: "etablissement recevant public", igh: "immeuble grande hauteur", ps: "premier secours",
    psm: "premier secours", fpt: "fourgon pompe tonne", ldt: "lance devidoir tournant", gl: "grosse lance", pl: "petite lance", lm: "lance mousse",
    cos: "commandant operations secours", pls: "position laterale securite", rcp: "reanimation cardio pulmonaire", bi: "bouche incendie", pi: "poteau incendie",
    ria: "robinet incendie arme", ssi: "systeme securite incendie", mpe: "motopompe", co2: "anhydride carbonique", nrbc: "nucleaire radiologique biologique chimique",
    avp: "accident voie publique", sp: "sapeurs pompiers", ept: "etablissement", ers: "etablissement repertorie", orsec: "organisation reponse securite civile",
    opj: "officier police judiciaire", apj: "agent police judiciaire", cpp: "code procedure penale", rg: "renseignements generaux", paf: "police air frontieres",
    dgpn: "direction generale police nationale", enp: "ecole nationale police", gmi: "groupement mobile intervention", thc: "tetrahydrocannabinol", lsd: "lsd",
    dap: "dap", dqeg: "dqeg", gnsp: "groupement national sapeurs pompiers", bnsp: "brigade nationale sapeurs pompiers", lrac: "lance roquette antichar"
  };
  /* Les sigles du lexique enrichissent les abréviations comprises par Julien – IA (sans écraser celles déjà connues
     ni les sigles qui ont plusieurs sens, comme EP) */
  function lexToJulien(rows) {
    const cnt = {};
    rows.forEach((r) => { if (r.s) cnt[r.s] = (cnt[r.s] || 0) + 1; });
    rows.forEach((r) => {
      if (!r.s || !r.m || cnt[r.s] > 1 || !/^[A-Z0-9]+$/.test(r.s)) return;
      const k = r.s.toLowerCase(); if (!JIA_ABBR[k]) JIA_ABBR[k] = norm(r.m).replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();
    });
    JIA.index = {};                                   // les index de recherche se reconstruisent avec les nouveaux sigles
  }
  const jTok = (s) => norm(s).replace(/['’]/g, " ").split(/[^a-z0-9]+/).filter((w) => w && w.length > 1 && !JIA_STOP.has(w)).map((w) => (w.length > 3 && /[sx]$/.test(w) && !/(ss|us|is|as)$/.test(w) ? w.slice(0, -1) : w));
  function jExpand(words) {
    const out = [];
    words.forEach((w) => { out.push(w); if (JIA_ABBR[w] && JIA_ABBR[w] !== w) jTok(JIA_ABBR[w]).forEach((x) => out.push(x)); });
    return [...new Set(out)];
  }
  function jLev(a, b, max) {
    if (Math.abs(a.length - b.length) > max) return max + 1;
    let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
      const cur = [i]; let best = i;
      for (let j = 1; j <= b.length; j++) { cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); best = Math.min(best, cur[j]); }
      if (best > max) return max + 1;
      prev = cur;
    }
    return prev[b.length];
  }
  function jMatch(w, set) {
    if (set.has(w)) return 1;
    let best = 0;
    for (const t of set) {
      if (w.length >= 4 && (t.startsWith(w) || (t.length >= 4 && w.startsWith(t)))) best = Math.max(best, 0.8);
      else if (w.length >= 5 && t.length >= 5 && jLev(w, t, w.length >= 8 ? 2 : 1) <= (w.length >= 8 ? 2 : 1)) best = Math.max(best, 0.7);
      if (best >= 0.8) break;
    }
    return best;
  }
  function jIndex(code) {
    const d = S.data[code]; if (!d) return [];
    if (JIA.index[code] && JIA.index[code].src === d) return JIA.index[code].items;
    const items = d.questions.map((x) => {
      const qt = jExpand(jTok(x.question));
      return { x, code, q: new Set(qt), a: new Set(jTok(x.answer)), qn: " " + jTok(x.question).join(" ") + " " };
    });
    JIA.index[code] = { src: d, items };
    return items;
  }
  function jSearch(raw, codes) {
    const words = jExpand(jTok(raw));
    if (!words.length) return [];
    const phrase = " " + jTok(raw).join(" ") + " ";
    const res = [];
    codes.forEach((code) => jIndex(code).forEach((it) => {
      let s = 0, hit = 0;
      words.forEach((w) => { const mq = jMatch(w, it.q), ma = mq < 1 ? jMatch(w, it.a) : 0; if (mq) { s += 3 * mq; hit++; } else if (ma) { s += ma; hit += 0.5; } });
      if (!hit) return;
      s = s * (hit / words.length) * (hit / words.length);
      if (phrase.trim().length > 4 && it.qn.includes(phrase)) s += 4;
      s -= Math.max(0, it.q.size - words.length) * 0.05;
      res.push({ s, it });
    }));
    return res.sort((a, b) => b.s - a.s).slice(0, 4).filter((r, i, arr) => r.s >= Math.max(1.2, arr[0].s * 0.35));
  }

  /* ----- Guide de l'application : Julien – IA explique LUKOS-REVISION pas à pas ----- */
  /* Chaque sujet : k = mots-clés (sans accents), t = titre, a = réponse (lignes « • » = étapes),
     to = page où emmener le membre (facultatif). Les mots-clés de plusieurs mots comptent davantage ; un « ! » final donne un poids fort (ex. « iphone! »). */
  const jWaNum = () => C.WHATSAPP_DISPLAY || C.CONTACT_DISPLAY || "numéro d'assistance";
  const jPrice = () => { const o = S.exams.filter((e) => e.is_open); return o.length ? fmtXof(Math.min(...o.map((e) => Number(e.price_xof) || 0))) : "2 000 FCFA"; };
  const jExamTo = (c, page) => (c && c.exam ? "#/p/" + c.exam.code + (page ? "/" + page : "") : null);
  const JIA_FAQ = [
    { id: "guide", t: "Comment utiliser LUKOS-REVISION", k: ["comment utiliser l application", "comment utiliser l appli", "mode d emploi", "tutoriel", "tuto"],
      a: () => `Pas de souci, voici comment marche LUKOS-REVISION :\n• Page « Parcours » : la liste des parcours (DAP, DQEG, CAT-1/CAT-2, BNSP, Police). Touche un parcours pour l'ouvrir, ou pour l'activer s'il ne l'est pas encore (paiement unique par Wave).\n• Dans un parcours activé, le menu du bas te donne : Accueil (ta progression), Révision (fiches par matière), Quiz (QCM ou auto-évaluation), Recherche, et Documents ou Cours.\n• Sur l'accueil du parcours : le Simulateur d'examen (examen blanc noté sur 20), « Mes questions à revoir » et, pour le DAP et le DQEG, les Annales corrigées.\n• « Mon compte » : ton mot de passe, tes parcours et tes paiements. « Suggestions » : pour proposer une idée.\n• Et moi, Julien – IA : pose-moi une question de cours ou une question sur l'application, à tout moment (sauf pendant un quiz ou un examen).\nDis-moi ce qui te bloque, ou touche un sujet ci-dessous 👇` },
    { id: "panne", t: "L'application ne marche pas bien", k: ["ne marche pas", "marche plus", "ne fonctionne pas", "fonctionne plus", "page blanche", "ecran blanc", "ne s ouvre pas", "s ouvre pas", "plante", "bloque sur", "reste bloque", "chargement", "trop lent", "rame", "bug"],
      a: () => `Si l'application ne marche pas bien :\n• Vérifie ta connexion Internet (données mobiles ou Wi-Fi), puis touche « Réessayer » si le bouton s'affiche.\n• Ferme complètement l'application (balaye-la dans les applications récentes) et rouvre-la depuis son icône : elle se met à jour toute seule.\n• Si une page reste bloquée, reviens à « Parcours » puis rouvre ton parcours.\n• Sans Internet, tes parcours déjà téléchargés restent utilisables (bandeau « Mode hors connexion »).\nToujours bloqué ? Écris à l'assistance au ${jWaNum()} en décrivant ce que tu vois (une capture d'écran aide beaucoup).` },
    { id: "role", t: "Ce que je sais faire", k: ["qui es tu", "qui est tu", "ton nom", "tu sers a quoi", "que sais tu faire", "que peux tu faire", "a quoi tu sers", "aide moi", "julien"],
      a: () => `Je suis Julien – IA, l'assistant de LUKOS-REVISION. Je t'aide de deux façons :\n• 📚 Révision : pose-moi une question de cours (ex. « c'est quoi la réquisition ? »). Je retrouve en une seconde la réponse officielle de ton parcours activé, même avec des fautes ou des abréviations (CAT, MGO, OPJ…).\n• 📱 Application : installation, inscription, paiement, quiz, examen blanc, mot de passe… demande-moi, je t'explique pas à pas.\nSi je ne trouve pas, je te mets en contact avec l'assistance sur WhatsApp.` },
    { id: "inscription", t: "Créer mon compte", k: ["inscription", "inscrire", "creer un compte", "creer mon compte", "nouveau compte", "ouvrir un compte", "s inscrire"],
      a: () => `Pour créer ton compte :\n• Sur l'écran d'accueil, touche « Créer un compte ».\n• Saisis ton prénom, ton nom et ton Service / Corps (Gendarmerie, Armée, BNSP ou Police nationale).\n• Saisis ton numéro sénégalais (70, 75, 76, 77 ou 78) : il sera ton identifiant.\n• Choisis un mot de passe (6 caractères minimum, sans ton numéro), confirme-le, coche la case d'acceptation puis touche « Créer mon compte ».\nEnsuite, active un parcours dans les 15 jours pour garder ton compte.` },
    { id: "connexion", t: "Me connecter", k: ["connexion", "connecter", "me connecter", "se connecter", "identifiant", "numero ou mot de passe incorrect", "trop de tentatives", "je n arrive pas a me connecter"],
      a: () => `Pour te connecter :\n• Saisis le numéro de téléphone utilisé à l'inscription (ex. 77 000 00 00) et ton mot de passe.\n• « Numéro ou mot de passe incorrect » : vérifie le numéro, puis l'œil 👁 pour voir ce que tu tapes.\n• « Trop de tentatives » : patiente quelques minutes avant de réessayer.\n• Mot de passe oublié : touche « Mot de passe oublié ? » sous le bouton de connexion.` },
    { id: "oubli", t: "Mot de passe oublié", k: ["mot de passe oublie", "oublie mon mot de passe", "oublie", "perdu mon mot de passe", "mot de passe provisoire", "reinitialiser"],
      a: () => `Si tu as oublié ton mot de passe :\n• Sur l'écran de connexion, touche « Mot de passe oublié ? ».\n• Tu as ton code de secours (8 caractères : sur ta capture d'écran, dans ta note ou ton message, ou dans « Mon compte » sur un autre téléphone) ? Remplis « J'ai mon code de secours » : tu choisis ton nouveau mot de passe tout de suite.\n• Sinon, dans « Je n'ai pas mon code », indique ton numéro et ton prénom et nom, puis « Envoyer ma demande ».\n• L'administrateur t'envoie un mot de passe provisoire sur WhatsApp.\n• Connecte-toi avec : l'application te demandera aussitôt d'en choisir un nouveau.\nPlus rapide : écris directement à l'assistance sur WhatsApp au ${jWaNum()}.` },
    { id: "changer_mdp", t: "Changer mon mot de passe", k: ["changer mon mot de passe", "changer le mot de passe", "modifier mot de passe", "nouveau mot de passe", "mot de passe"],
      to: () => "#/profil", a: () => `Pour changer ton mot de passe :\n• Ouvre « Mon compte ».\n• Dans « Changer de mot de passe », saisis le nouveau mot de passe deux fois (6 caractères minimum).\n• Touche « Modifier le mot de passe ».` },
    { id: "infos", t: "Corriger mon nom ou mon service", k: ["modifier mon nom", "changer mon nom", "erreur dans mon nom", "corriger mon nom", "changer mon numero", "modifier mes informations", "mon prenom", "changer de service"],
      a: () => `Pour des raisons de sécurité, ton prénom, ton nom, ton service et ton numéro ne peuvent pas être modifiés par toi-même après l'ouverture du compte.\n• Une erreur ? Écris à l'assistance sur WhatsApp au ${jWaNum()} : elle la corrige pour toi.\n• Seul le mot de passe se change dans « Mon compte ».` },
    { id: "install_android", t: "Installer l'application sur Android", k: ["installer sur android", "android!", "installation android", "samsung", "tecno", "itel", "infinix", "chrome", "installer", "installation", "telecharger l application", "telecharger", "playstore", "play store", "ecran d accueil"],
      a: () => `Installer LUKOS-REVISION sur Android :\n• Ouvre le lien de l'application reçu sur WhatsApp, de préférence avec Chrome.\n• Dès l'ouverture, l'application te propose de l'installer : touche « Installer maintenant », puis confirme.\n• L'icône LUKOS-REVISION apparaît sur ton écran d'accueil : ouvre-la toujours depuis cette icône, elle s'affiche en plein écran comme une vraie application.\n• Si rien ne s'affiche : touche le bandeau « Installer » en bas de l'écran, ou le menu ⋮ de Chrome › « Installer l'application ».\nPas besoin du Play Store.` },
    { id: "install_iphone", t: "Installer l'application sur iPhone", k: ["iphone!", "ipad!", "ios!", "safari", "apple", "installer sur iphone", "app store"],
      a: () => `Installer LUKOS-REVISION sur iPhone :\n• Ouvre le lien de l'application avec Safari (pas depuis WhatsApp directement).\n• Touche le bouton Partager (le carré avec une flèche vers le haut), en bas de l'écran.\n• Fais défiler et choisis « Sur l'écran d'accueil ».\n• Touche « Ajouter » en haut à droite.\nL'icône LUKOS-REVISION apparaît sur ton écran d'accueil. Pas besoin de l'App Store.` },
    { id: "install_souci", t: "L'installation ne s'affiche pas", k: ["installation ne marche pas", "pas de bouton installer", "impossible d installer", "ne s installe pas", "ouvert dans whatsapp", "ouvrir dans chrome", "ouvrir dans safari", "lien ne s ouvre pas"],
      a: () => `Si l'installation ne s'affiche pas :\n• Le lien a peut-être été ouvert dans WhatsApp, Facebook ou TikTok : touche ⋮ (ou le bouton de partage) puis « Ouvrir dans Chrome » (Android) ou « Ouvrir dans Safari » (iPhone).\n• Tu peux aussi copier le lien et le coller dans Chrome ou Safari.\n• Si l'application est déjà installée, le message ne s'affiche plus : cherche l'icône LUKOS-REVISION sur ton écran d'accueil.\nToujours bloqué ? Écris à l'assistance au ${jWaNum()}.` },
    { id: "payer", t: "Payer et activer un parcours", k: ["payer", "paiement", "wave", "orange money", "comment payer", "activer un parcours", "activer ce parcours", "acheter", "numero wave"],
      a: () => `Pour activer un parcours :\n• Sur la page « Parcours », touche le parcours voulu.\n• Envoie le montant indiqué uniquement par Wave au ${C.WAVE_NUMBER || "numéro affiché"} (bouton « Copier le numéro »).\n• Fais une capture d'écran du paiement Wave.\n• Reviens dans l'application, touche la zone 📸 pour insérer la capture, puis « Envoyer ma preuve de paiement ».\n• L'administrateur vérifie et active ton parcours, généralement dans la journée.` },
    { id: "essai", t: "L'essai gratuit", k: ["essai", "essai gratuit", "essayer", "gratuit", "gratuitement", "tester", "tester avant", "avant de payer", "demo", "apercu"],
      to: (c) => (c && c.exam && trialOk(c.exam) ? "#/p/" + c.exam.code : "#/"),
      a: () => `Tu peux essayer chaque parcours gratuitement avant de payer :\n• Sur la page « Parcours », touche un parcours marqué « 🎁 ESSAI GRATUIT ».\n• Le parcours s'ouvre exactement comme après activation : accueil, matières, fiches, quiz, examen blanc (${TRIAL_LIM.exam} questions) et Julien – IA (${TRIAL_LIM.ia} questions par jour).\n• ${TRIAL_LIM.perSubject} questions de chaque matière sont ouvertes, et tu as droit à un seul quiz d'essai de ${TRIAL_LIM.quiz} questions : à la fin de ce quiz, l'essai du parcours est terminé.\n• Tout ce qui est marqué 🔒 se débloque à l'activation.\nSi ça te plaît, touche « Activer » dans le bandeau rose : paiement unique de ${jPrice()}, accès illimité.` },
    { id: "prix", t: "Prix et durée d'accès", k: ["prix", "tarif", "combien", "combien coute", "cout", "fcfa", "abonnement", "mensuel", "acces illimite", "illimite"],
      a: () => `Chaque parcours coûte ${jPrice()} (le prix exact est affiché sur sa page).\n• C'est un paiement unique, une seule fois : pas d'abonnement mensuel.\n• Une fois activé, le parcours reste accessible sans limite de durée.\n• Chaque parcours s'active séparément.\n• Bonus : dès qu'un parcours est activé, le module RDG-RSA, le Code pénal, la Constitution et le Code de justice militaire (textes à jour) sont offerts.` },
    { id: "preuve", t: "Envoyer la capture du paiement", k: ["capture", "preuve", "preuve de paiement", "screenshot", "photo du paiement", "envoyer ma preuve", "envoyer la capture"],
      a: () => `Pour envoyer la preuve de ton paiement Wave :\n• Fais une capture d'écran de la confirmation Wave.\n• Ouvre le parcours payé : touche la zone 📸 « insérer la capture » et choisis l'image dans ta galerie.\n• Touche « Envoyer ma preuve de paiement » (ou « Envoyer ma capture » si le paiement est déjà déclaré).\nSi l'envoi échoue, envoie la capture sur WhatsApp au ${jWaNum()}.` },
    { id: "attente", t: "Mon parcours n'est pas encore activé", k: ["pas active", "pas encore active", "activation", "en attente", "en verification", "valide", "validation", "toujours bloque", "pas ouvert", "verifier l activation"],
      a: () => `Après ton paiement, le parcours reste « en vérification » jusqu'à la validation par l'administrateur (généralement dans la journée).\n• Sur la page du parcours, touche « ↻ Vérifier l'activation ».\n• Vérifie que ta capture a bien été envoyée (étape « Capture du paiement » cochée).\n• Si c'est long, écris sur WhatsApp au ${jWaNum()} avec le bouton « 💬 Une question ? WhatsApp » : ta référence est jointe automatiquement.` },
    { id: "refuse", t: "Paiement refusé", k: ["refuse", "paiement refuse", "rejete"],
      a: () => `Si ton paiement a été refusé, le motif s'affiche sur la page du parcours.\n• Vérifie le montant et le numéro Wave utilisés.\n• Tu peux déclarer un nouveau paiement avec une nouvelle capture.\n• En cas de doute, écris à l'assistance au ${jWaNum()}.` },
    { id: "delai", t: "Délai de 15 jours", k: ["delai de 15 jours", "15 jours pour activer", "delai d activation", "quinze jours", "compte supprime", "suppression du compte", "rappel", "date limite"],
      a: () => `Après l'inscription, tu as 15 jours pour activer au moins un parcours.\n• Un bandeau t'indique les jours restants.\n• Sans activation, ton compte peut être supprimé par l'administrateur, parfois après un dernier rappel avec une date limite.\n• Pendant la vérification d'un paiement, ton compte est conservé.` },
    { id: "quiz", t: "Faire un quiz", k: ["quiz", "qcm", "auto evaluation", "lancer un quiz", "score", "pourcentage"],
      to: (c) => jExamTo(c, "quiz"), a: () => `Dans un parcours, onglet « Quiz » :\n• Choisis une matière (ou toutes) et le nombre de questions (10 à 50).\n• Choisis le mode : QCM (4 propositions) ou auto-évaluation (tu réponds de tête puis tu te notes).\n• À la fin, ton score est enregistré et les questions ratées vont dans « Mes questions à revoir ».\nPendant un quiz, je me mets en pause pour que l'évaluation reste honnête 😉` },
    { id: "examen", t: "Le simulateur d'examen (examen blanc)", k: ["examen blanc", "simulateur", "simulation", "epreuve", "examen", "chronometre", "sortie", "remettre ma copie", "copie"],
      to: (c) => jExamTo(c, "examen"), a: () => `Le simulateur te met dans les conditions du jour J :\n• Choisis l'épreuve (tout le parcours, une matière ou un sujet officiel), 10 à 30 questions et le temps par question.\n• Tu rédiges chaque réponse avec tes propres mots ; le copier-coller est désactivé.\n• Pas de fiches, pas de recherche et pas de Julien – IA pendant l'épreuve.\n• Chaque sortie de l'application est notée ; à la 3e, la copie est remise automatiquement. À la fin du temps aussi.\n• Tu reçois une note sur 20 avec un corrigé détaillé.` },
    { id: "note", t: "Comment ma copie est corrigée", k: ["note sur 20", "correction", "corrige", "ma note", "notation", "pourquoi faux", "partiellement juste", "insuffisante"],
      a: () => `Ta copie est corrigée automatiquement par notions clés :\n• Chaque réponse est comparée aux éléments attendus du corrigé officiel.\n• Les fautes d'orthographe, les pluriels et les sigles sont tolérés ; les chiffres (durées, nombres, articles) doivent être exacts.\n• Chaque question vaut 1 point (juste, partielle ou fausse), puis la note est ramenée sur 20.\n• Le corrigé te montre les éléments trouvés et ceux qui manquent. En cas de doute, fie-toi au corrigé officiel.` },
    { id: "revision", t: "Réviser avec les fiches", k: ["fiche", "fiches", "reviser", "revision", "matiere", "matieres", "melanger", "afficher la reponse"],
      to: (c) => jExamTo(c, "matieres"), a: () => `Dans un parcours, onglet « Révision » ou « Matières » :\n• Choisis une matière, puis révise question par question avec « Afficher la réponse ».\n• « Mélanger » change l'ordre des fiches.\n• 🔊 « Écouter » lit la question et la réponse à voix haute ; « Lecture continue » enchaîne les fiches.\n• « 🔁 À revoir » ajoute la fiche à ta liste de mémorisation.` },
    { id: "revoir", t: "Mes questions à revoir", k: ["a revoir", "questions a revoir", "memorisation", "repetition", "questions ratees", "mes erreurs"],
      a: () => `« Mes questions à revoir » regroupe les questions ratées aux quiz et à l'examen blanc, et celles que tu as marquées « À revoir ».\n• Elles reviennent de plus en plus tard (1, 3, 7 puis 14 jours) quand tu les sais.\n• Après 5 réussites, la question est maîtrisée et sort de la liste ; une erreur la fait repartir au début.\nTu la trouves sur l'accueil de chaque parcours (bandeau 🔁).` },
    { id: "annales", t: "Les annales corrigées", k: ["annale", "annales", "sujet officiel", "sujets officiels", "anciens sujets", "examens passes"],
      to: (c) => (c && c.exam && ANN_EXAMS.includes(c.exam.code) ? jExamTo(c, "annales") : null),
      a: () => `Les annales contiennent les vrais sujets de l'examen final avec leur corrigé officiel (parcours ${ANN_EXAMS.join(" et ")}).\n• Sur l'accueil du parcours, touche « Annales de l'examen », puis choisis une session.\n• « Voir le corrigé » sous chaque question, ou « Afficher tous les corrigés ».\n• Tu peux aussi passer un sujet officiel en examen blanc : Simulateur › Épreuve › « Sujet officiel ».` },
    { id: "lexique", t: "Le lexique des sigles", k: ["lexique", "lexique des sigles", "liste des sigles", "abreviations"],
      to: () => (COURSES.LEXIQUE && crsOk(COURSES.LEXIQUE) ? COURSES.LEXIQUE.base : null),
      a: () => `Le Lexique des sigles est dans la Bibliothèque, sur la page « Parcours » (offert dès qu'un parcours est activé) :\n• Plus de 250 sigles classés par domaine : procédure pénale, Gendarmerie, Forces armées, sapeurs-pompiers, Police, institutions.\n• Pour chaque sigle : la signification complète, une phrase d'explication et les parcours concernés.\n• Tape un sigle dans la recherche (ex. « ESI ») pour le retrouver tout de suite.\n• « Quiz des sigles » : « Que signifie… ? » et « Quel est le sigle de… ? ».\nTu peux aussi me demander directement : « que signifie OPJ ? ».` },
    { id: "cours", t: "Les cours et les sujets corrigés", k: ["cours complet", "lecon", "lecons", "article", "rdg", "rsa", "rdg rsa", "reglement de discipline", "module offert", "cours police", "sujets corriges", "sujet corrige", "corrige type"],
      a: () => `Les cours se lisent leçon par leçon, avec ta progression :\n• Parcours Police (onglet « Cours ») : Cours Police nationale, Statut du personnel de la Police nationale (loi 2009-18), Constitution du Sénégal, L'extinction de l'action publique, Le Procureur de la République. Chaque cours a son titre et son sommaire.\n• Parcours Police, accueil : « Sujets corrigés » (dissertation, rapports, correspondances administratives) : lis l'énoncé, rédige ta réponse, puis touche « Voir le corrigé ».\n• Module RDG-RSA (règlement de discipline générale), Code pénal, Constitution du Sénégal et Code de justice militaire (textes intégraux à jour) : offerts automatiquement dès que tu as au moins un parcours activé, sur la page « Parcours ».\nPose-moi ta question : je cherche dans tous les cours du parcours et je te donne le passage.` },
    { id: "incontournables", t: "Les incontournables", k: ["incontournable", "incontournables", "deja tombe", "deja tombee", "tombe a l examen", "susceptible de tomber", "peut tomber", "questions importantes", "marquer importante", "etoile"],
      to: (c) => jExamTo(c, "incontournables"), a: () => `« Les incontournables » regroupe les questions à ne pas rater :\n• 🔥 celles déjà tombées plusieurs fois à l'examen (étiquette « 🎯 Tombé en … »), les plus fréquentes d'abord ;\n• ⭐ celles que tu as marquées toi-même : touche « ☆ Susceptible de tomber » sous une question (fiches, quiz, « À revoir ») et elle apparaît dans la liste avec son étiquette.\n• Touche « 🎯 Quiz sur cette sélection » pour t'entraîner uniquement sur ces questions.\nTu le trouves sur l'accueil de chaque parcours (bandeau 🔥).` },
    { id: "directive", t: "La Directive 2027", k: ["directive", "directive 2027", "programme officiel", "programme du mois", "programme du bimestre", "bimestre", "programme de preparation"],
      to: (c) => (c && c.exam && dirOf(c.exam.code) ? jExamTo(c, "directive") : null), a: () => `« Directive 2027 » suit le programme officiel de préparation 2026-2027 : par bimestre pour le DQEG, par mois pour le DAP.\n• Choisis une période, puis une matière et un thème : seules les questions de ce thème s'affichent, avec leurs réponses.\n• « 🎯 Quiz sur ce thème » pour t'entraîner ; tu peux aussi faire un quiz sur toute une matière ou toute la période.\nTu la trouves sur l'accueil des parcours DAP et DQEG (bandeau 📋).` },
    { id: "recherche", t: "Rechercher une notion", k: ["rechercher", "recherche", "chercher une question", "trouver une question", "trouver une notion"],
      to: (c) => jExamTo(c, "recherche"), a: () => `Deux façons de retrouver une notion :\n• Onglet « Recherche » du parcours : tape un mot (ex. « réquisition ») pour voir toutes les questions qui le contiennent.\n• Ou demande-moi directement : je comprends les fautes et les abréviations, et je te propose les questions proches.` },
    { id: "documents", t: "Les documents PDF", k: ["document", "documents", "pdf", "recueil", "telecharger le recueil"],
      to: (c) => jExamTo(c, "documents"), a: () => `Onglet « Documents » du parcours : tu y trouves les documents de référence (PDF) publiés par l'administrateur.\n• Touche « Ouvrir » : le lien est personnel et expire après 2 minutes.` },
    { id: "offline", t: "Réviser sans Internet", k: ["hors connexion", "sans internet", "pas de connexion", "pas internet", "hors ligne", "offline", "sans reseau"],
      a: () => `Tes parcours activés sont téléchargés automatiquement sur ton téléphone :\n• Ouvre-les une fois avec Internet ; ensuite fiches, quiz et examen blanc marchent sans connexion.\n• Les résultats faits hors connexion sont envoyés au retour d'Internet.\n• Connecte-toi au moins une fois tous les 7 jours pour que ton accès soit vérifié.` },
    { id: "objectif", t: "Objectif du jour et date d'examen", k: ["objectif", "objectif du jour", "serie", "jours d affilee", "date d examen", "compte a rebours", "j moins"],
      a: () => `Sur l'accueil de chaque parcours :\n• Touche « Régler » pour indiquer la date de ton examen (compte à rebours J-…) et ton objectif quotidien de questions.\n• Chaque fiche, quiz ou examen fait avancer ton objectif du jour et ta série de jours d'affilée 🔥.` },
    { id: "signaler", t: "Signaler une erreur", k: ["signaler", "erreur dans une question", "reponse fausse", "faute", "question fausse", "corriger une question"],
      a: () => `Tu as repéré une erreur dans une question, une annale ou un cours ?\n• Touche « ⚑ Signaler une erreur » sous la question (après avoir répondu, dans un quiz).\n• Choisis le type d'erreur, explique en quelques mots (et la bonne réponse si tu la connais), puis « Envoyer ».\nL'administrateur reçoit ton signalement et corrige.` },
    { id: "suggestions", t: "Faire une suggestion", k: ["suggestion", "suggestions", "idee", "proposer", "avis", "ameliorer"],
      to: () => "#/suggestions", a: () => `Une idée pour améliorer LUKOS-REVISION, un parcours que tu souhaites ?\n• Touche « Suggestions » (menu du bas ou du haut).\n• Écris ta suggestion et touche « Envoyer ma suggestion » : ton nom et ton numéro sont joints automatiquement.\n• Tu vois ensuite si elle a été lue (5 suggestions par jour au maximum).` },
    { id: "appareils", t: "Changer de téléphone / nombre d'appareils", k: ["appareil", "appareils", "nouveau telephone", "changer de telephone", "change de telephone", "change de portable", "nouveau portable", "telephone perdu", "perdu mon telephone", "appareils atteint", "autre telephone", "nombre d appareils", "deux telephones"],
      a: () => `Pour protéger ton accès, un compte ne peut être utilisé que sur un nombre limité d'appareils (2 en général).\n• Tu as changé de téléphone et l'application affiche « Nombre d'appareils atteint » ? Écris à l'assistance au ${jWaNum()} : elle libère tes anciens appareils.\n• Ensuite, reconnecte-toi sur ton nouveau téléphone.` },
    { id: "bloque", t: "Compte bloqué ou parcours suspendu", k: ["compte bloque", "bloque", "suspendu", "acces refuse", "plus acces"],
      a: () => `Si ton compte est bloqué ou ton parcours suspendu, seule l'assistance peut le rétablir.\n• Écris sur WhatsApp au ${jWaNum()} en indiquant ton nom et ton numéro de compte.` },
    { id: "pause", t: "Pourquoi tu disparais pendant le quiz ?", k: ["tu disparais", "pendant le quiz", "pendant l examen", "assistant absent", "pas de julien"],
      a: () => `Pendant un quiz ou un examen blanc, je me mets en pause et mon bouton disparaît : l'évaluation doit rester honnête. Je reviens dès que tu as terminé.` },
    { id: "contact", t: "Contacter l'assistance", k: ["contact", "contacter", "whatsapp", "admin", "administrateur", "assistance", "probleme", "bug", "parler a quelqu un", "numero de l admin"],
      a: () => `Tu peux joindre l'assistance LUKOS sur WhatsApp au ${jWaNum()}.\n• Le bouton vert WhatsApp est aussi visible en bas de l'écran.\n• Indique ton nom, ton numéro de compte et ton problème : tu seras aidé plus vite.` },
    { id: "bonjour", t: "Bonjour", k: ["bonjour", "salut", "bonsoir", "hello", "salam", "salamalekoum", "cava", "ca va", "merci"],
      a: () => `Bonjour ${S.profile ? S.profile.first_name : ""} 👋 Pose-moi une question de cours (ex. « c'est quoi la réquisition ? ») ou une question sur l'application (ex. « comment installer l'appli sur iPhone ? »).` }
  ];
  /* Meilleur sujet du guide : score = somme des mots des mots-clés trouvés (les expressions comptent plus). */
  function jFaq(raw) {
    const n = " " + norm(raw).replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ") + " ";
    let best = null, bs = 0;
    JIA_FAQ.forEach((f) => {
      const s = f.k.reduce((a, k0) => { const w = /!$/.test(k0), k = k0.replace(/!$/, ""); return a + (n.includes(" " + k + " ") || n.includes(" " + k + "s ") ? (w ? 3 : k.split(" ").length) : 0); }, 0);
      if (s > bs) { bs = s; best = f; }
    });
    return best ? { f: best, s: bs } : null;
  }
  /* La question porte-t-elle sur l'application elle-même (et pas sur un cours) ?
     « application » compte seulement s'il n'est pas suivi de « de / du / des » (≠ « application de la loi »). */
  function jAppIntent(raw) {
    const n = " " + norm(raw).replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ") + " ";
    const appWord = / (appli|applis|app|apk|lukos|plateforme|logiciel) /.test(n) || / application (?!(de|du|des|d) )/.test(n);
    const lost = / (comprend|comprends|comprendre|compris) (pas|rien|plus)| je suis perdu | perdu | comment ca (marche|fonctionne|se passe) | comment (utiliser|faire|on fait|je fais) | mode d emploi | tuto| aide moi | j ai besoin d aide | ou (est|se trouve|trouver) | je ne trouve pas | je trouve pas | bouton | menu | onglet | ecran /.test(n);
    // « je suis perdu », « je ne comprends pas » seuls = question sur l'application ;
    // « je ne comprends pas la réquisition » = question de cours (il reste un vrai mot à chercher)
    const GEN = new Set("perdu bouton menu onglet ecran trouve trouver fais fait faire marche fonctionne passe mode emploi tuto page rien plus ici la ca suis vais veux peux sais ai mais moi toujours encore".split(" "));
    const rest = jTok(raw).filter((w) => !GEN.has(w));
    return { app: appWord, lost, any: appWord || (lost && !rest.length) };
  }
  const jClean = (raw) => norm(raw).replace(/['’]/g, " ").replace(/\b(comment ca (marche|fonctionne|se passe)|je (ne )?(comprends?|comprend) (pas|rien)( a| de| du| la| le| les)?|explique(r|z)?( moi)?|aide(z)?( moi)?|dis moi|parle moi de)\b/g, " ");
  /* Affichage d'un sujet du guide, avec « M'y emmener » et sujets proches */
  function jFaqOut(f, c) {
    const to = f.to ? f.to(c) : null;
    const rel = { install_android: ["install_iphone", "install_souci"], install_iphone: ["install_android", "install_souci"], payer: ["preuve", "attente", "prix"], attente: ["preuve", "contact"], examen: ["note", "revoir"], quiz: ["revoir", "examen"], oubli: ["connexion", "changer_mdp"], inscription: ["payer", "install_android"], role: ["install_android", "payer", "examen"], guide: ["install_android", "install_iphone", "payer", "quiz", "examen", "contact"] }[f.id] || [];
    const more = rel.length ? `<div class="jia-alts"><small>Voir aussi :</small>${rel.map((id) => { const x = JIA_FAQ.find((y) => y.id === id); return x ? `<button type="button" data-jia="faq" data-id="${x.id}">${esc(x.t)}</button>` : ""; }).join("")}</div>` : "";
    return { html: `<div class="jia-q">📱 ${esc(f.t)}</div><div class="answer">${formatAnswer(f.a())}</div>`, extra: (to ? `<div class="jia-acts"><button type="button" data-jia="go" data-h="${esc(to)}">👉 M'y emmener</button></div>` : "") + more };
  }
  /* Bouton WhatsApp avec la question déjà écrite */
  function jWaBtn(raw) {
    if (!C.WHATSAPP_NUMBER) return "";
    const who = S.profile ? `\n${S.profile.first_name} ${S.profile.last_name} · ${S.profile.phone}` : "";
    const href = "https://wa.me/" + encodeURIComponent(C.WHATSAPP_NUMBER) + "?text=" + encodeURIComponent("Bonjour LUKOS, j'ai une question sur LUKOS-REVISION : " + String(raw || "").slice(0, 300) + who);
    return `<div class="jia-acts"><a class="jia-wa" target="_blank" rel="noopener noreferrer" href="${esc(href)}">💬 Demander à l'assistance sur WhatsApp</a></div>`;
  }
  /* ----- Contexte de la page ----- */
  function jContext() {
    const p = parts();
    if (!S.session || !S.profile) return { mode: "guest", label: "Aide à l'inscription et à la connexion", codes: [] };
    if (exRunning()) return { mode: "quiz", label: "En pause pendant l'examen", codes: [] };
    if (p[0] === "p" && examByCode(p[1])) {
      const ex = examByCode(p[1]);
      const pc = (p[2] === "sujets" && sujetsOfExam(p[1])) || (p[2] === "cours" && (coursesOfExam(p[1]).find((c) => c.code === p[3]) || (/^\d*$/.test(p[3] || "") && coursesOfExam(p[1]).length === 1 && courseOfExam(p[1]))));
      if (pc && crsOk(pc)) return { mode: "course", label: "Recherche dans le cours " + ex.name, codes: [], course: pc.code };
      if (p[2] === "quiz" && S.quiz && !S.quiz.finished) return { mode: "quiz", label: "En pause pendant le quiz", codes: [] };
      if (!hasAccess(p[1])) return trialOk(ex) ? { mode: "exam", trial: true, label: "Essai gratuit · " + ex.name, codes: [p[1]], exam: ex } : { mode: "locked", label: "Activation du parcours " + ex.name, codes: [], exam: ex };
      return { mode: "exam", label: "Recherche dans " + ex.name, codes: [p[1]], exam: ex };
    }
    if (p[0] === "cours" && crsOk(COURSES["RDG-RSA"])) return { mode: "course", label: "Recherche dans le cours " + COURSES["RDG-RSA"].name, codes: [], course: "RDG-RSA" };
    if (p[0] === "droit" && COURSES[p[1]] && COURSES[p[1]].offered && crsOk(COURSES[p[1]])) return { mode: "course", label: "Recherche dans le " + COURSES[p[1]].name, codes: [], course: p[1] };
    const codes = S.exams.filter((e) => hasAccess(e.code)).map((e) => e.code);
    return { mode: "home", label: codes.length ? "Recherche dans tes parcours activés" : "Aide et activation des parcours", codes };
  }
  function jGreeting(c) {
    const n = S.profile ? " " + esc(S.profile.first_name) : "";
    const appLine = `📱 <b>Un souci avec l'application ?</b> Installation, paiement, quiz, examen blanc, mot de passe… demande-moi, je t'explique pas à pas.`;
    const ex = `<br><span class="jia-ex">Exemples : « c'est quoi la MGO ? » · « comment installer l'appli sur iPhone ? »</span>`;
    if (c.mode === "guest") return `Bonjour 👋 Je suis <b>Julien – IA</b>, l'assistant de LUKOS-REVISION.<br>Je t'aide à <b>créer ton compte</b>, te <b>connecter</b>, <b>installer l'application</b> sur Android ou iPhone, retrouver ton <b>mot de passe</b> ou <b>payer ton parcours</b>.<br>Une fois ton parcours activé, je réponds aussi à toutes tes questions de cours en une seconde.`;
    if (c.mode === "locked") return `Bonjour${n} 👋 Je suis <b>Julien – IA</b>. Le parcours <b>${esc(c.exam.name)}</b> n'est pas encore activé pour toi.<br>🎁 <b>Essaie-le gratuitement</b> : ${TRIAL_LIM.perSubject} questions par matière en fiches et un quiz d'essai de ${TRIAL_LIM.quiz} questions, sans payer.<br>💳 Je t'explique aussi comment le <b>payer par Wave</b> et l'<b>activer</b> (paiement unique, accès illimité).<br>📚 Dès qu'il est activé, pose-moi tes questions de cours : je trouve la réponse officielle en une seconde.<br>${appLine}`;
    if (c.mode === "course") { const cc = COURSES[c.course]; return `Bonjour${n} 👋 Je suis <b>Julien – IA</b>, ton assistant de révision.<br>📘 <b>Pose-moi une question sur « ${esc(cc.name)} »</b> (${esc(cc.hint)}) : je trouve le passage correspondant${cc.unit === "Article" ? ", ou tape un numéro (ex. « article 25 »)" : cc.unit === "Leçon" ? ", ou tape un numéro (ex. « leçon 12 »)" : ""}.<br>${appLine}`; }
    if (c.mode === "exam" && c.trial) return `Bonjour${n} 👋 Je suis <b>Julien – IA</b>, ton assistant de révision.<br>🎁 <b>Essai gratuit du parcours ${esc(c.exam.name)}</b> : pose-moi une question de cours, je cherche la réponse officielle parmi les questions ouvertes de l'essai (${TRIAL_LIM.ia} questions par jour).<br>💳 Après activation, je cherche dans tout le parcours, sans limite.<br>${appLine}${ex}`;
    if (c.mode === "exam") return `Bonjour${n} 👋 Je suis <b>Julien – IA</b>, ton assistant de révision.<br>📚 <b>Pose-moi n'importe quelle question du parcours ${esc(c.exam.name)}</b> : je retrouve la réponse officielle en une seconde, même avec des fautes ou des abréviations (CAT, MGO, OPJ…).<br>${appLine}${ex}`;
    return c.codes.length
      ? `Bonjour${n} 👋 Je suis <b>Julien – IA</b>, ton assistant de révision.<br>📚 <b>Pose-moi une question de cours</b> sur ${c.codes.length > 1 ? "tes parcours" : "ton parcours"} ${c.codes.map((x) => "<b>" + esc((examByCode(x) || {}).name || x) + "</b>").join(", ")} : je retrouve la réponse officielle en une seconde, même avec des fautes ou des abréviations.<br>${appLine}${ex}`
      : `Bonjour${n} 👋 Je suis <b>Julien – IA</b>, l'assistant de LUKOS-REVISION.<br>💳 Active un parcours (paiement unique par Wave, accès illimité) : je t'explique comment faire.<br>📚 Ensuite, je répondrai à toutes tes questions de cours en une seconde.<br>${appLine}`;
  }
  function jSuggest(c) {
    if (c.mode === "guest") return ["Comment m'inscrire ?", "Comment installer l'application ?", "J'ai oublié mon mot de passe", "Combien coûte un parcours ?"];
    if (c.mode === "course") return COURSES[c.course].sugg.slice(0, 3).concat(["Que sais-tu faire ?"]);
    if (c.mode === "locked" || (c.mode === "home" && !c.codes.length)) return ["Essai gratuit", "Comment payer ?", "Combien coûte un parcours ?", "Comment installer l'application ?"];
    const ex = { DAP: ["Qu'est-ce que la réquisition ?", "Flagrant délit"], DQEG: ["Organisation de la gendarmerie", "Qu'est-ce que l'OPJ ?"], CAT: ["LRAC", "Marche en patrouille"], BNSP: ["CAT fracture du crâne", "C'est quoi la MGO ?"], POLICE: ["Éléments constitutifs de l'infraction", "Qu'est-ce que le flagrant délit ?"] };
    const code = c.codes[0];
    return (ex[code] || ["CAT devant une hémorragie", "Qu'est-ce que la MGO ?"]).concat(["Comment marche l'examen blanc ?", "Comment installer l'application ?"]);
  }
  /* ----- Interface ----- */
  (function () { const st = document.createElement("style"); st.textContent = ".jia-ex{display:block;margin-top:6px;font-size:.85em;opacity:.75}.jia-wa{display:inline-flex;align-items:center;gap:6px;padding:8px 12px;border-radius:999px;background:#1fa855;color:#fff!important;font-weight:700;text-decoration:none}"; document.head.appendChild(st); })();
  const jFab = document.createElement("button");
  jFab.className = "jia-fab"; jFab.type = "button"; jFab.setAttribute("aria-label", "Ouvrir Julien – IA");
  jFab.innerHTML = `<span class="jia-pic"><img src="julien-ia.jpg" alt=""><span class="jia-ia">IA</span></span><span class="jia-fab-txt"><b>Julien – IA</b><small>Assistant virtuel</small></span><span class="jia-dot"></span>`;
  const jPanel = document.createElement("section");
  jPanel.className = "jia-panel"; jPanel.hidden = true; jPanel.setAttribute("aria-label", "Julien – IA");
  jPanel.innerHTML = `<header class="jia-head"><img src="julien-ia.jpg" alt=""><div><b>Julien – IA <span class="jia-tag">Assistant IA</span></b><small id="jiaCtx"></small></div><button type="button" class="jia-x" data-jia="close" aria-label="Fermer">✕</button></header>
    <div class="jia-body" id="jiaBody"></div><div class="jia-sugg" id="jiaSugg"></div>
    <form class="jia-form" id="jiaForm" autocomplete="off"><input id="jiaIn" type="text" maxlength="200" placeholder="Pose ta question…" aria-label="Ta question"><button type="submit" aria-label="Envoyer">➤</button></form>`;
  document.body.appendChild(jFab); document.body.appendChild(jPanel);
  const jBody = jPanel.querySelector("#jiaBody");

  function jPush(who, html, extra) { JIA.msgs.push({ who, html, extra }); jDraw(); }
  function jDraw() {
    jBody.innerHTML = JIA.msgs.map((m, i) => `<div class="jia-msg ${m.who}">${m.who === "bot" ? '<img src="julien-ia.jpg" alt="">' : ""}<div class="jia-bub">${m.html}${m.extra || ""}</div></div>`).join("");
    jBody.scrollTop = jBody.scrollHeight;
  }
  function jRefresh() {
    const c = jContext();
    const key = c.mode + ":" + c.codes.join(",") + ":" + (c.exam ? c.exam.code : "") + ":" + (c.course || "");
    jFab.hidden = c.mode === "quiz" || !configured;
    if (c.mode === "quiz" && JIA.open) jClose();
    document.getElementById("jiaCtx").textContent = c.label;
    if (key !== JIA.ctx) {
      JIA.ctx = key;
      const last = JIA.msgs[JIA.msgs.length - 1];
      if (last && last.g) JIA.msgs.pop();
      JIA.msgs.push({ who: "bot", html: jGreeting(c), g: true });
      if (JIA.msgs.length > 60) JIA.msgs.splice(0, JIA.msgs.length - 60);
      if (JIA.open) jDraw();
      document.getElementById("jiaSugg").innerHTML = jSuggest(c).map((s) => `<button type="button" data-jia="ask" data-q="${esc(s)}">${esc(s)}</button>`).join("");
    }
  }
  function jOpen() {
    // nouvelle discussion à chaque ouverture, avec le contexte de la page actuelle
    const c = jContext();
    try { track((parts()[0] === "p" && parts()[1]) || "", "ia"); } catch (e) { /* statistiques facultatives */ }
    JIA.msgs = [{ who: "bot", html: jGreeting(c), g: true }];
    document.getElementById("jiaSugg").innerHTML = jSuggest(c).map((s) => `<button type="button" data-jia="ask" data-q="${esc(s)}">${esc(s)}</button>`).join("");
    document.getElementById("jiaCtx").textContent = c.label;
    const inp = document.getElementById("jiaIn"); if (inp) inp.value = "";
    JIA.open = true; jPanel.hidden = false; jFab.classList.add("on"); document.documentElement.classList.add("jia-lock"); jDraw(); setTimeout(() => { const i = document.getElementById("jiaIn"); if (i && window.innerWidth > 700) i.focus(); }, 60); }
  function jClose() { JIA.open = false; jPanel.hidden = true; jFab.classList.remove("on"); document.documentElement.classList.remove("jia-lock"); }

  function jRender(r, alts, c) {
    const x = r.it.x, d = S.data[r.it.code];
    const sname = (d.allSubjects.find((s) => s.id === x.subject_id) || {}).name || "";
    const exName = (examByCode(r.it.code) || {}).name || r.it.code;
    const head = `<div class="jia-src">${c.codes.length > 1 ? esc(exName) + " · " : ""}${esc(sname)}</div><div class="jia-q">${esc(x.question)}</div>`;
    const more = alts.length ? `<div class="jia-alts"><small>Questions proches :</small>${alts.map((a) => `<button type="button" data-jia="show" data-code="${esc(a.it.code)}" data-id="${a.it.x.id}">${esc(a.it.x.question)}</button>`).join("")}</div>` : "";
    return { html: head + `<div class="answer">${formatAnswer(x.answer)}</div>`, extra: `<div class="jia-acts"><button type="button" data-jia="fiche" data-code="${esc(r.it.code)}" data-id="${x.id}">📖 Voir la fiche</button></div>` + more };
  }
  /* « Que signifie OPJ ? », « que veut dire ESI », « le sigle CEDEAO » : réponse directe tirée du lexique */
  async function jLex(raw) {
    const L = COURSES.LEXIQUE;
    if (!L || !crsOk(L) || !/signifi|veut dire|sigle|abr[eé]viation/i.test(raw)) return null;
    try { if (!L.data) await crsLoad(L); } catch (e) { return null; }
    const cands = new Set((raw.match(/\b[A-Z][A-Z0-9]{1,8}\b/g) || []));
    const m = norm(raw).match(/(?:signifie|veut dire|signification|sigle|abreviation)\s+(?:(?:de|du|des|d|la|le|l|les)\s+)?["«]?\s*([a-z0-9]{2,9})\b/);
    if (m) cands.add(m[1].toUpperCase());
    const hits = L.data.filter((r) => r.s && cands.has(r.s));
    return hits.length ? hits.slice(0, 3) : null;
  }
  async function jAsk(raw) {
    raw = String(raw || "").trim(); if (!raw || JIA.busy) return;
    jPush("me", esc(raw));
    const c = jContext();
    if (c.mode !== "quiz") {
      const lx = await jLex(raw);
      if (lx) return jPush("bot", lx.map((r) => `<div class="jia-src">Lexique des sigles · ${esc(r.part_title)}</div><div class="jia-q">${esc(r.s)} — ${esc(r.m)}</div><div class="answer"><p>${esc(r.e)}</p><p class="small muted">Parcours : ${esc(r.p || "")}</p></div>`).join(""),
        `<div class="jia-acts"><button type="button" data-jia="crs" data-course="LEXIQUE" data-no="${lx[0].article_no}">📖 Ouvrir dans le lexique</button></div>`);
    }
    const fq = jFaq(raw);
    const intent = jAppIntent(raw);
    // question vide de sens pour la recherche (ex. « comprend », « aide ») : on propose le mode d'emploi
    if (intent.any || (!jTok(jClean(raw)).length && !fq)) {
      const f = fq && fq.f.id !== "bonjour" ? fq.f : JIA_FAQ.find((x) => x.id === "guide");
      const o = jFaqOut(f, c);
      return jPush("bot", o.html, o.extra + (f.id === "guide" ? jWaBtn(raw) : ""));
    }
    const faqOut = () => { const o = jFaqOut(fq.f, c); return jPush("bot", o.html, o.extra); };
    // le guide passe avant la recherche de cours si la question vise clairement l'application
    // (ex. « comment installer sur iPhone ») ou si la recherche de cours ne trouve rien de solide
    const appWins = (top) => !!fq && fq.f.id !== "guide" && (fq.s >= 3 || (fq.s >= 2 && top < 6) || top < 3);
    JIA.busy = true;
    try {
      if (c.mode === "course") {
        crsUse(c.course);
        await crsLoad();
        const cr = crsSearch(jClean(raw));
        if (cr.length && !appWins(cr[0].s)) { const out = crsAnswer(cr); return jPush("bot", out.html, out.extra); }
        if (fq) return faqOut();
        { // rien dans ce cours : on cherche dans les autres cours du même parcours
          const here = CRS, ex = here.exam; let best = null;
          if (ex) for (const cc of coursesOfExam(ex).concat(sujetsOfExam(ex) || [])) { if (cc === here) continue; const r = await crsTry(cc, jClean(raw)); if (r && (!best || r.s > best.s)) best = r; }
          crsUse(here.code);
          if (best) return jPush("bot", best.out.html, best.out.extra);
        }
        return jPush("bot", `Je n'ai rien trouvé pour « ${esc(raw)} » dans le cours ${esc(CRS.name)}. Essaie avec un mot-clé simple (ex. ${esc(CRS.hint)})${CRS.unit === "Article" ? " ou un numéro d'article (ex. « article 25 »)" : CRS.unit === "Leçon" ? " ou un numéro de leçon (ex. « leçon 12 »)" : ""}.<p class="small muted" style="margin-top:8px">Toujours bloqué ? L'assistance peut t'aider :</p>`, jWaBtn(raw));
      }
      if (c.codes.length) {
        for (const code of c.codes) if (!S.data[code]) { jPush("bot", "Je charge les questions du parcours " + esc((examByCode(code) || {}).name || code) + "…"); await (c.trial ? trialView(code) : loadExamData(code)); JIA.msgs.pop(); }
        const res = jSearch(jClean(raw), c.codes);
        if (res.length && !appWins(res[0].s)) {
          if (c.trial) {                                   // essai : nombre de réponses limité par jour
            const k = "jiatrial:" + c.exam.code, st = LS.get(k, { day: "", n: 0 });
            if (st.day !== today()) { st.day = today(); st.n = 0; }
            if (st.n >= TRIAL_LIM.ia) return jPush("bot", `Tu as utilisé tes <b>${TRIAL_LIM.ia} questions gratuites</b> d'aujourd'hui 🎁. Reviens demain, ou active le parcours <b>${esc(c.exam.name)}</b> pour me poser autant de questions que tu veux, sur tout le parcours.`, `<div class="jia-acts"><button type="button" data-jia="go" data-h="#/p/${esc(c.exam.code)}/activer">💳 Activer le parcours</button></div>`);
            st.n++; LS.set(k, st);
          }
          const out = jRender(res[0], res.slice(1), c);
          return jPush("bot", out.html, out.extra + (c.trial ? `<p class="small muted" style="margin-top:6px">🎁 Essai : ${Math.max(0, TRIAL_LIM.ia - LS.get("jiatrial:" + c.exam.code, { n: 0 }).n)} question(s) gratuite(s) restante(s) aujourd'hui.</p>` : ""));
        }
        if (fq) return faqOut();
        if (c.trial) return jPush("bot", `Je n'ai rien trouvé pour « ${esc(raw)} » parmi les questions ouvertes de l'essai. La réponse se trouve peut-être dans la partie 🔒 du parcours ${esc(c.exam.name)}, qui se débloque à l'activation.`, `<div class="jia-acts"><button type="button" data-jia="go" data-h="#/p/${esc(c.exam.code)}/activer">💳 Activer le parcours</button></div>`);
        // sinon : le cours du parcours (s'il en a un), puis le module RDG-RSA
        { // tous les cours du parcours (et RDG-RSA) : on garde le passage le plus pertinent
          let best = null;
          for (const cc of [...new Set([].concat(...c.codes.map((k) => coursesOfExam(k).concat(sujetsOfExam(k) || []))))].concat(COURSES["RDG-RSA"], offeredCourses())) { const r = await crsTry(cc, jClean(raw)); if (r && (!best || r.s > best.s)) best = r; }
          if (best) return jPush("bot", best.out.html, best.out.extra);
        }
        const others = S.exams.filter((e) => !hasAccess(e.code)).map((e) => e.name);
        return jPush("bot", `Je n'ai rien trouvé pour « ${esc(raw)} » dans ${c.codes.length > 1 ? "tes parcours" : "ce parcours"}. Essaie avec un mot-clé plus simple (ex. « fracture », « réquisition », « MGO »)${others.length && c.mode === "home" ? ", ou active un autre parcours (" + others.map(esc).join(", ") + ")" : ""}.<p class="small muted" style="margin-top:8px">Si c'est une question sur l'application, demande-moi par exemple « comment payer ? » ou « comment installer ? ». Sinon, l'assistance peut t'aider :</p>`, jWaBtn(raw));
      }
      if (fq) return faqOut();
      if (c.mode === "locked" || c.mode === "home") { const o = jFaqOut(JIA_FAQ.find((f) => f.id === "payer"), c); return jPush("bot", o.html + `<p class="small muted" style="margin-top:8px">Dès que ton parcours sera activé, je pourrai répondre à toutes tes questions de révision.</p>`, o.extra); }
      return jPush("bot", `Je peux t'aider pour l'inscription, la connexion, l'installation de l'application, le mot de passe oublié et le paiement. Pour les questions de cours, connecte-toi d'abord 🙂<p class="small muted" style="margin-top:8px">Ou écris directement à l'assistance :</p>`, jWaBtn(raw));
    } catch (e) { jPush("bot", "Oups, je n'ai pas pu chercher : " + esc(errText(e)), jWaBtn(raw)); }
    finally { JIA.busy = false; }
  }
  function jFind(code, id) { const d = S.data[code]; return d && d.questions.find((q) => String(q.id) === String(id)); }

  jFab.addEventListener("click", () => (JIA.open ? jClose() : jOpen()));
  jPanel.addEventListener("submit", (ev) => { ev.preventDefault(); const i = document.getElementById("jiaIn"); const v = i.value; i.value = ""; jAsk(v); });
  jPanel.addEventListener("click", (ev) => {
    const el = ev.target.closest("[data-jia]"); if (!el) return;
    const a = el.dataset.jia;
    if (a === "close") return jClose();
    if (a === "faq") { const f = JIA_FAQ.find((x) => x.id === el.dataset.id); if (!f) return; jPush("me", esc(f.t)); const o = jFaqOut(f, jContext()); return jPush("bot", o.html, o.extra); }
    if (a === "go") { jClose(); return go(el.dataset.h); }
    if (a === "ask") return jAsk(el.dataset.q);
    if (a === "crs") { jClose(); crsUse(el.dataset.course || "RDG-RSA"); return go(CRS.base + "/" + el.dataset.no); }
    if (a === "show") { const q = jFind(el.dataset.code, el.dataset.id); if (!q) return; const out = jRender({ it: { x: q, code: el.dataset.code } }, [], jContext()); jPush("me", esc(q.question)); return jPush("bot", out.html, out.extra); }
    if (a === "fiche") {
      const code = el.dataset.code, q = jFind(code, el.dataset.id); if (!q) return;
      const d = S.data[code], list = (d.bySubject.get(q.subject_id) || []).slice();
      S.rev = { key: code + ":" + q.subject_id, list, i: Math.max(0, list.findIndex((x) => x.id === q.id)), show: true, shuffled: false };   // ouverte depuis Julien – IA : directement sur la fiche
      jClose(); go("#/p/" + code + "/revision/" + q.subject_id);
    }
  });
  document.addEventListener("keydown", (ev) => { if (ev.key === "Escape" && JIA.open) jClose(); });

  /* ------------------------------------------------------------------ */
  /* Cours (lecture, sans quiz)                                          */
  /*  - RDG-RSA : module offert à tout membre ayant au moins 1 parcours   */
  /*  - Cours propres à un parcours (ex. POLICE) : ouverts avec ce parcours */
  /* ------------------------------------------------------------------ */
  const COURSES = {
    "RDG-RSA": { code: "RDG-RSA", name: "RDG-RSA", full: "Règlement de discipline générale dans les Forces armées", exam: null,
      base: "#/cours", unit: "Article", partLabel: "Partie", heroClass: "crs-hero", readKey: (uid) => "crsread:" + uid,
      hint: "permission, salut, punition…", sugg: ["Qu'est-ce que la discipline militaire ?", "Permissions exceptionnelles", "Punitions des sous-officiers", "Le salut"],
      data: null, idx: null, read: null, uid: null, q: "" },
    /* Textes de loi offerts (comme RDG-RSA) : ouverts dès qu'au moins un parcours est activé */
    "DROIT-CP": { code: "DROIT-CP", name: "Code pénal", full: "Loi n° 65-60 du 21 juillet 1965 portant Code pénal, modifiée", exam: null, offered: true, ico: "⚖️",
      src: "Offert/droit-cp.json", base: "#/droit/DROIT-CP", unit: "Article", titled: true, partLabel: "", heroClass: "crs-hero", readKey: (uid) => "crsread:DROIT-CP:" + uid,
      hint: "légitime défense, vol, viol…", sugg: ["La légitime défense", "Le vol aggravé", "Le viol", "L'association de malfaiteurs"],
      data: null, idx: null, read: null, uid: null, q: "" },
    "DROIT-CONST": { code: "DROIT-CONST", name: "Constitution du Sénégal", full: "Constitution du 22 janvier 2001, à jour de la révision de 2023", exam: null, offered: true, ico: "🏛️",
      src: "Offert/droit-const.json", base: "#/droit/DROIT-CONST", unit: "Article", titled: true, partLabel: "", heroClass: "crs-hero", readKey: (uid) => "crsread:DROIT-CONST:" + uid,
      hint: "Premier Ministre, libertés, Assemblée…", sugg: ["Le mandat du Président", "Le Premier Ministre", "La motion de censure", "La révision de la Constitution"],
      data: null, idx: null, read: null, uid: null, q: "" },
    "DROIT-CJM": { code: "DROIT-CJM", name: "Code de justice militaire", full: "Loi n° 94-44 du 27 mai 1994 portant Code de justice militaire", exam: null, offered: true, ico: "🎖️",
      src: "Offert/droit-cjm.json", base: "#/droit/DROIT-CJM", unit: "Article", titled: true, partLabel: "", heroClass: "crs-hero", readKey: (uid) => "crsread:DROIT-CJM:" + uid,
      hint: "désertion, insoumission, refus d'obéissance…", sugg: ["La désertion à l'intérieur", "L'ordre de poursuite", "Le refus d'obéissance", "La zone coupée"],
      data: null, idx: null, read: null, uid: null, q: "" },
    /* Culture générale : commune à tous les parcours, ouverte dès qu'un parcours est activé (fichier JSON du site) */
    "CULTURE-GEN": { code: "CULTURE-GEN", name: "Culture générale", full: "Sénégal, Afrique, monde, sport, culture et actualités, à jour décembre 2026", exam: null, offered: true, ico: "🌍",
      src: "Offert/culture-generale.json", base: "#/droit/CULTURE-GEN", unit: "Fiche", fem: true, titled: true, partLabel: "", heroClass: "crs-hero", readKey: (uid) => "crsread:CULTURE-GEN:" + uid,
      hint: "Premier ministre, CEDEAO, JOJ, CAN…", sugg: ["Le Premier ministre", "La CEDEAO", "Les JOJ Dakar 2026", "La CAN 2025"],
      data: null, idx: null, read: null, uid: null, q: "" },
    /* Lexique des sigles : commun à tous les parcours, ouvert dès qu'un parcours est activé (fichier JSON du site) */
    "LEXIQUE": { code: "LEXIQUE", name: "Lexique des sigles", full: "Sigles et abréviations de la Gendarmerie, des Armées, de la BNSP, de la Police et des institutions", exam: null, offered: true, ico: "🔤",
      src: "Offert/lexique.json", base: "#/droit/LEXIQUE", unit: "Sigle", titled: true, partLabel: "", heroClass: "crs-hero", readKey: (uid) => "crsread:LEXIQUE:" + uid,
      hint: "OPJ, ESI, MGO, CEDEAO…", sugg: ["OPJ", "ESI", "MGO", "CEDEAO"],
      data: null, idx: null, read: null, uid: null, q: "" },
    "POLICE": { code: "POLICE", name: "Cours Police nationale", full: "Référentiel pédagogique du fonctionnaire de police", exam: "POLICE", ico: "🚓",
      base: "#/p/POLICE/cours/POLICE", unit: "Leçon", fem: true, partLabel: "Module", heroClass: "", readKey: (uid) => "crsread:POLICE:" + uid,
      hint: "infraction, flagrant délit, rébellion…", sugg: ["Éléments constitutifs de l'infraction", "La légitime défense", "Accident mortel", "Le proxénétisme"],
      data: null, idx: null, read: null, uid: null, q: "" },
    "POLICE-STATUT": { code: "POLICE-STATUT", name: "Statut du personnel de la Police nationale", full: "Loi n° 2009-18 du 9 mars 2009 relative au statut du personnel de la Police nationale", exam: "POLICE", ico: "📜",
      base: "#/p/POLICE/cours/POLICE-STATUT", unit: "Article", titled: true, partLabel: "", heroClass: "", readKey: (uid) => "crsread:POLICE-STATUT:" + uid,
      hint: "positions, détachement, sanctions…", sugg: ["Les positions du policier", "Les sanctions disciplinaires", "La disponibilité", "Le détachement"],
      data: null, idx: null, read: null, uid: null, q: "" },
    /* Ancienne version (2018) : remplacée par la Constitution à jour offerte à tous (DROIT-CONST) */
    "POLICE-CONST": { code: "POLICE-CONST", replacedBy: "DROIT-CONST", name: "Constitution du Sénégal", full: "Loi n° 2001-03 du 22 janvier 2001 portant Constitution, modifiée", exam: "POLICE", ico: "🇸🇳",
      base: "#/p/POLICE/cours/POLICE-CONST", unit: "Article", titled: true, partLabel: "", heroClass: "", readKey: (uid) => "crsread:POLICE-CONST:" + uid,
      hint: "Président, Assemblée nationale, libertés…", sugg: ["Durée du mandat présidentiel", "Le pouvoir judiciaire", "La révision de la Constitution", "Les libertés fondamentales"],
      data: null, idx: null, read: null, uid: null, q: "" },
    "POLICE-EXTINCTION": { code: "POLICE-EXTINCTION", name: "L'extinction de l'action publique", full: "Prescription, décès du délinquant, abrogation, amnistie, retrait de plainte", exam: "POLICE", ico: "⚖️",
      base: "#/p/POLICE/cours/POLICE-EXTINCTION", unit: "Partie", fem: true, titled: true, partLabel: "", heroClass: "", readKey: (uid) => "crsread:POLICE-EXTINCTION:" + uid,
      hint: "prescription, amnistie, décès…", sugg: ["Délai de prescription des délits", "L'amnistie", "Le décès du délinquant", "Le retrait de la plainte"],
      data: null, idx: null, read: null, uid: null, q: "" },
    "POLICE-PROCUREUR": { code: "POLICE-PROCUREUR", name: "Le Procureur de la République", full: "Mise en mouvement et exercice de l'action publique, prérogatives du Procureur", exam: "POLICE", ico: "👨‍⚖️",
      base: "#/p/POLICE/cours/POLICE-PROCUREUR", unit: "Fiche", fem: true, titled: true, partLabel: "", heroClass: "", readKey: (uid) => "crsread:POLICE-PROCUREUR:" + uid,
      hint: "réquisitions, flagrant délit, irrécusable…", sugg: ["Les prérogatives du Procureur", "L'exercice de l'action publique", "Citation directe", "Le Procureur est-il irrécusable ?"],
      data: null, idx: null, read: null, uid: null, q: "" },
    "POLICE-SUJETS": { code: "POLICE-SUJETS", name: "Sujets corrigés Police", full: "Dissertation, rapports et correspondances administratives", exam: "POLICE", ico: "✍️", kind: "sujets",
      base: "#/p/POLICE/sujets", unit: "Sujet", titled: true, partLabel: "", heroClass: "", readKey: (uid) => "crsread:POLICE-SUJETS:" + uid,
      hint: "grève, flagrant délit, positions…", sugg: ["Les positions du policier", "Rapport sur un vol à la tire", "Note de service", "Découverte de cadavre"],
      data: null, idx: null, read: null, uid: null, q: "" },
    /* Mémos de révision Gendarmerie : un exemplaire par parcours (DAP-…, DQEG-…) pour respecter la règle d'accès de course_lessons */
    ...["DAP", "DQEG"].reduce((o, ex) => Object.assign(o, {
      [ex + "-DISTINCTION"]: { code: ex + "-DISTINCTION", name: "Bibliothèque de la distinction", full: "Les notions à ne pas confondre, classées par matière", exam: ex, ico: "⚖️",
        base: "#/p/" + ex + "/cours/" + ex + "-DISTINCTION", unit: "Fiche", fem: true, titled: true, partLabel: "", heroClass: "", readKey: (uid) => "crsread:" + ex + "-DISTINCTION:" + uid,
        hint: "OPJ et OPJM, vol et escroquerie, récidive…", sugg: ["OPJ et OPJM", "Escroquerie, vol et abus de confiance", "Délit manqué et délit impossible", "Attroupement et attroupement séditieux"],
        data: null, idx: null, read: null, uid: null, q: "" },
      [ex + "-ROLES"]: { code: ex + "-ROLES", name: "Mémoire des rôles et missions", full: "Rôle de la gendarmerie, matière par matière, et missions des unités", exam: ex, ico: "🛡️",
        base: "#/p/" + ex + "/cours/" + ex + "-ROLES", unit: "Fiche", fem: true, titled: true, partLabel: "", heroClass: "", readKey: (uid) => "crsread:" + ex + "-ROLES:" + uid,
        hint: "désertion, délit de fuite, forains…", sugg: ["Rôle en cas de délit de fuite", "Rôle en matière de désertion", "Mission de la gendarmerie mobile", "Rôle du gendarme de permanence"],
        data: null, idx: null, read: null, uid: null, q: "" }
    }), {}),
    /* Cours de préparation au DQEG, classé par matière et par bimestre */
    "DQEG-PREPA": { code: "DQEG-PREPA", name: "Préparation DQEG", full: "Le programme du DQEG, matière par matière", exam: "DQEG", ico: "🎓",
      src: "DQEG/dqeg-prepa.json", base: "#/p/DQEG/cours/DQEG-PREPA", unit: "Fiche", fem: true, titled: true, partLabel: "", heroClass: "", readKey: (uid) => "crsread:DQEG-PREPA:" + uid,
      hint: "tentative, garde à vue, désertion…", sugg: ["La tentative punissable", "Durée de la garde à vue", "La désertion", "Comment rédiger un rapport"],
      data: null, idx: null, read: null, uid: null, q: "" }
  };
  let CRS = COURSES["RDG-RSA"];                       // cours affiché en ce moment
  const crsUse = (code) => (CRS = COURSES[code] || COURSES["RDG-RSA"]);
  const offeredCourses = () => Object.values(COURSES).filter((c) => c.offered);
  const coursesOfExam = (code) => Object.values(COURSES).filter((c) => c.exam === code && c.kind !== "sujets" && !c.replacedBy);
  const sujetsOfExam = (code) => Object.values(COURSES).find((c) => c.exam === code && c.kind === "sujets") || null;
  const courseOfExam = (code) => coursesOfExam(code)[0] || null;
  /* libellé d'une leçon : « Leçon 12 – titre » ou, pour les textes de loi et sujets, le titre seul */
  const crsLabel = (no, title) => (CRS.titled ? title : CRS.unit + " " + no + " – " + title);
  const crsShort = (no, title) => (CRS.titled ? (title.length > 34 ? title.slice(0, 33) + "…" : title) : CRS.unit + " " + no);
  /* Page « Cours » d'un parcours : un titre par cours */
  async function renderCourseLib(exam) {
    const list = coursesOfExam(exam.code), sj = sujetsOfExam(exam.code);
    const prog = async (c) => { const r = await idb.get(c.readKey(S.session.user.id)); return r && r.ids ? r.ids.length : 0; };
    const done = await Promise.all(list.map(prog));
    app.innerHTML = hero(exam, "Cours", list.length + " cours à lire, chacun avec son sommaire et ta progression.", "Cours") +
      `<div class="study stack"><div class="crs-lib">${list.map((c, k) => `<a href="${c.base}"><span class="cl-ico" aria-hidden="true">${c.ico || "📘"}</span><span><b>${esc(c.name)}</b><small>${esc(c.full)}${done[k] ? ` · ${done[k]} ${c.unit.toLowerCase()}${done[k] > 1 ? "s" : ""} ${c.fem ? "lue" : "lu"}${done[k] > 1 ? "s" : ""}` : ""}</small></span><span class="cl-go" aria-hidden="true">›</span></a>`).join("")}</div>
      ${sj ? `<a class="ex-banner ann-banner" href="${sj.base}"><span class="ex-ico" aria-hidden="true">✍️</span><span><b>Sujets corrigés</b><small>${esc(sj.full)}</small></span><span class="ex-go" aria-hidden="true">${icon("next", 22)}</span></a>` : ""}
      <div class="tip">${icon("info", 22)}<span>Une question ? Ouvre <b>Julien – IA</b> : il cherche la réponse dans tous ces cours à la fois.</span></div></div>`;
  }
  const crsOk = (c) => !!S.profile && (isAdmin() || (!S.profile.is_blocked && (c.exam ? hasAccess(c.exam) : Object.values(S.enr || {}).some((e) => e && e.status === "active"))));
  const crsUnlocked = () => crsOk(CRS);
  const crsKey = (c) => "course:" + (c || CRS).code;
  /* Lit un fichier JSON privé du bucket lukos-cours : la règle d'accès Supabase refuse tout candidat sans parcours actif */
  async function cloudJson(path, name) {
    const { data, error } = await sb.storage.from("lukos-cours").download(path);
    if (error || !data) throw new Error("Le cours " + (name || path) + " est introuvable ou réservé aux membres actifs.");
    return JSON.parse(await data.text());
  }
  async function crsLoad(c) {
    c = c || CRS;
    if (c.data) return c.data;
    let rows = null;
    if (!S.offline) {
      try {
        if (c.src) {                                   // fichier JSON privé (Supabase Storage, bucket lukos-cours, lisible seulement avec un parcours actif)
          rows = await cloudJson(c.src, c.name);
        } else {
        const { data, error } = await fetchAll(() => sb.from("course_lessons").select("part_no,part_title,chapter_no,chapter_title,position,article_no,title,body_html,updated_2013").eq("course", c.code).order("position").order("article_no"));
        if (error) throw error;
        rows = data || [];
        }
        if (rows.length) await idb.set(crsKey(c), rows);
      } catch (e) { rows = await idb.get(crsKey(c)); if (!rows || !rows.length) throw e; }
    } else rows = await idb.get(crsKey(c));
    if (!rows || !rows.length) throw new Error(S.offline ? "Le cours n'est pas encore téléchargé sur ce téléphone. Connecte-toi une fois à Internet pour l'ouvrir." : "Le cours n'est pas encore installé sur le serveur.");
    c.data = rows; c.idx = null;
    if (c.code === "LEXIQUE") lexToJulien(rows);
    return rows;
  }
  async function crsLoadRead() {
    const uid = S.session && S.session.user.id;
    if (CRS.read && CRS.uid === uid) return CRS.read;
    const r = (await idb.get(CRS.readKey(uid))) || { ids: [], last: null };
    CRS.read = { ids: new Set(r.ids || []), last: r.last || null }; CRS.uid = uid;
    return CRS.read;
  }
  async function crsMarkRead(no) {
    const r = await crsLoadRead(); r.ids.add(no); r.last = no;
    await idb.set(CRS.readKey(CRS.uid), { ids: [...r.ids], last: r.last });
  }
  /* Bibliothèque juridique : une couleur propre à chaque texte (distincte des couleurs des parcours) */
  const LIB_ORDER = ["RDG-RSA", "DROIT-CP", "DROIT-CONST", "DROIT-CJM", "CULTURE-GEN", "LEXIQUE"];
  const LIB_META = {
    "RDG-RSA":     { short: "RDG-RSA", sub: "Discipline générale", icon: "shield", c: "#B58700", d: "#7A5B00", s: "#FFF4D1" },
    "DROIT-CP":    { short: "Code pénal", sub: "À jour 2026", icon: "book", c: "#C2410C", d: "#8F2F08", s: "#FDEBDD" },
    "DROIT-CONST": { short: "Constitution", sub: "Révision 2023", icon: "flag", c: "#0E8A96", d: "#08636C", s: "#DDF4F6" },
    "DROIT-CJM":   { short: "Justice militaire", sub: "Loi 94-44", icon: "star", c: "#5E6B1F", d: "#414A13", s: "#EEF1DB" },
    "CULTURE-GEN": { short: "Culture générale", sub: "À jour déc. 2026", icon: "idea", c: "#6D28D9", d: "#4C1D95", s: "#EDE7FB" },
    "LEXIQUE":     { short: "Lexique des sigles", sub: "OPJ, MGO, ESI…", icon: "list", c: "#BE185D", d: "#831843", s: "#FCE7F3" }
  };
  function crsHomeCard(gift) {
    const ok = crsOk(COURSES["RDG-RSA"]);
    const tile = (c) => { const m = LIB_META[c.code] || { short: c.name, sub: "", icon: "book", c: "#1B3A6B", d: "#12284A", s: "#E4EAF5" };
      return `<button class="lib-tile ${ok ? "" : "locked"}" style="--lc:${m.c};--ld:${m.d};--ls:${m.s}" data-act="open-course" data-course="${esc(c.code)}" title="${esc(c.full)}">
        <span class="lib-ico">${icon(m.icon, 22)}</span><b>${esc(m.short)}</b><small>${esc(m.sub)}</small>
        <span class="lib-state">${ok ? "Ouvrir ›" : "🔒 Après activation"}</span></button>`; };
    const libs = LIB_ORDER.map((k) => COURSES[k]).filter(Boolean).concat(offeredCourses().filter((c) => !LIB_ORDER.includes(c.code)));
    return `<div class="label-up crs-label lib-head"><span>BIBLIOTHÈQUE</span><span class="lib-gift">${ok ? (gift ? "🎁 Offerte avec ton parcours" : "Incluse") : "🎁 Offerte dès ton 1er parcours"}</span></div>
      <div class="lib-grid">${libs.map(tile).join("")}</div>`;
  }
  function crsHero(title, sub, crumb) {
    const ex = CRS.exam && examByCode(CRS.exam);
    const lib = ex && CRS.kind !== "sujets" && coursesOfExam(ex.code).length > 1;
    const root = ex ? `<a href="#/">Parcours</a> › <a href="#/p/${esc(ex.code)}">${esc(ex.name)}</a> › ${lib ? `<a href="#/p/${esc(ex.code)}/cours">Cours</a> › ` : ""}` : `<a href="#/">Parcours</a> › `;
    const back = crumb ? CRS.base : (lib ? "#/p/" + ex.code + "/cours" : ex ? "#/p/" + ex.code : "#/");
    return `<section class="hero ${CRS.heroClass}"><div class="hero-top"><a class="icon-btn" href="${back}" aria-label="Retour">${icon("back", 22)}</a><div class="crumb">${root}${crumb ? `<a href="${CRS.base}">${esc(crsTitle())}</a> › ${esc(crumb)}` : esc(crsTitle())}</div></div><h1>${esc(title)}</h1><p>${esc(sub)}</p></section>`;
  }
  const crsTitle = () => (CRS.exam && !CRS.titled && coursesOfExam(CRS.exam).length < 2 ? "Cours" : CRS.name);
  async function renderCourse(no) {
    if (!CRS.exam) { homeBottomNav("home"); document.body.className = "crs-page"; }
    if (!crsUnlocked()) {
      app.innerHTML = `${crsHero(CRS.name, CRS.full)}<div class="card center crs-lock"><div style="font-size:2.6rem">🔒</div><h2>Module réservé aux membres actifs</h2><p>Ce cours s'ouvre <b>automatiquement et gratuitement</b> dès que tu as au moins un parcours activé.</p><a class="btn btn-primary" href="#/">Activer un parcours</a></div>`;
      return;
    }
    app.innerHTML = `<div class="center-load"><div class="spinner"></div><p>Chargement du cours…</p></div>`;
    const rows = await crsLoad(); await crsLoadRead();
    if (no) return crsLesson(rows, parseInt(no, 10));
    crsSummary(rows);
  }
  function crsSummary(rows) {
    const r = CRS.read, n = rows.length, done = rows.filter((x) => r.ids.has(x.article_no)).length, pct = n ? Math.round(done * 100 / n) : 0;
    const U = CRS.unit, Up = U.toLowerCase() + "s";
    const last = rows.find((x) => x.article_no === r.last);
    const nextUnread = rows.find((x) => !r.ids.has(x.article_no));
    const resume = last || nextUnread || rows[0];
    let html = "", part = null, chap = null;
    rows.forEach((x) => {
      if (x.part_no !== part) {
        if (part !== null) html += `</div></details>`;
        const inPart = rows.filter((y) => y.part_no === x.part_no), pd = inPart.filter((y) => r.ids.has(y.article_no)).length;
        html += `<details class="crs-part" ${resume && resume.part_no === x.part_no ? "open" : ""}><summary><span class="crs-pn">${x.part_no}</span><span class="crs-pt"><b>${esc(x.part_title)}</b><small>${CRS.titled ? inPart.length + " " + (inPart.length > 1 ? Up : U.toLowerCase()) : esc(U) + "s " + inPart[0].article_no + " à " + inPart[inPart.length - 1].article_no} · ${pd}/${inPart.length} ${CRS.fem ? "lues" : "lus"}</small></span></summary><div class="crs-pbody">`;
        part = x.part_no; chap = null;
      }
      if (x.chapter_no !== chap) { if (x.chapter_title !== x.part_title) html += `<div class="crs-chap">${esc(x.chapter_title)}</div>`; chap = x.chapter_no; }
      html += `<a class="crs-item ${r.ids.has(x.article_no) ? "read" : ""}" href="${CRS.base}/${x.article_no}"><span class="crs-no">${x.article_no}</span><span class="crs-it">${esc(x.title)}${x.updated_2013 ? ` <span class="badge upd">MIS À JOUR 2013</span>` : ""}</span><span class="crs-ck" aria-hidden="true">${r.ids.has(x.article_no) ? "✓" : ""}</span></a>`;
    });
    if (part !== null) html += `</div></details>`;
    app.innerHTML = `${crsHero(crsTitle(), CRS.full + " — " + n + " " + Up)}
      <div class="card crs-prog"><div class="row between"><b>Ta progression</b><span>${done} / ${n} ${Up} ${CRS.fem ? "lues" : "lus"}</span></div><div class="bar"><i style="width:${pct}%"></i></div>
        ${resume ? `<a class="btn btn-primary btn-block" href="${CRS.base}/${resume.article_no}">${done ? "Reprendre" : "Commencer"} : ${esc(crsLabel(resume.article_no, resume.title))}</a>` : ""}</div>
      ${CRS.code === "CULTURE-GEN" ? `<a class="ex-banner ann-banner" href="#/culture/quiz"><span class="ex-ico" aria-hidden="true">🎯</span><span><b>Quiz de culture générale</b><small>QCM tirés des fiches, par thème ou tout mélangé, avec la bonne réponse expliquée</small></span><span class="ex-go" aria-hidden="true">${icon("next", 22)}</span></a>` : ""}
      ${CRS.code === "LEXIQUE" ? `<a class="ex-banner ann-banner" href="#/lexique/quiz"><span class="ex-ico" aria-hidden="true">🎯</span><span><b>Quiz des sigles</b><small>« Que signifie… ? » et « Quel est le sigle de… ? », par domaine ou tout mélangé</small></span><span class="ex-go" aria-hidden="true">${icon("next", 22)}</span></a>` : ""}
      <div class="card crs-search"><input id="crsQ" type="search" placeholder="🔎 Rechercher dans le cours (ex. ${esc(CRS.hint)})" value="${esc(CRS.q)}" aria-label="Rechercher dans le cours"><div id="crsRes"></div></div>
      <div class="crs-parts">${html}</div>
      <div class="tip">${icon("info", 22)}<span>Une question ? Ouvre <b>Julien – IA</b> : il cherche la réponse dans tout le cours et t'indique ${U === "Article" ? "l'article" : U === "Sujet" ? "le sujet" : U === "Partie" ? "la partie" : U === "Sigle" ? "le sigle" : U === "Fiche" ? "la fiche" : "la leçon"}.</span></div>`;
    const q = document.getElementById("crsQ");
    const run = () => { CRS.q = q.value; crsShowSearch(q.value); };
    q.addEventListener("input", run); if (CRS.q) run();
  }
  function crsShowSearch(raw) {
    const box = document.getElementById("crsRes"); if (!box) return;
    if (String(raw || "").trim().length < 2) { box.innerHTML = ""; return; }
    const res = crsSearch(raw, 8);
    box.innerHTML = res.length ? res.map((x) => `<a class="crs-hit" href="${CRS.base}/${x.it.no}"><b>${esc(crsLabel(x.it.no, x.it.title))}</b><small>${esc(x.it.text.slice(0, 160))}${x.it.text.length > 160 ? "…" : ""}</small></a>`).join("")
      : `<p class="muted small" style="margin:10px 2px 0">Aucun résultat pour « ${esc(raw)} ».</p>`;
  }
  async function crsLesson(rows, no) {
    const i = rows.findIndex((x) => x.article_no === no);
    if (i < 0) return go(CRS.base);
    const x = rows[i], prev = rows[i - 1], next = rows[i + 1], U = CRS.unit;
    await crsMarkRead(no);
    app.innerHTML = `${CRS.titled ? crsHero(x.title, x.chapter_title !== x.part_title ? x.part_title + " · " + x.chapter_title : x.part_title, crsShort(x.article_no, x.title)) : crsHero(U + " " + x.article_no, x.title, U + " " + x.article_no)}
      <article class="card crs-lesson">
        <div class="crs-meta">${CRS.titled ? `<span>${esc(CRS.name)}</span>` : `<span>${esc(CRS.partLabel)} ${x.part_no} · ${esc(x.part_title)}</span><span>${esc(x.chapter_title)}</span>`}${x.updated_2013 ? `<span class="badge upd">MIS À JOUR 2013</span>` : ""}</div>
        <div class="row tools-row" style="margin:-4px 0 12px">${listenBtn()}${reportBtn("cours", x.article_no, CRS.exam || "", CRS.name + " · " + crsLabel(x.article_no, x.title), "")}</div>
        <div class="crs-body">${x.body_html}</div>
      </article>
      <div class="crs-nav">
        ${prev ? `<a class="btn btn-ghost" href="${CRS.base}/${prev.article_no}">← ${esc(CRS.titled ? "Précédent" : U + " " + prev.article_no)}</a>` : `<span></span>`}
        <a class="btn btn-ghost" href="${CRS.base}">Sommaire</a>
        ${next ? `<a class="btn btn-primary" href="${CRS.base}/${next.article_no}">${esc(CRS.titled ? "Suivant" : U + " " + next.article_no)} →</a>` : `<a class="btn btn-primary" href="${CRS.base}">Terminé ✓</a>`}
      </div>`;
  }
  /* Recherche dans le cours (utilisée par la page et par Julien – IA) */
  function crsIndex() {
    if (CRS.idx) return CRS.idx;
    const div = document.createElement("div"), items = [];
    (CRS.data || []).forEach((L) => {
      div.innerHTML = L.body_html;
      const head = jExpand(jTok(CRS.unit + " " + L.article_no + " " + L.title + " " + L.chapter_title));
      const blocks = [...div.querySelectorAll("p, li, tr, h3")].filter((b) => !(b.tagName === "P" && b.closest("li, td")));
      const texts = blocks.map((b) => b.textContent.replace(/\s+/g, " ").trim()).filter((t) => t.length > 2);
      if (!texts.length) texts.push(L.title);
      texts.forEach((t, k) => items.push({ no: L.article_no, title: L.title, chap: L.chapter_title, k, text: t, t: new Set(head), b: new Set(jTok(t)) }));
    });
    return (CRS.idx = items);
  }
  function crsSearch(raw, max) {
    if (!CRS.data) return [];
    const m = norm(raw).match(/\b(?:art(?:icle)?|lecon)\.?\s*(\d{1,3})\b/);
    if (m && CRS.titled) { const re = new RegExp("^(article|art\\.?)\\s+" + m[1] + "\\b"); const it = crsIndex().find((x) => x.k === 0 && re.test(norm(x.title))); if (it) return [{ s: 99, it }]; }
    else if (m) { const it = crsIndex().find((x) => x.no === parseInt(m[1], 10)); if (it) return [{ s: 99, it }]; }
    const words = jExpand(jTok(raw)); if (!words.length) return [];
    const res = [];
    crsIndex().forEach((it) => {
      let s = 0, hit = 0;
      words.forEach((w) => { const mt = jMatch(w, it.t), mb = jMatch(w, it.b); if (mt || mb) { s += 2 * mt + 1.5 * mb; hit++; } });
      if (!hit) return;
      s = s * (hit / words.length) * (hit / words.length);
      if (it.k === 0) s += 0.2;
      res.push({ s, it });
    });
    res.sort((a, b) => b.s - a.s);
    const seen = new Set();
    return res.filter((r) => !seen.has(r.it.no) && seen.add(r.it.no)).slice(0, max || 4).filter((r, i, arr) => r.s >= Math.max(0.9, arr[0].s * 0.35));
  }
  function crsAnswer(res) {
    const r = res[0], it = r.it, U = CRS.unit, cc = esc(CRS.code);
    const all = crsIndex().filter((x) => x.no === it.no);
    const ctx = all.slice(Math.max(0, it.k), it.k + 2).map((x) => `<p>${esc(x.text)}</p>`).join("");
    const head = `<div class="jia-src">${esc(CRS.name)} · ${esc(it.chap)}</div><div class="jia-q">${esc(crsLabel(it.no, it.title))}</div>`;
    const more = res.length > 1 ? `<div class="jia-alts"><small>Passages proches :</small>${res.slice(1).map((a) => `<button type="button" data-jia="crs" data-course="${cc}" data-no="${a.it.no}">${esc(crsLabel(a.it.no, a.it.title))}</button>`).join("")}</div>` : "";
    return { html: head + `<div class="answer">${ctx}</div>`, extra: `<div class="jia-acts"><button type="button" data-jia="crs" data-course="${cc}" data-no="${it.no}">📖 ${CRS.titled ? "Lire : " + esc(crsShort(it.no, it.title)) : "Lire " + (U === "Article" ? "l'article" : "la leçon") + " " + it.no}</button></div>` + more };
  }
  /* cherche dans un cours donné (pour Julien – IA) */
  async function crsTry(c, raw) {
    if (!c || !crsOk(c)) return null;
    try { crsUse(c.code); await crsLoad(c); const cr = crsSearch(raw); return cr.length ? { s: cr[0].s, out: crsAnswer(cr) } : null; } catch (e) { return null; }
  }

  /* ------------------------------------------------------------------ */
  /* Bien démarrer : 3 étapes après l'activation d'un parcours           */
  /* ------------------------------------------------------------------ */
  function onbCard(exam, att, exAtt) {
    const f = Number(LS.get("fiches:" + exam.code, 0)) || 0;
    const steps = [
      [f >= 10, `Réviser 10 fiches <small class="muted">(${Math.min(f, 10)}/10)</small>`, `#/p/${exam.code}/matieres`, "Réviser"],
      [att.length > 0, "Faire un premier quiz de 10 questions", `#/p/${exam.code}/quiz`, "Quiz"],
      [exAtt.length > 0, "Passer un premier examen blanc de 10 questions", `#/p/${exam.code}/examen`, "Examen"]
    ];
    if (steps.every((x) => x[0])) return "";
    const k = steps.findIndex((x) => !x[0]);
    return `<div class="card onb-card"><b>🚀 Bien démarrer en 3 étapes</b><ol>${steps.map(([ok, t, h, l], i) => `<li class="${ok ? "done" : ""}"><span class="onb-n">${ok ? "✓" : i + 1}</span><span class="onb-t">${t}</span>${!ok && i === k ? `<a class="btn btn-primary btn-sm" href="${h}">${l} →</a>` : ""}</li>`).join("")}</ol></div>`;
  }

  /* ------------------------------------------------------------------ */
  /* Essai gratuit : 20 questions par parcours (marquées is_trial),      */
  /* lisibles par tout membre connecté, en fiches et en quiz express.    */
  /* Rien n'est enregistré : c'est une découverte avant le paiement.     */
  /* ------------------------------------------------------------------ */
  /* Limites du mode essai (modifiables ici) */
  const TRIAL_LIM = { perSubject: 3, quiz: 5, exam: 5, ia: 5 };
  const trialUsed = (code) => !!(S.trialDone && S.trialDone[code]);
  const TRIAL_DAYS = 7;   // même durée que la règle questions_trial_read de Supabase
  const trialExpired = () => !!(S.profile && S.profile.created_at && Date.now() - new Date(S.profile.created_at).getTime() > TRIAL_DAYS * 864e5);
  const trialOk = (e) => !!(e && S.profile && !isAdmin() && !S.profile.is_blocked && e.is_open && !hasAccess(e.code) && !trialUsed(e.code) && !trialExpired() && !(S.enr[e.code] && S.enr[e.code].status === "suspended"));
  const inTrial = (code) => !hasAccess(code) && trialOk(examByCode(code));
  /* Données de l'essai : toutes les matières du parcours (visibles), mais seulement les
     questions marquées « is_trial » (3 par matière au maximum). Même forme que loadExamData,
     avec trial: true. Rien n'est gardé sur le téléphone ni envoyé au serveur. */
  async function trialView(code) {
    if (S.data[code] && S.data[code].trial) return S.data[code];
    if (S.offline) throw new Error("L'essai gratuit nécessite une connexion Internet.");
    const [sj, qs] = await Promise.all([
      sb.from("subjects").select("id,name,position").eq("exam_code", code).order("position"),
      sb.from("questions").select("id,subject_id,question,answer,position" + (S.noTags ? "" : ",tags")).eq("exam_code", code).eq("is_trial", true).eq("is_active", true).order("subject_id").order("position").limit(300)
    ]);
    if (qs.error) throw new Error(/is_trial/i.test(qs.error.message || "") ? "L'essai gratuit n'est pas encore installé sur le serveur." : errText(qs.error));
    if (sj.error) throw sj.error;
    const subjects = sj.data || [], bySubject = new Map();
    subjects.forEach((s) => bySubject.set(s.id, []));
    (qs.data || []).forEach((q) => {
      if (!bySubject.has(q.subject_id)) bySubject.set(q.subject_id, []);
      const l = bySubject.get(q.subject_id); if (l.length < TRIAL_LIM.perSubject) l.push(Object.assign({ is_active: true }, q));
    });
    const questions = [].concat(...subjects.map((s) => bySubject.get(s.id) || []));
    return (S.data[code] = { trial: true, subjects, allSubjects: subjects, questions, all: questions, bySubject, savedAt: null, fromCache: false });
  }
  function trialBar(exam) {
    const pend = S.payments.find((p) => p.exam_code === exam.code && p.status === "pending");
    if (pend) return `<div class="trial-bar wait" role="status"><span>⏳ <b>Paiement en cours de vérification</b> — en attendant la validation, continue à découvrir le parcours en essai gratuit.</span><a class="btn btn-sm" href="#/p/${esc(exam.code)}/activer">Voir mon paiement</a></div>`;
    const d = S.data[exam.code], n = d && d.trial ? d.questions.length : 0;
    return `<div class="trial-bar" role="status"><span>🎁 <b>Mode essai gratuit</b>${n ? " · " + n + " questions ouvertes" : ""}. Tu vois le parcours tel qu'il s'affichera après activation : tout ce qui est marqué 🔒 se débloque avec le paiement.</span><a class="btn btn-sm" href="#/p/${esc(exam.code)}/activer">Activer · ${esc(fmtXof(exam.price_xof))}</a></div>`;
  }
  function trialCta(exam, title) {
    return `<div class="trial-cta"><h3 style="margin:0">${esc(title || "Tu veux la suite ?")}</h3>
      <p>Active le parcours complet <b>${esc(exam.name)}</b> : toutes les questions, quiz illimités, simulateur d'examen de 10 à 30 questions, Julien – IA sans limite et mode hors connexion.<br><b>${esc(fmtXof(exam.price_xof))} · paiement unique · accès illimité</b></p>
      <a class="btn btn-primary" href="#/p/${esc(exam.code)}/activer">Activer le parcours complet →</a></div>`;
  }
  /* Parties réservées au parcours complet : la page existe, mais verrouillée */
  function trialLock(exam, page) {
    const c = courseOfExam(exam.code);
    const T = {
      documents: ["Documents", "📄", "Les documents PDF de référence du parcours " + exam.name + " s'ouvrent dès l'activation du parcours."],
      annales: ["Annales de l'examen", "📜", "Les vrais sujets de l'examen " + exam.name + " avec leur corrigé officiel, à lire par session ou à passer en examen blanc, s'ouvrent dès l'activation du parcours."],
      cours: ["Cours", "📘", (coursesOfExam(exam.code).length > 1 ? "Les cours " + coursesOfExam(exam.code).map((x) => "« " + x.name + " »").join(", ") : (c ? c.full : "Le cours complet")) + " : à lire leçon par leçon avec ta progression, ils s'ouvrent dès l'activation du parcours."],
      sujets: ["Sujets corrigés", "✍️", "Les sujets corrigés du parcours " + exam.name + " (dissertation, rapports, correspondances administratives) s'ouvrent dès l'activation du parcours."],
      directive: ["Directive 2027", "📋", "Le programme officiel 2026-2027 du parcours " + exam.name + ", thème par thème avec les questions et les quiz de chaque thème, s'ouvre dès l'activation du parcours."]
    }[page];
    app.innerHTML = hero(exam, T[0], exam.full_name || exam.name, T[0]) +
      `<div class="study stack"><div class="card center trial-lock"><div style="font-size:2.6rem">${T[1]}🔒</div><h2>${esc(T[0])} : réservé au parcours complet</h2><p>${esc(T[2])}</p></div>${trialCta(exam)}</div>`;
  }

  /* ------------------------------------------------------------------ */
  /* Annales de l'examen final (sujets officiels corrigés)               */
  /* ------------------------------------------------------------------ */
  const ANN = { data: {} };
  const ANN_EXAMS = ["DAP", "DQEG"];   // parcours disposant d'annales
  async function annLoad(code) {
    if (ANN.data[code]) return ANN.data[code];
    const key = "annals:" + code;
    let rows = null;
    if (!S.offline) {
      try {
        const { data, error } = await fetchAll(() => sb.from("exam_annals").select("id,year,subject,position,question,answer,points").eq("exam_code", code).order("year", { ascending: false }).order("subject").order("position").order("id"));
        if (error) throw error;
        rows = data || [];
        if (rows.length && !isAdmin()) await idb.set(key, rows);
      } catch (e) { rows = await idb.get(key); if (!rows) { if (/exam_annals/i.test((e && e.message) || "")) rows = []; else throw e; } }
    } else rows = (await idb.get(key)) || [];
    const years = new Map();
    rows.forEach((r) => {
      if (!years.has(r.year)) years.set(r.year, new Map());
      const y = years.get(r.year);
      if (!y.has(r.subject)) y.set(r.subject, []);
      y.get(r.subject).push(r);
    });
    return (ANN.data[code] = { rows, years });
  }
  const annPts = (p) => (p ? ` <span class="badge warn">${String(p).replace(".", ",")} pt${p > 1 ? "s" : ""}</span>` : "");
  async function renderAnnales(exam, d, year) {
    const A = await annLoad(exam.code);
    if (!A.rows.length) { app.innerHTML = hero(exam, "Annales de l'examen", "Sujets officiels corrigés", "Annales") + emptyBox("Les annales de ce parcours seront bientôt disponibles."); return; }
    if (!year) {
      const ys = [...A.years.keys()];
      app.innerHTML = hero(exam, "Annales de l'examen", ys.length + " sessions officielles corrigées (" + Math.min(...ys) + "–" + Math.max(...ys) + ")", "Annales") +
        `<div class="study stack">
        <div class="tip" style="margin-top:0">${icon("info", 22)}<span>Les vrais sujets du ${esc(exam.name)} avec leur corrigé. Lis-les par session, ou passe-les en <b>examen blanc officiel</b> dans le simulateur (choisis « Sujet officiel »).</span></div>
        <div class="ann-years">${ys.map((y) => { const m = A.years.get(y), n = [...m.values()].reduce((a, l) => a + l.length, 0); return `<a class="ann-year" href="#/p/${exam.code}/annales/${y}"><b>${esc(exam.name)} ${y}</b><span>${m.size} matières · ${n} questions</span><small>${[...m.keys()].slice(0, 4).map(esc).join(" · ")}${m.size > 4 ? "…" : ""}</small></a>`; }).join("")}</div>
        <a class="ex-banner" href="#/p/${exam.code}/examen"><span class="ex-ico" aria-hidden="true">🎯</span><span><b>Passer un sujet officiel en examen blanc</b><small>Simulateur › Épreuve › « Sujet officiel »</small></span><span class="ex-go" aria-hidden="true">${icon("next", 22)}</span></a></div>`;
      return;
    }
    const m = A.years.get(Number(year));
    if (!m) return go("#/p/" + exam.code + "/annales");
    const subjects = [...m.keys()];
    app.innerHTML = hero(exam, "Sujet officiel " + exam.name + " " + year, "Corrigé officiel — " + subjects.length + " matières", "Annales " + year) +
      `<div class="study stack">
      <div class="row" style="justify-content:space-between"><a class="btn btn-ghost btn-sm" href="#/p/${exam.code}/annales">← Toutes les sessions</a><button class="btn btn-soft btn-sm" data-act="ann-all">Afficher tous les corrigés</button></div>
      ${subjects.map((s, k) => `<details class="ann-subj" ${k === 0 ? "open" : ""}><summary><b>${esc(s)}</b><span class="badge acc">${m.get(s).length} questions</span></summary>
        <ol class="ann-qs">${m.get(s).map((q) => `<li><div class="ann-q">${esc(q.question)}${annPts(q.points)}</div>
          ${q.answer ? `<button class="btn btn-soft btn-sm ann-show" data-act="ann-show">Voir le corrigé</button><div class="answer ann-a" hidden>${formatAnswer(q.answer)}</div>` : `<p class="small muted">Corrigé non fourni dans le document officiel.</p>`}
          <div class="ann-tools">${reportBtn("annale", q.id, exam.code, exam.name + " " + year + " · " + s + " : " + q.question, q.answer)}</div></li>`).join("")}</ol></details>`).join("")}
      </div>`;
  }
  function annPool(code, sid) {
    if (!sid || !String(sid).startsWith("A|")) return null;
    const [, y, sj] = String(sid).split("|"), A = ANN.data[code];
    const l = A && A.years.get(Number(y)) && A.years.get(Number(y)).get(sj);
    return (l || []).filter((q) => q.answer);
  }
  function annClick(act, el) {
    if (act === "ann-show") { const a = el.nextElementSibling; if (a) { a.hidden = !a.hidden; el.textContent = a.hidden ? "Voir le corrigé" : "Masquer le corrigé"; } return true; }
    if (act === "ann-all") { const show = el.dataset.on !== "1"; document.querySelectorAll(".ann-a").forEach((a) => (a.hidden = !show)); document.querySelectorAll(".ann-show").forEach((b) => (b.textContent = show ? "Masquer le corrigé" : "Voir le corrigé")); document.querySelectorAll(".ann-subj").forEach((x) => (x.open = show || x.open)); el.dataset.on = show ? "1" : ""; el.textContent = show ? "Masquer tous les corrigés" : "Afficher tous les corrigés"; return true; }
    return false;
  }

  /* ------------------------------------------------------------------ */
  /* Simulateur d'examen : réponses rédigées, chronomètre, note sur 20   */
  /* ------------------------------------------------------------------ */
  const EX_MAX_LEAVES = 3;                          // sorties tolérées avant remise automatique
  const EX_SIZES = [10, 15, 20, 25, 30];
  const EX_PACE = [[60, "1 min"], [90, "1 min 30"], [120, "2 min"], [180, "3 min"]];
  const EX_MAXLEN = 1500;
  const EX_V = { ok: ["ok", "✓ Juste"], part: ["warn", "◐ Partiellement juste"], weak: ["warn", "◔ Insuffisante"], bad: ["bad", "✗ Fausse"], none: ["bad", "— Sans réponse"] };
  let exTick = null, exSaveT = null;
  const exRunning = () => !!(S.exam && !S.exam.done);
  const exSave = () => { const z = S.exam; if (z && !z.done) return idb.set("examrun", z); };
  const exSaveSoon = () => { clearTimeout(exSaveT); exSaveT = setTimeout(exSave, 400); };
  const fmtNote = (n) => Number(n || 0).toLocaleString("fr-FR", { maximumFractionDigits: 2 });
  const fmtDur = (s) => { s = Math.max(0, Math.round(s || 0)); return Math.floor(s / 60) + " min " + String(s % 60).padStart(2, "0") + " s"; };
  const trunc = (t, n) => (t.length > (n || 140) ? t.slice(0, (n || 140) - 1) + "…" : t);
  function exMention(n) { return n >= 18 ? "Excellent" : n >= 16 ? "Très bien" : n >= 14 ? "Bien" : n >= 12 ? "Assez bien" : n >= 10 ? "Passable" : n >= 5 ? "Insuffisant" : "Très insuffisant"; }

  /* ----- Correcteur par notions clés ----- */
  const NUM_WORDS = { zero: "0", deux: "2", trois: "3", quatre: "4", cinq: "5", six: "6", sept: "7", huit: "8", neuf: "9", dix: "10", onze: "11", douze: "12", treize: "13", quatorze: "14", quinze: "15", seize: "16", vingt: "20", trente: "30", quarante: "40", cinquante: "50", soixante: "60", cent: "100", mille: "1000", premier: "1", premiere: "1", deuxieme: "2", troisieme: "3", quatrieme: "4", cinquieme: "5" };
  // sigles reconnus par le correcteur (ceux de Julien – IA + procédure)
  const G_ABBR = Object.assign({}, JIA_ABBR, { opj: "officier police judiciaire", apj: "agent police judiciaire", apja: "agent police judiciaire adjoint", pv: "proces verbal", gav: "garde vue", cpp: "code procedure penale" });
  const G_UNITS = { h: "heure", hr: "heure", mn: "minute", min: "minute", j: "jour", km: "kilometre", kg: "kilogramme", m: "metre", cm: "centimetre", mm: "millimetre", l: "litre", s: "seconde", sec: "seconde" };
  const G_STOP = new Set("lequel laquelle lesquels lesquelles duquel auquel dont etre etant ete ainsi aussi tres lors afin cela celui celle ceux celles cet".split(" "));
  function gTok(s) {
    return norm(s).replace(/['’]/g, " ").replace(/(\d)([a-z])/g, "$1 $2").replace(/([a-z])(\d)/g, "$1 $2").split(/[^a-z0-9]+/).filter(Boolean)
      .map((w, k, arr) => NUM_WORDS[w] || (G_UNITS[w] && k > 0 && /^\d+$/.test(arr[k - 1]) ? G_UNITS[w] : w))
      .filter((w) => /^\d+$/.test(w) || (w.length > 1 && !JIA_STOP.has(w) && !G_STOP.has(w)))
      .map((w) => (!/\d/.test(w) && w.length > 3 && /[sx]$/.test(w) && !/(ss|us|is|as)$/.test(w) ? w.slice(0, -1) : w))
      .reduce((out, w) => {                                       // « quarante huit » => 48
        const prev = out[out.length - 1];
        if (/^[1-9]$/.test(w) && /^[2-6]0$/.test(prev || "")) out[out.length - 1] = String(Number(prev) + Number(w)); else out.push(w);
        return out;
      }, []);
  }
  // découpe la réponse officielle en éléments attendus (lignes, puces, lignes de tableau, « ; »)
  function gPoints(answer) {
    let lines = String(answer || "").split(/\n/).map((l) => l.trim()).filter(Boolean);
    const intro = (l) => /:\s*$/.test(l);
    if (lines.length > 1 && lines.some((l) => !intro(l))) lines = lines.filter((l) => !intro(l));
    lines = lines.map((l) => l.replace(/^[•\-–*]\s*/, "").replace(/\s\|\s/g, " — "));
    if (lines.length === 1) {
      let segs = lines[0].split(/\s*;\s*/).filter((x) => gTok(x).length);
      if (segs.length < 2 && gTok(lines[0]).length > 8) { const c = lines[0].split(/\s*,\s*/).filter((x) => gTok(x).length >= 2); if (c.length >= 2) segs = c; }
      if (segs.length >= 2) lines = segs;
    }
    return lines.map((text) => ({ text, kw: [...new Set(gTok(text))] })).filter((p) => p.kw.length);
  }
  function gHit(w, C) {
    if (/\d/.test(w)) return C.has(w) ? 1 : 0;                 // les chiffres doivent être exacts
    if (C.has(w) || jMatch(w, C) >= 0.7) return 1;             // fautes, pluriels, débuts de mots
    if (w.length >= 6) { const r = w.slice(0, 5); for (const t of C) if (t.length >= 6 && t.startsWith(r)) return 1; }   // même racine (commettre / commise…)
    const ab = G_ABBR[w];                                        // sigle attendu écrit en toutes lettres
    if (ab && ab !== w) { const t = gTok(ab); if (t.length && t.every((x) => C.has(x) || jMatch(x, C) >= 0.7)) return 1; }
    return 0;
  }
  function gWordMap(text) {
    const m = new Map();
    String(text).split(/[^A-Za-zÀ-ÿ0-9]+/).forEach((w) => { const t = gTok(w)[0]; if (t && !m.has(t)) m.set(t, w); });
    return m;
  }
  function gradeOne(it) {
    const resp = String(it.resp || "").trim();
    const points = gPoints(it.answer);
    if (!resp) return { credit: 0, verdict: "none", found: [], missing: [], missKw: [], single: points.length <= 1 };
    const C = new Set();
    gTok(resp).forEach((w) => { C.add(w); const ab = G_ABBR[w]; if (ab && ab !== w) gTok(ab).forEach((x) => C.add(x)); });
    if (!points.length) {
      const ok = norm(resp).replace(/[^a-z0-9]/g, "") === norm(it.answer).replace(/[^a-z0-9]/g, "");
      return { credit: ok ? 1 : 0, verdict: ok ? "ok" : "bad", found: [], missing: [], missKw: [], single: true };
    }
    let sum = 0; const found = [], missing = [], missKw = [];
    points.forEach((p) => {
      const hits = p.kw.map((w) => gHit(w, C));
      const ratio = hits.reduce((a, b) => a + b, 0) / p.kw.length;
      const nums = p.kw.map((w, k) => (/\d/.test(w) ? hits[k] : null)).filter((h) => h !== null);
      // un chiffre attendu (durée, nombre, article…) absent ou faux : l'élément ne rapporte rien
      const pc = nums.length && !nums.some(Boolean) ? 0 : ratio >= 0.75 ? 1 : ratio >= 0.5 ? 0.75 : ratio >= 0.3 ? 0.5 : ratio >= 0.15 ? 0.25 : 0;
      sum += pc;
      (pc >= 0.75 ? found : missing).push(p.text);
      if (pc < 1) { const wm = gWordMap(p.text); p.kw.forEach((w, k) => { if (!hits[k]) missKw.push(wm.get(w) || w); }); }
    });
    const r = sum / points.length;
    const credit = r >= 0.8 ? 1 : r >= 0.55 ? 0.75 : r >= 0.35 ? 0.5 : r >= 0.15 ? 0.25 : 0;
    const verdict = credit === 1 ? "ok" : credit >= 0.5 ? "part" : credit > 0 ? "weak" : "bad";
    return { credit, verdict, found, missing, missKw: [...new Set(missKw)].slice(0, 8), single: points.length === 1 };
  }

  /* ----- Écran de configuration ----- */
  async function loadExamAttempts(code) {
    const uid = S.session.user.id;
    const pend = ((await idb.get("pending")) || []).filter((r) => r.rpc === "complete_exam" && r.uid === uid && r.args.p_exam === code)
      .map((r) => ({ id: "p" + r.at, subject_id: r.args.p_subject_id, total: r.args.p_total, note20: r.args.p_note20, duration_s: r.args.p_duration_s, leaves: r.args.p_leaves, created_at: new Date(r.at).toISOString(), pending: true }));
    let list = [];
    try {
      if (S.offline) throw new Error("Failed to fetch");
      const { data, error } = await sb.from("exam_attempts").select("id,subject_id,total,note20,duration_s,leaves,created_at").eq("user_id", uid).eq("exam_code", code).order("created_at", { ascending: false }).limit(30);
      if (error) throw error;
      list = data || [];
      idb.set("exatt:" + code, { uid, list });
    } catch (e) { const c = await idb.get("exatt:" + code); list = c && c.uid === uid ? c.list : []; }
    return pend.reverse().concat(list);
  }
  async function renderExamSim(exam, d) {
    const z = S.exam;
    if (z && z.uid === S.session.user.id) {
      if (!z.done && z.exam !== exam.code) return go("#/p/" + z.exam + "/examen");
      if (z.exam === exam.code) {
        if (z.done) return drawExamResult();
        if (Date.now() >= z.endsAt) return finishExam("time");
        if (z.leaves >= EX_MAX_LEAVES) return finishExam("leaves");
        return drawExamRun();
      }
    }
    const top = hero(exam, "Simulateur d'examen", "Mets-toi dans les conditions du jour J : réponses rédigées, chronomètre et note sur 20.", "Examen");
    if (!d.questions.length) { app.innerHTML = top + emptyBox("Le simulateur sera disponible dès que les questions de ce parcours seront publiées."); return; }
    const hist = d.trial ? [] : await loadExamAttempts(exam.code).catch(() => []);
    const A = !d.trial && ANN_EXAMS.includes(exam.code) ? await annLoad(exam.code).catch(() => null) : null;
    const annOpts = d.trial ? (ANN_EXAMS.includes(exam.code) ? `<optgroup label="🔒 Sujets officiels (après activation)"><option disabled>Annales corrigées ${esc(exam.name)} : disponibles dans le parcours complet</option></optgroup>` : "") : A && A.rows.length ? `<optgroup label="🎯 Sujets officiels (annales corrigées)">${[...A.years.keys()].map((y) => [...A.years.get(y).entries()].map(([s, l]) => { const n = l.filter((q) => q.answer).length; return n ? `<option value="A|${y}|${esc(s)}">Sujet officiel ${esc(exam.name)} ${y} — ${esc(s)} (${n} q.)</option>` : ""; }).join("")).join("")}</optgroup>` : "";
    const subjName = (id) => (d.allSubjects.find((s) => s.id === id) || {}).name || "Tout le parcours";
    const avg = hist.length ? hist.reduce((a, x) => a + Number(x.note20), 0) / hist.length : 0;
    app.innerHTML = top + `<div class="study stack"><div class="card"><form id="examForm">
        <label for="exSub">Épreuve</label><select id="exSub"><option value="">Tout le parcours ${esc(exam.name)} (${d.questions.length} questions, toutes matières)</option>${d.subjects.map((s) => { const n = (d.bySubject.get(s.id) || []).length; return n ? `<option value="${s.id}">${esc(s.name)} (${n})</option>` : `<option disabled>🔒 ${esc(s.name)} (après activation)</option>`; }).join("")}${annOpts}</select>
        <label>Nombre de questions</label><div class="radio-cards ex-sizes">${d.trial ? `<label><input type="radio" name="exNum" value="${TRIAL_LIM.exam}" checked> ${TRIAL_LIM.exam} 🎁</label>` + EX_SIZES.map((n) => `<label title="Parcours complet" style="opacity:.55"><input type="radio" name="exNum" value="${n}" disabled> 🔒 ${n}</label>`).join("") : EX_SIZES.map((n) => `<label><input type="radio" name="exNum" value="${n}" ${n === 10 ? "checked" : ""}> ${n}</label>`).join("")}</div>
        ${d.trial ? `<p class="hint">🎁 Essai gratuit : examen blanc de ${TRIAL_LIM.exam} questions, avec la vraie notation sur 20 et le corrigé détaillé. 10 à 30 questions après activation.</p>` : ""}
        <label for="exPace">Temps par question</label><select id="exPace">${EX_PACE.map(([s, l]) => `<option value="${s}" ${s === 90 ? "selected" : ""}>${l}</option>`).join("")}</select>
        <p class="hint" id="exDur"></p>
        <div class="ex-rules"><b>📋 Règlement de l'épreuve</b><ul>
          <li>Les questions sont tirées au hasard. Tu rédiges chaque réponse avec tes propres mots.</li>
          <li>Pendant l'épreuve : pas de fiches, pas de recherche, pas de Julien – IA. Le copier-coller est désactivé.</li>
          <li>Chaque sortie de l'application est notée sur ta copie. À la ${EX_MAX_LEAVES}<sup>e</sup> sortie, la copie est remise automatiquement.</li>
          <li>À la fin du temps, la copie est remise automatiquement, telle quelle.</li>
          <li>Tu peux revenir sur une question tant que tu n'as pas remis ta copie.</li>
          <li>Tu ne sais pas ? Touche « 🤷 Je ne sais pas » : la question ira dans « Mes questions à revoir ».</li>
          <li>Après la correction, tu vérifies toi-même ta copie avec le corrigé : ta note est ajustée si tu avais bon avec tes propres mots.</li></ul></div>
        <p class="hint">💡 Premier examen ? Commence par <b>10 questions</b> sur une seule matière.</p>
        <label class="check"><input type="checkbox" id="exHonor"> Je m'engage sur l'honneur à composer seul(e), sans aucun document.</label>
        <button class="btn btn-primary btn-block" style="margin-top:14px">Commencer l'épreuve</button></form></div>
        ${hist.length ? `<div class="card"><h3>Mes derniers examens</h3><p class="small muted">${hist.length} examen${hist.length > 1 ? "s" : ""} · moyenne ${fmtNote(Math.round(avg * 4) / 4)}/20</p><div class="table-wrap"><table class="t"><tr><th>Date</th><th>Épreuve</th><th>Note</th><th>Durée</th></tr>${hist.slice(0, 10).map((a) => `<tr><td>${esc(fmtDate(a.created_at))}</td><td>${esc(subjName(a.subject_id))} <span class="muted small">(${a.total} q.)</span></td><td><b>${fmtNote(a.note20)}/20</b> <span class="muted small">${esc(exMention(Number(a.note20)))}</span>${a.pending ? ' <span class="badge warn">À ENVOYER</span>' : ""}</td><td class="small">${esc(fmtDur(a.duration_s))}</td></tr>`).join("")}</table></div></div>` : ""}
      </div>`;
    const upd = () => {
      const n = Number((document.querySelector('input[name="exNum"]:checked') || {}).value) || 10;
      const sid = document.getElementById("exSub").value, off = annPool(exam.code, sid), pool = off ? off.length : sid ? (d.bySubject.get(Number(sid)) || []).length : d.questions.length;
      const real = off ? pool : Math.min(n, pool), pace = Number(document.getElementById("exPace").value) || 90;
      document.getElementById("exDur").textContent = "Durée de l'épreuve : " + fmtDur(real * pace).replace(" 00 s", "") + " pour " + real + " question" + (real > 1 ? "s" : "") + (real < n ? " (seulement " + pool + " disponible" + (pool > 1 ? "s" : "") + (sid ? " dans cette matière)" : " dans ce parcours)") : "") + ".";
    };
    document.getElementById("examForm").addEventListener("change", upd); upd();
  }
  function startExam(ev) {
    ev.preventDefault();
    const code = parts()[1], d = S.data[code]; if (!d || exRunning()) return;
    if (!document.getElementById("exHonor").checked) return toast("Coche l'engagement sur l'honneur pour commencer.", "err");
    const sid = document.getElementById("exSub").value;
    let n = Number((document.querySelector('input[name="exNum"]:checked') || {}).value) || 10;
    if (d.trial) n = Math.min(n, TRIAL_LIM.exam);
    const pace = Number(document.getElementById("exPace").value) || 90;
    const off = d.trial ? null : annPool(code, sid);
    if (off) {
      if (!off.length) return toast("Aucune question corrigée dans ce sujet.", "err");
      const [, y, sj] = sid.split("|"), t0 = Date.now();
      S.exam = {
        uid: S.session.user.id, exam: code, subjectId: null, scope: "Sujet officiel " + code + " " + y + " — " + sj, official: true,
        items: off.map((q) => ({ id: null, subject_id: null, sname: code + " " + y + " · " + sj, question: q.question, answer: q.answer, resp: "" })),
        i: 0, pace, startedAt: t0, endsAt: t0 + off.length * pace * 1000, leaves: 0, done: false
      };
      exSave(); drawExamRun(); window.scrollTo(0, 0); return;
    }
    const pool = sid ? (d.bySubject.get(Number(sid)) || []) : d.questions;
    if (!pool.length) return toast("Aucune question disponible pour cette sélection.", "err");
    const sname = (id) => (d.allSubjects.find((s) => s.id === id) || {}).name || "";
    const want = Math.min(n, pool.length);
    let picked;
    if (sid) picked = shuffle(pool).slice(0, want);
    else {
      // tout le parcours : questions réparties équitablement entre les matières
      const groups = d.subjects.map((s) => shuffle(d.bySubject.get(s.id) || [])).filter((g) => g.length);
      picked = [];
      for (let k = 0; picked.length < want && groups.some((g) => g.length); k++) { const g = groups[k % groups.length]; if (g.length) picked.push(g.pop()); }
      picked = shuffle(picked);
    }
    const now = Date.now();
    S.exam = {
      uid: S.session.user.id, exam: code, subjectId: sid ? Number(sid) : null, scope: sid ? sname(Number(sid)) : "Tout le parcours",
      items: picked.map((q) => ({ id: q.id, subject_id: q.subject_id, sname: sname(q.subject_id), question: q.question, answer: q.answer, resp: "" })),
      i: 0, pace, startedAt: now, endsAt: now + picked.length * pace * 1000, leaves: 0, done: false, trial: !!d.trial
    };
    exSave(); drawExamRun(); window.scrollTo(0, 0);
  }

  /* ----- Épreuve ----- */
  function drawExamRun() {
    const z = S.exam, exam = examByCode(z.exam), it = z.items[z.i];
    document.documentElement.classList.add("in-exam");
    try { jRefresh(); } catch (e) { /* */ }
    const answered = () => z.items.filter((x) => x.resp.trim()).length;
    const last = z.i >= z.items.length - 1;
    app.innerHTML = `<div class="ex-run">
      <div class="ex-bar"><div><b>Examen ${esc(exam.name)}</b><small>${esc(z.scope)} · ${z.items.length} questions</small></div><div class="ex-timer" id="exTimer">--:--</div></div>
      <div class="bar" style="margin-bottom:12px"><i style="width:${((z.i + 1) / z.items.length) * 100}%"></i></div>
      ${z.leaves ? `<div class="ex-warn">⚠️ ${z.leaves} sortie${z.leaves > 1 ? "s" : ""} de l'application notée${z.leaves > 1 ? "s" : ""} sur ta copie. À la ${EX_MAX_LEAVES}<sup>e</sup>, ta copie sera remise automatiquement.</div>` : ""}
      <article class="qcard ex-q">${watermark()}
        <div class="qmeta"><span class="badge acc">${esc(it.sname)}</span><span class="muted small">Question ${z.i + 1} / ${z.items.length}</span></div>
        <div class="qtext">${esc(it.question)}</div>
        <textarea id="exResp" class="ex-resp" rows="6" maxlength="${EX_MAXLEN}" spellcheck="false" autocomplete="off" autocorrect="off" aria-label="Ta réponse" placeholder="Rédige ta réponse ici…">${esc(it.resp)}</textarea>
        <div class="ex-count small muted" id="exCount">${it.resp.length} / ${EX_MAXLEN}</div></article>
      ${it.skip ? `<div class="ex-skipnote">🤷 Marquée « Je ne sais pas ». Tu peux quand même écrire une réponse.</div>` : ""}
      <div class="nav-q"><button class="btn btn-ghost" data-act="ex-prev" ${z.i === 0 ? "disabled" : ""}>← Précédente</button>${it.resp.trim() ? "" : `<button class="btn btn-soft" data-act="ex-skip">🤷 Je ne sais pas</button>`}${last ? `<button class="btn btn-primary" data-act="ex-submit">Remettre ma copie</button>` : `<button class="btn btn-primary" data-act="ex-next">Suivante →</button>`}</div>
      <div class="ex-grid" aria-label="Aller à une question">${z.items.map((x, k) => `<button type="button" data-act="ex-go" data-k="${k}" class="${k === z.i ? "cur" : ""} ${x.resp.trim() ? "done" : x.skip ? "skip" : ""}" aria-label="Question ${k + 1}">${k + 1}</button>`).join("")}</div>
      <div class="row between ex-foot"><span class="small muted" id="exAnsw">${answered()} / ${z.items.length} réponses rédigées</span>${last ? "" : `<button class="btn btn-bad btn-sm" data-act="ex-submit">Remettre ma copie</button>`}</div>
    </div>`;
    const ta = document.getElementById("exResp");
    ta.addEventListener("input", () => {
      it.resp = ta.value; if (ta.value.trim()) it.skip = false;
      document.getElementById("exCount").textContent = ta.value.length + " / " + EX_MAXLEN;
      const b = app.querySelector(`.ex-grid [data-k="${z.i}"]`); if (b) b.classList.toggle("done", !!ta.value.trim());
      document.getElementById("exAnsw").textContent = answered() + " / " + z.items.length + " réponses rédigées";
      exSaveSoon();
    });
    if (window.innerWidth > 700) ta.focus();
    exStartTick();
  }
  function exStartTick() {
    clearInterval(exTick);
    const upd = () => {
      const z = S.exam;
      if (!exRunning()) { clearInterval(exTick); return; }
      const left = Math.max(0, Math.round((z.endsAt - Date.now()) / 1000));
      const el = document.getElementById("exTimer");
      if (el) { el.textContent = String(Math.floor(left / 60)).padStart(2, "0") + ":" + String(left % 60).padStart(2, "0"); el.classList.toggle("low", left <= 60); }
      if (left <= 0) { clearInterval(exTick); finishExam("time"); }
    };
    upd(); exTick = setInterval(upd, 1000);
  }
  function exAction(act, el) {
    const z = S.exam; if (!exRunning()) return;
    const ta = document.getElementById("exResp"); if (ta) z.items[z.i].resp = ta.value;
    if (act === "ex-prev" && z.i > 0) z.i--;
    if (act === "ex-next" && z.i < z.items.length - 1) z.i++;
    if (act === "ex-go") z.i = Math.max(0, Math.min(z.items.length - 1, Number(el.dataset.k) || 0));
    if (act === "ex-skip") { const cur = z.items[z.i]; if (!cur.resp.trim()) cur.skip = true; if (z.i < z.items.length - 1) z.i++; }
    if (act === "ex-submit") {
      const empty = z.items.filter((x) => !x.resp.trim() && !x.skip).length;
      if (!confirm(empty ? `Il reste ${empty} question${empty > 1 ? "s" : ""} sans réponse. Remettre quand même ta copie ? Tu ne pourras plus la modifier.` : "Remettre ta copie ? Tu ne pourras plus la modifier.")) return;
      return finishExam("user");
    }
    exSave(); drawExamRun(); window.scrollTo(0, 0);
  }
  async function finishExam(reason) {
    const z = S.exam; if (!z || z.done) return;
    const ta = document.getElementById("exResp"); if (ta && z.items[z.i]) z.items[z.i].resp = ta.value;
    clearInterval(exTick); clearTimeout(exSaveT);
    z.items.forEach((it) => { it.g = gradeOne(it); });
    trackActivity(z.items.length);
    z.items.forEach((it) => { if (it.id != null && it.g.credit < 0.5) srsAdd(z.exam, { id: it.id }); });
    z.score = z.items.reduce((a, x) => a + x.g.credit, 0);
    z.note20 = Math.round((z.score / z.items.length) * 80) / 4;      // arrondi au quart de point
    z.autoNote20 = z.note20;
    z.endedAt = Math.min(Date.now(), z.endsAt); z.reason = reason; z.done = true;
    await idb.del("examrun");
    document.documentElement.classList.remove("in-exam");
    await saveExam();
    const p = parts();
    if (!(p[0] === "p" && p[1] === z.exam && p[2] === "examen")) return go("#/p/" + z.exam + "/examen");
    drawExamResult(); window.scrollTo(0, 0);
  }
  async function saveExam() {
    const z = S.exam; if (z.saved || z.pending || z.trial) return;
    const args = {
      p_exam: z.exam, p_subject_id: z.subjectId, p_total: z.items.length, p_score: z.score, p_note20: z.note20,
      p_duration_s: Math.round((z.endedAt - z.startedAt) / 1000), p_leaves: z.leaves,
      p_details: z.items.map((x) => ({ q: x.id, c: x.g.credit, r: x.resp.slice(0, 600) }))
    };
    try {
      if (S.offline) throw new Error("Failed to fetch");
      const { data, error } = await sb.rpc("complete_exam", args);
      if (error) throw error;
      z.saved = true; z.attemptId = data;
    } catch (e) {
      if (isNetErr(e)) { z.pendAt = Date.now(); await queuePending({ uid: S.session.user.id, at: z.pendAt, rpc: "complete_exam", args }); z.pending = true; }
      else z.saveErr = errText(e);
    }
  }

  /* ----- Vérification de la copie par le candidat ----- */
  const exCredit = (x) => (x.self != null ? x.self : x.g.credit);
  let exSelfT = null;
  function exSelf(el) {
    const z = S.exam; if (!z || !z.done) return;
    const x = z.items[Number(el.dataset.k)]; if (!x) return;
    const v = Number(el.dataset.v);
    x.self = x.self === v ? null : v;                    // un 2e appui annule le choix
    if (x.id != null && exCredit(x) >= 1) srsRemove(x.id); else if (x.id != null && exCredit(x) < 0.5) srsAdd(z.exam, { id: x.id });
    z.score = z.items.reduce((a, it) => a + exCredit(it), 0);
    z.note20 = Math.round((z.score / z.items.length) * 80) / 4;
    const y = window.scrollY; drawExamResult(); window.scrollTo(0, y);
    clearTimeout(exSelfT); exSelfT = setTimeout(exSelfSave, 700);
  }
  async function exSelfSave() {
    const z = S.exam; if (!z || !z.done) return;
    const det = z.items.map((x) => ({ q: x.id, c: exCredit(x), r: x.resp.slice(0, 600), a: x.g.credit }));
    try {
      if (z.attemptId) { const { error } = await sb.rpc("lk_review_exam", { p_id: z.attemptId, p_score: z.score, p_details: det }); if (error) throw error; }
      else if (z.pending) {
        const list = (await idb.get("pending")) || [], r = list.find((p) => p.at === z.pendAt && p.rpc === "complete_exam");
        if (r) { r.args.p_score = z.score; r.args.p_note20 = z.note20; r.args.p_details = det; await idb.set("pending", list); }
      }
    } catch (e) { toast("Note vérifiée non enregistrée : " + errText(e), "err"); }
  }

  /* ----- Résultat et corrigé ----- */
  function exNotes(g) {
    if (g.single) return g.missKw.length ? `<p class="ex-miss">✗ Notions attendues absentes de ta réponse : <b>${g.missKw.map(esc).join(", ")}</b></p>` : "";
    return (g.found.length ? `<div class="ex-found"><small>✓ Éléments trouvés</small><ul>${g.found.map((t) => `<li>${esc(trunc(t))}</li>`).join("")}</ul></div>` : "") +
      (g.missing.length ? `<div class="ex-missl"><small>✗ Éléments manquants ou incomplets</small><ul>${g.missing.map((t) => `<li>${esc(trunc(t))}</li>`).join("")}</ul></div>` : "");
  }
  function exCorr(x, k) {
    const g = x.g, sv = x.self == null ? g.verdict : x.self >= 1 ? "ok" : x.self > 0 ? "part" : "bad";
    const v = x.skip && g.verdict === "none" ? ["bad", "🤷 Je ne savais pas"] : EX_V[sv];
    const canSelf = g.verdict !== "ok" && g.verdict !== "none";
    const selfBox = canSelf ? `<div class="ex-self"><small>Compare avec le corrigé : avais-tu bon avec tes propres mots ?</small><div class="row">${[[1, "✓ J'avais bon"], [0.5, "◐ À moitié"], [0, "✗ Non"]].map(([val, l]) => `<button type="button" class="btn btn-sm ${x.self === val ? "btn-primary" : "btn-ghost"}" data-act="exs-self" data-k="${k}" data-v="${val}">${l}</button>`).join("")}</div></div>` : "";
    return `<div class="ex-corr ${g.verdict}">
      <div class="row between"><span class="small muted">Question ${k + 1} · ${esc(x.sname)}</span><span class="badge ${v[0]}">${v[1]} · ${fmtNote(exCredit(x))}/1${x.self != null && x.self !== g.credit ? " (vérifiée par toi)" : ""}</span></div>
      <p class="ex-cq"><b>${esc(x.question)}</b></p>
      <div class="ex-mine"><small>Ta réponse</small>${x.resp.trim() ? `<p>${esc(x.resp.trim()).replace(/\n/g, "<br>")}</p>` : `<p class="muted"><i>Aucune réponse</i></p>`}</div>
      ${g.verdict !== "ok" && g.verdict !== "none" ? exNotes(g) : ""}
      <details ${g.verdict === "ok" ? "" : "open"}><summary>Corrigé officiel</summary><div class="answer">${formatAnswer(x.answer)}</div></details>
      ${selfBox}
    </div>`;
  }
  function drawExamResult() {
    const z = S.exam, exam = examByCode(z.exam);
    document.documentElement.classList.remove("in-exam");
    try { jRefresh(); } catch (e) { /* */ }
    const pct = Math.round((z.note20 / 20) * 100);
    const vOf = (x) => (x.self == null ? x.g.verdict : x.self >= 1 ? "ok" : x.self > 0 ? "part" : "bad");
    const cnt = (...v) => z.items.filter((x) => v.includes(vOf(x))).length;
    const nNone = cnt("none"), nSelf = z.items.filter((x) => x.g.verdict !== "ok" && x.g.verdict !== "none").length;
    const checked = z.items.some((x) => x.self != null);
    const bySub = new Map();
    z.items.forEach((x) => { const b = bySub.get(x.sname) || { n: 0, s: 0 }; b.n++; b.s += exCredit(x); bySub.set(x.sname, b); });
    const weak = [...bySub].filter(([, b]) => b.s / b.n < 0.5).map(([k]) => k);
    const reasonTxt = { time: "⏱️ Temps écoulé : ta copie a été remise automatiquement.", leaves: `🚫 Copie remise automatiquement après ${z.leaves} sorties de l'application.` }[z.reason] || "";
    const saveTxt = z.trial ? "🎁 Essai gratuit : ce résultat n'est pas enregistré. Après activation, chaque examen blanc est ajouté à ta progression." : z.saved ? "Résultat enregistré dans ta progression." : z.pending ? "📴 Résultat gardé sur le téléphone : il sera envoyé dès le retour d'Internet." : "Résultat non enregistré" + (z.saveErr ? " : " + z.saveErr : ".");
    app.innerHTML = hero(exam, "Résultat de l'examen", exMention(z.note20) + " — " + z.scope, "Examen") + `<div class="study stack">
      <div class="card center ex-score">
        <div class="score-ring" style="--p:${pct}"><div>${fmtNote(z.note20)}<small>/20</small></div></div>
        <h2>${esc(exMention(z.note20))}</h2>
        <p class="muted">${z.note20 >= 10 ? "Moyenne atteinte ✓ Continue comme ça !" : nNone >= z.items.length / 2 ? `Tu as laissé ${nNone} question${nNone > 1 ? "s" : ""} sans réponse : c'est normal au début. Elles sont ajoutées à « Mes questions à revoir ». Révise-les, puis retente un examen de 10 questions : tu verras la différence.` : "Chaque examen te fait progresser. Vérifie ta copie ci-dessous, puis retravaille les points manquants."}</p>
        ${checked && z.autoNote20 != null && z.autoNote20 !== z.note20 ? `<p class="small"><b>Note après ta vérification : ${fmtNote(z.note20)}/20</b> <span class="muted">(correction automatique : ${fmtNote(z.autoNote20)}/20)</span></p>` : ""}
        ${reasonTxt ? `<div class="ex-warn">${esc(reasonTxt)}</div>` : ""}
        <div class="ex-kpis"><div><b>${cnt("ok")}</b><span>Justes</span></div><div><b>${cnt("part", "weak")}</b><span>Partielles</span></div><div><b>${cnt("bad")}</b><span>Fausses</span></div><div><b>${nNone}</b><span>Sans réponse</span></div></div>
        <p class="small muted">Points : <b>${fmtNote(z.score)} / ${z.items.length}</b> · Durée : ${esc(fmtDur((z.endedAt - z.startedAt) / 1000))} · Sorties détectées : ${z.leaves}</p>
        <p class="small muted">${esc(saveTxt)}</p>
        <div class="row" style="justify-content:center"><button class="btn btn-primary" data-act="ex-again">Nouvel examen</button><a class="btn btn-ghost" href="#/p/${exam.code}/matieres">Réviser les matières</a></div>
      </div>
      ${bySub.size > 1 ? `<div class="card"><h3>Bilan par matière</h3><div class="table-wrap"><table class="t"><tr><th>Matière</th><th>Questions</th><th>Note /20</th></tr>${[...bySub].map(([k, b]) => { const n = Math.round((b.s / b.n) * 80) / 4; return `<tr><td>${esc(k)}</td><td>${b.n}</td><td><b>${fmtNote(n)}</b> <span class="muted small">${esc(exMention(n))}</span></td></tr>`; }).join("")}</table></div>${weak.length ? `<p class="small" style="margin-top:10px">📌 À retravailler en priorité : <b>${weak.map(esc).join(", ")}</b></p>` : ""}</div>` : ""}
      ${nSelf ? `<div class="card ex-selfinfo"><b>✍️ Vérifie ta copie</b><p class="small" style="margin:6px 0 0">La correction automatique compare des mots-clés : elle peut se tromper si tu as répondu juste avec tes propres mots. Sous chaque réponse, compare avec le corrigé et indique si tu avais bon. <b>Ta note se met à jour</b>.</p></div>` : ""}
      <div class="card"><h3>Corrigé détaillé</h3>${z.items.map(exCorr).join("")}</div>
      ${nNone + cnt("bad", "weak") ? `<a class="ex-banner rv-banner" href="#/p/${exam.code}/revoir"><span class="ex-ico" aria-hidden="true">🔁</span><span><b>Revoir les questions ratées</b><small>Elles sont dans « Mes questions à revoir » : révise-les avant ton prochain examen</small></span><span class="ex-go" aria-hidden="true">${icon("next", 22)}</span></a>` : ""}
      ${z.trial ? trialCta(exam, z.note20 >= 10 ? "Belle copie ! Passe à la vitesse supérieure" : "Entraîne-toi sur tout le parcours") : ""}
      <p class="hint center">Correction automatique par notions clés : chaque réponse est comparée aux éléments attendus du corrigé officiel (fautes d'orthographe, pluriels, racines de mots et sigles tolérés), puis tu peux la vérifier toi-même. En cas de doute, fie-toi au corrigé officiel.</p>
    </div>`;
  }

  /* ----- Surveillance de l'épreuve ----- */
  document.addEventListener("visibilitychange", () => {
    if (!exRunning() || !document.documentElement.classList.contains("in-exam")) return;
    if (document.hidden) { S.exam.leaves++; exSave(); return; }
    if (S.exam.leaves >= EX_MAX_LEAVES) return finishExam("leaves");
    if (Date.now() >= S.exam.endsAt) return finishExam("time");
    toast(`⚠️ Sortie de l'application détectée (${S.exam.leaves}/${EX_MAX_LEAVES}). Elle est notée sur ta copie.`, "err");
    drawExamRun();
  });
  ["copy", "cut", "paste", "drop", "contextmenu"].forEach((t) => document.addEventListener(t, (e) => {
    if (!exRunning() || !document.documentElement.classList.contains("in-exam")) return;
    e.preventDefault();
    if (t === "paste" || t === "drop") toast("Le collage est désactivé pendant l'examen.", "err");
  }));
  window.addEventListener("beforeunload", (e) => { if (exRunning()) { exSave(); e.preventDefault(); e.returnValue = ""; } });

  /* Déconnexion automatique après inactivité */
  let lastActive = Date.now();
  ["click", "keydown", "touchstart", "scroll"].forEach((t) => window.addEventListener(t, () => (lastActive = Date.now()), { passive: true }));
  // Le candidat reste connecté (même après une longue pause ou une mise en veille du téléphone).
  // Option facultative : déconnexion des administrateurs seulement, si INACTIVITY_LOGOUT_ADMIN_MINUTES est défini dans config.js.
  setInterval(() => {
    const mins = Number(C.INACTIVITY_LOGOUT_ADMIN_MINUTES || 0);
    if (mins > 0 && S.session && !S.offline && isAdmin() && Date.now() - lastActive > mins * 60000) { logout(); toast("Déconnexion automatique après inactivité."); }
  }, 60000);

  /* ------------------------------------------------------------------ */
  /* Démarrage                                                          */
  /* ------------------------------------------------------------------ */
  async function boot() {
    setFooter();
    if (!configured) return route();
    try {
      if (!navigator.onLine) throw new Error("Failed to fetch");
      await loadExams();
      const { data } = await sb.auth.getSession();
      S.session = data.session || null;
      if (S.session) await loadAccount();
    } catch (e) {
      if (isNetErr(e)) await enterOffline();
      /* sinon l'écran d'erreur est géré par route() */
    }
    // reprise d'un examen interrompu (rechargement, fermeture de l'application…) : le chronomètre a continué
    if (S.session && S.session.user) {
      const run = await idb.get("examrun");
      if (run && run.uid === S.session.user.id && !run.done) S.exam = run;
    }
    if (!S.offline && S.session) { flushPending(); setTimeout(prefetchOffline, 2500); }
    sb.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_OUT") {
        if (!userLogout && hasStoredSession()) return;   // simple coupure réseau : on garde la session
        S.session = null; S.profile = null; route();
      }
      else if (session && !S.offline) S.session = session;
    });
    route();
    setTimeout(streakNudge, 4000);
  }
  boot();

  if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost")) {
    window.addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => {}));
  }

  /* ===== Installation de l'application (Android, iPhone, ordinateur) =====
     Tant que l'application n'est pas installée, un écran d'installation s'affiche
     à chaque ouverture sur téléphone, et un bandeau « Installer » reste visible. */
  (function installer() {
    const ua = navigator.userAgent || "";
    const isIOS = /iphone|ipad|ipod/i.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    const isAndroid = /android/i.test(ua);
    const isMobile = isIOS || isAndroid;
    const inApp = /FBAN|FBAV|FB_IAB|Instagram|Line\/|Snapchat|TikTok|musical_ly|; wv\)/i.test(ua);
    const iosSafari = isIOS && /safari/i.test(ua) && !/crios|fxios|edgios|opios/i.test(ua);
    let deferred = null;
    const installed = () => window.matchMedia("(display-mode: standalone)").matches || window.matchMedia("(display-mode: fullscreen)").matches || navigator.standalone === true;
    if (installed()) return;

    const shareIco = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12M8 7l4-4 4 4"/><path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7"/></svg>';
    const dotsIco = '<b class="inst-k">⋮</b>';

    function steps() {
      if (inApp) return `<p class="inst-warn">Tu as ouvert le lien depuis une autre application. Pour installer, ouvre-le dans <b>${isIOS ? "Safari" : "Chrome"}</b> :</p>
        <ol class="inst-steps"><li>Touche ${dotsIco} ou ${shareIco} en haut ou en bas de l'écran ;</li><li>Choisis <b>« Ouvrir dans ${isIOS ? "Safari" : "Chrome"} »</b> (ou « Ouvrir dans le navigateur ») ;</li><li>L'écran d'installation apparaîtra.</li></ol>
        <button class="btn btn-ghost btn-block" data-inst="copy">Copier le lien</button>`;
      if (isIOS) return `${iosSafari ? "" : `<p class="inst-warn">Sur iPhone, le plus simple est d'utiliser <b>Safari</b>.</p>`}
        <ol class="inst-steps"><li>Touche le bouton <b>Partager</b> ${shareIco} ${iosSafari ? "en bas de l'écran" : "(en haut ou en bas)"} ;</li><li>Fais défiler et choisis <b>« Sur l'écran d'accueil »</b> ;</li><li>Touche <b>Ajouter</b> en haut à droite.</li></ol>`;
      if (deferred) return `<button class="btn btn-primary btn-block inst-go" data-inst="go">Installer maintenant</button>`;
      return `<ol class="inst-steps"><li>Touche le menu ${dotsIco} en haut à droite de Chrome ;</li><li>Choisis <b>« Installer l'application »</b> ou <b>« Ajouter à l'écran d'accueil »</b> ;</li><li>Confirme avec <b>Installer</b>.</li></ol>`;
    }

    let overlay = null;
    function showOverlay() {
      if (installed()) return;
      if (!overlay) { overlay = document.createElement("div"); overlay.className = "inst-overlay"; overlay.setAttribute("role", "dialog"); overlay.setAttribute("aria-modal", "true"); document.body.appendChild(overlay); }
      overlay.innerHTML = `<div class="inst-box"><img src="logo512.png" alt="" width="84" height="84" class="inst-logo">
        <h2>Installe LUKOS-REVISION</h2><p class="muted">Installe l'application sur ton téléphone : elle s'ouvrira en plein écran, depuis son icône, comme une vraie application.</p>
        ${steps()}<button class="inst-later" data-inst="later">Continuer dans le navigateur pour l'instant</button></div>`;
      overlay.hidden = false; document.documentElement.classList.add("inst-lock");
    }
    function hideOverlay() { if (overlay) overlay.hidden = true; document.documentElement.classList.remove("inst-lock"); }

    let bar = null;
    function showBar() {
      if (installed() || (!isMobile && !deferred)) return;
      if (!bar) { bar = document.createElement("div"); bar.className = "inst-bar"; document.body.appendChild(bar); document.documentElement.classList.add("has-inst-bar"); }
      bar.innerHTML = `<img src="logo-header.png" alt="" width="30" height="30"><span><b>Application non installée</b><small>Installe-la pour un accès rapide</small></span><button class="btn btn-sm inst-btn" data-inst="${deferred ? "go" : "open"}">Installer</button>`;
    }
    function done() { hideOverlay(); if (bar) { bar.remove(); bar = null; } document.documentElement.classList.remove("has-inst-bar"); }

    async function promptInstall() {
      if (!deferred) return showOverlay();
      deferred.prompt();
      try { const r = await deferred.userChoice; if (r && r.outcome === "accepted") { deferred = null; done(); toast("Installation en cours… L'icône LUKOS-REVISION va apparaître sur ton écran d'accueil.", "ok"); return; } } catch (e) { /* ignoré */ }
      deferred = null; showBar();
    }

    window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); deferred = e; showBar(); if (overlay && !overlay.hidden) showOverlay(); });
    window.addEventListener("appinstalled", () => { deferred = null; done(); });
    document.addEventListener("click", (e) => {
      const t = e.target.closest("[data-inst]"); if (!t) return;
      const a = t.getAttribute("data-inst");
      if (a === "go") promptInstall();
      else if (a === "open") showOverlay();
      else if (a === "later") hideOverlay();
      else if (a === "copy") { const u = location.href.split("#")[0]; (navigator.clipboard ? navigator.clipboard.writeText(u) : Promise.reject()).then(() => toast("Lien copié : colle-le dans " + (isIOS ? "Safari" : "Chrome") + ".", "ok")).catch(() => toast(u)); }
    });
    window.matchMedia("(display-mode: standalone)").addEventListener("change", (m) => { if (m.matches) done(); });

    showBar();
    if (isMobile) setTimeout(showOverlay, 900);
  })();
  void sleep;

  /* ----- Œil pour afficher / masquer les mots de passe ----- */
  const EYE_ON = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>';
  const EYE_OFF = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/><path d="M14.12 14.12a3 3 0 1 1-4.24-4.24"/><path d="M1 1l22 22"/></svg>';
  function addEyes(root) {
    (root || document).querySelectorAll('input[type="password"]:not([data-eye])').forEach((inp) => {
      inp.dataset.eye = "1";
      const wrap = document.createElement("div"); wrap.className = "pw-wrap";
      inp.parentNode.insertBefore(wrap, inp); wrap.appendChild(inp);
      const b = document.createElement("button"); b.type = "button"; b.className = "pw-eye";
      b.setAttribute("aria-label", "Afficher le mot de passe"); b.innerHTML = EYE_ON;
      b.addEventListener("click", () => {
        const show = inp.type === "password";
        inp.type = show ? "text" : "password";
        b.innerHTML = show ? EYE_OFF : EYE_ON;
        b.setAttribute("aria-label", show ? "Masquer le mot de passe" : "Afficher le mot de passe");
        inp.focus();
      });
      wrap.appendChild(b);
    });
  }
  addEyes();
  new MutationObserver(() => addEyes()).observe(document.body, { childList: true, subtree: true });
})();
