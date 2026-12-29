/* FixIt Pakistan - frontend. All application records live in MongoDB and are reached through js/api.js.
   The browser keeps only two preferences: fx_city and fx_lang. */
const SLOTS = ["09:00", "11:00", "13:00", "15:00", "17:00"];
const STATUSES = ["Pending", "Confirmed", "In Progress", "Completed", "Cancelled"];
let CITIES = ["Lahore", "Islamabad", "Rawalpindi", "Karachi", "Faisalabad", "Multan", "Peshawar"];
let META = { neighbourhoods: {}, complaintTypes: [] };
let CATS = [];              // active categories from the server: {name, icon, description, providers}
let USER = null, PROVIDER = null, SAVED = new Set(), UNREAD = 0, PREFDATE = "";

/* ===== helpers ===== */
const $ = id => document.getElementById(id);
const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const rs = n => "Rs " + Number(n || 0).toLocaleString();
const when = d => new Date(d).toLocaleString();
const todayPk = () => new Date(Date.now() + 5 * 3600000).toISOString().slice(0, 10);
const toast = (m, e) => { $("tm").textContent = m; $("tt").className = "toast " + (e ? "text-bg-danger" : "text-bg-success"); bootstrap.Toast.getOrCreateInstance($("tt")).show(); };
const bdg = s => `<span class="badge-s ${esc(String(s).replace(/ /g, ""))}">${esc(s)}</span>`;
const btn = (t, f, c = "btn-out") => `<button type="button" class="btn btn-sm ${c} ms-1 mb-1" onclick="${f}">${t}</button>`;
const sc = a => `<div class="row g-3 my-2">${a.map(x => `<div class="col-6 col-md-3"><div class="stat">${x[0]}<br><b>${x[1]}</b></div></div>`).join("")}</div>`;
const tbl = (h, r) => r.length ? `<div class="table-responsive"><table class="table bg-white align-middle"><thead><tr>${h.map(x => `<th>${x}</th>`).join("")}</tr></thead><tbody>${r.map(c => `<tr>${c.map(x => `<td>${x}</td>`).join("")}</tr>`).join("")}</tbody></table></div>` : `<p class="text-secondary">Nothing here yet.</p>`;
const pan = (t, h) => `<div class="dpanel"><h5 class="mb-3">${t}</h5>${h}</div>`;
const opts = (list, sel) => list.map(x => `<option ${x === sel ? "selected" : ""}>${esc(x)}</option>`).join("");
const empty = t => `<p class="text-secondary">${t}</p>`;
const spinner = `<div class="text-center py-5 w-100" role="status"><div class="spinner-border text-success"></div><div class="small text-secondary mt-2">Loading…</div></div>`;
const failed = (e, retry) => `<div class="alert alert-danger w-100" role="alert">${esc(e.message)} <button type="button" class="btn btn-sm btn-out ms-2" onclick="${retry}">Try again</button></div>`;

// Runs a button action once at a time and reports any error.
const busy = new Set();
async function act(key, fn) {
  if (busy.has(key)) return;
  busy.add(key);
  try { await fn(); }
  catch (e) { toast(e.message, 1); console.warn(e.code || e); }
  finally { busy.delete(key); }
}

/* ===== images and language ===== */
const av = n => { const h = [...String(n)].reduce((a, c) => a + c.charCodeAt(0), 0) % 360; return "data:image/svg+xml," + encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 80 80'><rect width='80' height='80' fill='hsl(${h},45%,38%)'/><circle cx='40' cy='31' r='14' fill='#fff' opacity='.92'/><path d='M12 80c2-20 16-28 28-28s26 8 28 28z' fill='#fff' opacity='.92'/></svg>`); };
const UR = { "Home": "ہوم", "Services": "خدمات", "Find Professionals": "ماہرین تلاش کریں", "How It Works": "کیسے کام کرتا ہے", "About Us": "ہمارے بارے میں", "Sign In": "سائن اِن", "Become a Provider": "فراہم کنندہ بنیں", "Book a Service": "سروس بُک کریں" };
let lang = localStorage.getItem("fx_lang") || "en";
const tr = k => lang === "ur" && UR[k] ? UR[k] : k;
function applyLang() { document.documentElement.dir = lang === "ur" ? "rtl" : "ltr"; document.querySelectorAll("[data-i18n]").forEach(e => e.textContent = tr(e.dataset.i18n)); renderNav(); }
function setLang() { lang = lang === "en" ? "ur" : "en"; localStorage.setItem("fx_lang", lang); applyLang(); }

/* ===== header ===== */
function renderNav() {
  const u = USER;
  $("acct").innerHTML = u ? `<img src="${av(u.name)}" width="32" height="32" class="rounded-circle" alt="Your avatar"><span class="text-white small">${esc(u.name)}</span><a class="btn btn-sm btn-light position-relative" href="#dash" onclick="DS='notes'" aria-label="Notifications"><i class="bi bi-bell"></i><span class="badge bg-success position-absolute top-0 start-100 translate-middle">${UNREAD}</span></a><a class="btn btn-sm btn-fx" href="#dash">Dashboard</a><button class="btn btn-sm btn-out bg-transparent text-white border-light" onclick="signOut()">Sign out</button>`
    : `<a class="btn btn-sm btn-outline-light" href="#sign-in">${tr("Sign In")}</a><a class="btn btn-sm btn-outline-light" href="#provider-register">${tr("Become a Provider")}</a><a class="btn btn-sm btn-fx" href="#find">${tr("Book a Service")}</a>`;
}
async function refreshUnread() {
  UNREAD = 0;
  if (USER) try { UNREAD = (await API.get("/notifications", { limit: 1 })).unread; } catch (e) {}
  renderNav();
}

/* ===== discovery ===== */
const cicon = c => (CATS.find(x => x.name === c) || {}).icon || "tools";
function pcard(p) {
  const f = SAVED.has(p.id);
  return `<div class="col-md-6 col-lg-3 rv"><div class="pcard text-center"><div class="top"><i class="bi bi-${esc(p.categoryIcon || cicon(p.category))}"></i></div><img class="av" src="${av(p.name)}" alt="Demo avatar of ${esc(p.name)}"><div class="p-3"><h6 class="mb-0">${esc(p.name)} <i class="bi bi-patch-check-fill text-success" title="Demo-approved"></i></h6><small class="text-secondary">${esc(p.category)} · ${esc(p.city)} · ${p.experienceYears} yrs</small><div class="my-2"><i class="bi bi-star-fill text-warning"></i> ${p.rating ? p.rating.toFixed(1) : "New"} <small class="text-secondary">(${p.reviewCount} reviews)</small></div><span class="badge-s ${p.availableNow ? "Paid" : "Unpaid"}">${p.availableNow ? "Available" : "Busy"}</span><div class="fw-semibold my-2">From ${rs(p.price)}</div><div class="d-flex gap-2"><a class="btn btn-out btn-sm flex-fill" href="#provider/${p.id}">View profile</a><button class="btn btn-fx btn-sm flex-fill" onclick="openB('${p.id}')">Book now</button><button class="btn btn-out btn-sm" aria-label="${f ? "Remove from saved" : "Save professional"}" data-save="${p.id}" onclick="tf('${p.id}')"><i class="bi bi-heart${f ? "-fill" : ""}"></i></button></div></div></div></div>`;
}
function needCustomer(msg) {
  if (!USER) { toast(msg, 1); authOpen("in"); return false; }
  if (USER.role !== "customer") { toast("Only customer accounts can do that.", 1); return false; }
  return true;
}
let pend = null;
function tf(id) {
  if (!needCustomer("Sign in as a customer to save professionals.")) return;
  act("save" + id, async () => {
    if (SAVED.has(id)) { await API.del("/saved/" + id); SAVED.delete(id); }
    else { await API.put("/saved/" + id, {}); SAVED.add(id); }
    document.querySelectorAll(`[data-save="${id}"] i`).forEach(i => i.className = "bi bi-heart" + (SAVED.has(id) ? "-fill" : ""));
    if (location.hash === "#dash" && DS === "saved") renderD();
  });
}
function cat(i) { const n = typeof i === "number" ? CATS[i].name : i; $("fcat").value = n; $("fcity").value = ""; $("q").value = ""; go("find"); }
function go(v) { if (location.hash === "#" + v) route(); else location.hash = v; }

/* ===== home ===== */
async function renderTop() {
  $("cats").innerHTML = CATS.map((c, i) => `<div class="col-6 col-md-3 col-lg-2"><div class="cat" role="button" tabindex="0" onclick="cat(${i})"><i class="bi bi-${esc(c.icon)}"></i><div class="mt-2 fw-semibold small">${esc(c.name)}</div><small class="text-secondary">${c.providers} pros</small></div></div>`).join("") || empty("No service categories yet.");
  try {
    const [s, top] = await Promise.all([API.get("/stats"), API.get("/providers", { sort: "rating", limit: 8 })]);
    $("stats").innerHTML = [[s.providers, "Approved providers"], [CITIES.length, "Cities"], [s.averageRating ? s.averageRating.toFixed(1) : "New", "Average rating"], [s.bookings, "Bookings made"]].map(x => `<div class="col-6"><div class="stat"><b>${x[0]}</b><br>${x[1]}</div></div>`).join("");
    $("top").innerHTML = top.items.map(pcard).join("") || `<p>No approved professionals yet.</p>`;
    document.querySelectorAll("[data-city]").forEach(e => e.textContent = (s.providersByCity[e.dataset.city] || 0) + " professionals");
    const p = top.items[0];
    $("hcard").classList.toggle("d-none", !p);
    if (p) {
      $("hav").src = av(p.name); $("hav").alt = "Demo avatar of " + p.name;
      $("hname").textContent = p.name; $("hsub").textContent = p.category + " · " + p.city;
      $("hrate").textContent = p.rating ? p.rating.toFixed(1) : "New"; $("hcount").textContent = `(${p.reviewCount} reviews)`;
      $("htag").textContent = p.rating ? "Top rated" : "New on FixIt";
    }
    rvo();
  } catch (e) { $("top").innerHTML = failed(e, "renderTop()"); }
}
function setCity() { const v = $("lc").value; localStorage.setItem("fx_city", v); $("cityLbl").textContent = v; $("fcity").value = v; $("hc").value = v; bootstrap.Modal.getInstance($("lm")).hide(); toast("City set to " + v); renderP(); }
function hsearch(e) {
  e.preventDefault();
  if (!$("hcat").value || !$("hc").value) return $("herr").textContent = "Choose a service and a city to search.";
  if ($("hdate").value && $("hdate").value < todayPk()) return $("herr").textContent = "Pick today or a later date.";
  $("herr").textContent = "";
  PREFDATE = $("hdate").value;
  $("q").value = ""; $("fcat").value = $("hcat").value; $("fcity").value = $("hc").value; go("find");
}

/* ===== booking ===== */
function openB(id) {
  if (!USER) pend = id;
  if (!needCustomer("Sign in as a customer to book.")) return;
  act("openB", async () => {
    const d = await API.get("/providers/" + id);
    if (!d.services.length) return toast("This provider has no active services right now.", 1);
    $("bid").value = id; $("bt").textContent = "Book " + d.provider.name;
    $("bsv").innerHTML = d.services.map(s => `<option value="${s.id}">${esc(s.name)} · ${rs(s.price)}</option>`).join("");
    $("bd").min = todayPk(); $("bd").value = PREFDATE >= todayPk() ? PREFDATE : ""; $("berr").textContent = "";
    await fillSlots();
    bootstrap.Modal.getOrCreateInstance($("bm")).show();
  });
}
let slotSeq = 0;
async function fillSlots() {
  const id = $("bid").value, date = $("bd").value, seq = ++slotSeq;
  if (!date) return $("bs").innerHTML = `<option value="">Pick a date first</option>`;
  try {
    const r = await API.get(`/providers/${id}/slots`, { date });
    if (seq === slotSeq) $("bs").innerHTML = r.slots.map(s => `<option>${s}</option>`).join("") || `<option value="">No slots that day</option>`;
  } catch (e) { if (seq === slotSeq) $("berr").textContent = e.message; }
}
function book(e) {
  e.preventDefault();
  const form = e.target, er = m => { $("berr").textContent = m; };
  if (!$("bd").value || $("bd").value < todayPk()) return er("Pick today or a future date.");
  if (!$("bs").value) return er("No free slot at that time. Choose another date or time.");
  if ($("ba").value.trim().length < 5) return er("Enter your address.");
  if ($("bp").value.trim().length < 5) return er("Describe the problem (at least 5 characters).");
  act("book", async () => {
    try {
      const b = await API.post("/bookings", { providerId: $("bid").value, serviceId: $("bsv").value, date: $("bd").value, slot: $("bs").value, address: $("ba").value.trim(), problem: $("bp").value.trim(), method: $("bpm").value });
      bootstrap.Modal.getInstance($("bm")).hide(); form.reset(); PREFDATE = "";
      toast(`Booking ${b.number} sent to ${b.providerName}`); DS = "bookings"; go("dash"); refreshUnread();
    } catch (x) { er(x.message); if (x.code === "SLOT_UNAVAILABLE") fillSlots(); }
  });
}
const reload = () => { renderD(); refreshUnread(); };
function setSt(id, s) {
  if (s === "Cancelled" && !confirm("Cancel this booking?")) return;
  act("st" + id, async () => { try { await API.patch(`/bookings/${id}/status`, { status: s }); } finally { reload(); } });
}
function resch(id, current) {
  const date = prompt("New date (YYYY-MM-DD)", current);
  if (!date || date === current) return;
  act("rs" + id, async () => { await API.patch(`/bookings/${id}/reschedule`, { date: date.trim() }); toast("Rescheduled"); reload(); });
}

/* ===== simulated payments: no real money, no credentials ===== */
function payOpen(id, label) { $("pbid").value = id; $("psum").textContent = label; $("pfail").checked = false; $("pgo").disabled = false; $("pgo").textContent = "Pay now"; bootstrap.Modal.getOrCreateInstance($("pm")).show(); }
function payGo() {
  act("pay", async () => {
    $("pgo").disabled = true; $("pgo").textContent = "Processing…";
    try {
      const r = await API.post(`/bookings/${$("pbid").value}/payments`, { simulateFailure: $("pfail").checked });
      if (r.paymentStatus === "Paid") toast("Demo payment successful"); else toast("Demo payment failed. You can retry.", 1);
    } finally { bootstrap.Modal.getInstance($("pm")).hide(); reload(); }
  });
}
function cash(id) { act("cash" + id, async () => { await API.post(`/bookings/${id}/cash-collected`); toast("Cash collection recorded (demo)"); reload(); }); }
function reqRefund(id) {
  const reason = prompt("Why are you requesting a refund? (optional)", "");
  if (reason === null) return;
  act("rf" + id, async () => { await API.post("/refunds", { bookingId: id, reason: reason.trim().slice(0, 500) }); toast("Refund request sent. No real money moves."); reload(); });
}
function refund(id, decision) { act("rfd" + id, async () => { await API.patch("/admin/refunds/" + id, { decision }); reload(); }); }
function receipt(id) {
  const w = open("", "_blank", "width=440,height=520"); // opened before waiting, so it is not blocked
  if (!w) return toast("Allow pop-ups to see the receipt.", 1);
  act("rc" + id, async () => {
    try {
      const { booking: b, payment: t, notice } = await API.get(`/bookings/${id}/receipt`);
      w.document.write(`<body style="font-family:sans-serif;padding:24px"><h2>FixIt Pakistan · Receipt</h2><p>Booking ${esc(b.number)}${t ? " · " + esc(t.number) : ""}</p><p>Customer: ${esc(b.customerName)}<br>Provider: ${esc(b.providerName)}<br>Service: ${esc(b.serviceName)}<br>Date: ${b.date} ${b.slot}<br>Method: ${esc(b.method)}<br>Payment: ${b.paymentStatus}</p><h3>Total: ${rs(b.price)}</h3><small>${esc(notice)}</small><br><br><button onclick="print()">Print / save as PDF</button>`);
      w.document.close();
    } catch (e) { w.close(); throw e; }
  });
}

/* ===== reviews ===== */
function revOpen(id) { $("rbid").value = id; $("rt").value = ""; ["rs", "rsw", "rsp", "rsc", "rsv"].forEach(i => $(i).value = "5"); bootstrap.Modal.getOrCreateInstance($("rm")).show(); }
function revSave(e) {
  e.preventDefault();
  act("rev", async () => {
    await API.post("/reviews", { bookingId: $("rbid").value, stars: +$("rs").value, work: +$("rsw").value, punct: +$("rsp").value, comm: +$("rsc").value, value: +$("rsv").value, text: $("rt").value.trim() });
    bootstrap.Modal.getInstance($("rm")).hide(); toast("Thanks for your review"); reload();
  });
}
function hideRev(id, hidden) { act("hr" + id, async () => { await API.patch(`/admin/reviews/${id}/visibility`, { hidden }); reload(); }); }
function revReport(id) { act("rr" + id, async () => { await API.post(`/reviews/${id}/report`); toast("Reported to admin"); reload(); }); }

/* ===== auth pages: #sign-in #sign-up #provider-register #forgot #reset/<token> ===== */
let mode = "in", isP = false, step = 1, resetToken = "";
function authOpen(m) { go(m === "up" ? "sign-up" : m === "fg" ? "forgot" : "sign-in"); }
function setMode(k, arg) { mode = k === "forgot" ? "fg" : k === "sign-in" ? "in" : k === "reset" ? "reset" : "up"; resetToken = arg || ""; isP = k === "provider-register"; step = 1; draw(); }
const sh = (c, on) => document.querySelectorAll(c).forEach(e => e.classList.toggle("d-none", !on));
function draw() {
  const up = mode === "up", fg = mode === "fg", inn = mode === "in", re = mode === "reset";
  $("atitle").textContent = inn ? "Welcome back" : fg ? "Reset your password" : re ? "Choose a new password" : isP ? "Become a provider" : "Create your account";
  $("asub").textContent = inn ? "Sign in to manage bookings, jobs and payments." : fg ? "Enter your email. In this demo the reset link appears in the server terminal." : re ? "The new password needs at least 8 characters." : isP ? "Tell us about your trade and we'll review your application." : "Book trusted professionals in a few taps.";
  sh(".gname", up && (!isP || step === 1)); sh(".gemail", !re && (!up || !isP || step === 1)); sh(".gpw", inn || re || (up && (!isP || step === 1))); sh(".gup", up || re);
  sh(".gcust", up && !isP); sh(".gp2", isP && step === 2); sh(".gp3", isP && step === 3); sh(".gterms", up && (!isP || step === 3)); sh(".gdemo", inn); sh(".gstep", isP);
  document.querySelector('label[for="ap"]').textContent = re ? "New password" : "Password";
  $("stp").textContent = ["", "Step 1 of 3 · Personal information", "Step 2 of 3 · Professional details", "Step 3 of 3 · Review and submit"][step];
  $("abk").classList.toggle("d-none", !(isP && step > 1));
  $("asb").textContent = inn ? "Sign in" : fg ? "Send reset link (demo)" : re ? "Save new password" : isP && step < 3 ? "Next" : "Create account";
  $("alinks").innerHTML = inn ? `<a href="#sign-up">Create account</a> · <a href="#forgot">Forgot password?</a> · <a href="#provider-register">Become a provider</a>` : `<a href="#sign-in">Already have an account? Sign in</a>`;
  $("aerr").textContent = ""; $("aok").textContent = ""; $("aHead").textContent = isP ? "Turn your skills into opportunities." : "Fix it. Book it. Done.";
  if (isP && step === 3) $("rev").innerHTML = `<b>${esc($("an").value)}</b><br>${esc($("ae").value)}<br>${esc($("ac").value)} in ${esc($("pcity").value)} · ${+$("exp").value} yrs · from ${rs(+$("pp").value)}<br>Status after submit: <b>Pending admin approval</b>`;
}
function fillHoods() { $("phood").innerHTML = `<option value="">Not specified</option>` + opts(META.neighbourhoods[$("pcity").value] || []); }
function pwS() { const v = $("ap").value, s = [v.length >= 8, /[A-Z]/.test(v), /[0-9]/.test(v), /[^A-Za-z0-9]/.test(v)].filter(Boolean).length; $("pbi").style.width = s * 25 + "%"; $("pbi").style.background = ["#DC3545", "#DC3545", "#F4B942", "#168A36", "#168A36"][s]; }
const demo = (e, p) => { $("ae").value = e; $("ap").value = p; $("aerr").textContent = ""; };

function auth(ev) {
  ev.preventDefault();
  const email = $("ae").value.trim().toLowerCase(), password = $("ap").value, er = m => { $("aerr").textContent = m; };
  if (mode !== "reset" && !/^\S+@\S+\.\S+$/.test(email)) return er("Enter a valid email address.");
  if (mode === "up") {
    if (!isP || step === 1) { if ($("an").value.trim().length < 2) return er("Enter your name."); if (password.length < 8) return er("Password needs at least 8 characters."); }
    if (isP && step === 2) { if (+$("pp").value < 200) return er("Base estimate must be at least Rs 200."); if ($("pd").value.trim().length < 10) return er("Describe your work in at least 10 characters."); }
    if (isP && step < 3) { step++; return draw(); }
    if (!$("at").checked) return er("Please accept the terms to continue.");
  }
  er("");
  act("auth", async () => {
    $("asb").disabled = true;
    try {
      if (mode === "fg") { const r = await API.post("/auth/forgot-password", { email }); return $("aok").textContent = r.message; }
      if (mode === "reset") { await API.post("/auth/reset-password", { token: resetToken, password }); $("af").reset(); toast("Password changed. Please sign in."); return go("sign-in"); }
      let r;
      if (mode === "in") r = await API.post("/auth/login", { email, password });
      else {
        const base = { name: $("an").value.trim(), email, password, acceptTerms: true };
        r = isP ? await API.post("/auth/register-provider", { ...base, city: $("pcity").value, neighbourhood: $("phood").value, category: $("ac").value, experienceYears: +$("exp").value, basePrice: +$("pp").value, bio: $("pd").value.trim() })
          : await API.post("/auth/register", { ...base, city: $("ucity").value });
        if (isP) toast("Application submitted. Status: Pending approval.");
      }
      await signedIn(r);
    } catch (x) {
      if (isP && x.code === "EMAIL_TAKEN") { step = 1; draw(); }
      er(x.message);
    } finally { $("asb").disabled = false; }
  });
}
async function setSession(r) {
  USER = r ? r.user : null; PROVIDER = r ? r.provider : null; SAVED = new Set(); DS = "overview";
  if (USER && USER.role === "customer") try { SAVED = new Set((await API.get("/saved")).items.map(p => p.id)); } catch (e) {}
  await refreshUnread();
}
async function signedIn(r) {
  await setSession(r); $("af").reset(); toast("Signed in as " + USER.name); renderTop();
  const p = pend; pend = null;
  if (p && USER.role === "customer") { go("find"); openB(p); } else go("dash");
}
function signOut() {
  act("out", async () => {
    try { await API.post("/auth/logout"); } catch (e) { if (e.code === "NETWORK") throw e; }
    await setSession(null); renderTop(); go("home"); toast("Signed out");
  });
}
API.onSessionLost(e => {
  if (!USER) return;
  USER = null; PROVIDER = null; SAVED = new Set(); UNREAD = 0; renderNav();
  document.querySelectorAll(".modal.show").forEach(m => bootstrap.Modal.getInstance(m)?.hide());
  $("dashbody").innerHTML = ""; go("sign-in"); toast(e.message, 1);
});

/* ===== public pages ===== */
const ph = (t, s) => `<div class="ph"><div class="container"><h1 class="fw-bold">${t}</h1><p class="opacity-75 mb-0">${s}</p></div></div>`;
const wrap = h => `<div class="container py-5">${h}</div>`;
const steps = a => `<div class="row g-3">${a.map((s, i) => `<div class="col-md-3"><div class="cat text-start"><span class="badge-s Paid">0${i + 1}</span><i class="bi bi-${s[0]} d-block my-2"></i><h6>${s[1]}</h6><small class="text-secondary">${s[2]}</small></div></div>`).join("")}</div>`;
const SP = [["grid", "Choose a Service", "Pick a home-service category."], ["people", "Compare Professionals", "Check ratings, price and availability."], ["calendar-check", "Book Your Appointment", "Choose a date and time slot."], ["star", "Track and Review", "Follow the job, then rate the work."]];
const FAQ = [["How do I book?", "Search or pick a service, open a provider, choose a date and time, then confirm. You must sign in as a customer."], ["Can I cancel?", "Yes, while a booking is Pending or Confirmed, from your dashboard. If it was already paid, a refund request is created."], ["How do providers join?", "Use Become a Provider. An admin reviews the application."], ["Are payments real?", "No. Easypaisa and JazzCash options are demos and no money moves."], ["How do I complain?", "Sign in as a customer and open Complaints in your dashboard."], ["Where is my data stored?", "In the project's database. This is a university demo, so do not enter sensitive information."]];
const PAGES = {
  services: () => ph("Services", "Home help across Pakistan.") + wrap(`<div class="row g-3">${CATS.map((c, i) => `<div class="col-6 col-lg-3 rv"><div class="cat text-start" role="button" tabindex="0" onclick="cat(${i})"><i class="bi bi-${esc(c.icon)}"></i><h6 class="mt-2">${esc(c.name)}</h6><small class="text-secondary">${esc(c.description)}</small><div class="small text-success mt-2">${c.providers} demo professionals</div></div></div>`).join("")}</div>`),
  how: () => ph("How It Works", "Simple journeys for customers and providers.") + wrap(`<h3 class="mb-3">For customers</h3>${steps(SP)}<h3 class="my-4">For providers</h3>${steps([["person-plus", "Apply", "Register with your trade details."], ["patch-check", "Get reviewed", "An admin approves your profile."], ["inbox", "Accept jobs", "Manage requests and slots."], ["cash-coin", "Get paid", "Track demo earnings."]])}`),
  about: () => ph("About FixIt Pakistan", "A home-services marketplace built for Pakistani households.") + wrap(`<div class="row g-4"><div class="col-md-6"><h4>Our mission</h4><p class="text-secondary">Make finding a reliable electrician, plumber or AC technician as easy as ordering a ride.</p><h4>The problem</h4><p class="text-secondary">Households rely on word of mouth, unclear prices and no way to track a job.</p></div><div class="col-md-6"><h4>The solution</h4><p class="text-secondary">One place to compare professionals, see estimates, book a slot, follow progress and leave a review.</p><a class="btn btn-fx" href="#provider-register">Become a Provider</a></div></div><div class="mt-4">${steps(SP)}</div>`),
  contact: () => ph("Contact us", "We read every message.") + wrap(`<div class="row g-4"><div class="col-md-5"><div class="gbl"><h4 class="text-white">Support</h4><p><i class="bi bi-envelope"></i> support@fixit.demo<br><i class="bi bi-telephone"></i> +92 300 0000000 (demo)<br><i class="bi bi-geo-alt"></i> Lahore, Pakistan</p><small>No real email is sent.</small></div></div><div class="col-md-7">${cform()}</div></div>`),
  faq: () => ph("FAQ", "Quick answers about the demo platform.") + wrap(`<div class="accordion">${FAQ.map((f, i) => `<div class="accordion-item"><h2 class="accordion-header"><button class="accordion-button collapsed" data-bs-toggle="collapse" data-bs-target="#f${i}">${f[0]}</button></h2><div id="f${i}" class="accordion-collapse collapse"><div class="accordion-body">${f[1]}</div></div></div>`).join("")}</div>`),
  help: () => ph("Help Center", "Search the guides.") + wrap(`<input class="form-control mb-3" placeholder="Search help articles" oninput="document.querySelectorAll('.ha').forEach(e=>e.style.display=e.textContent.toLowerCase().includes(this.value.toLowerCase())?'':'none')" aria-label="Search help">${FAQ.map(f => `<div class="stat mb-2 ha"><b>${f[0]}</b><br>${f[1]}</div>`).join("")}`),
  privacy: () => ph("Privacy Policy", "How this demo handles data.") + wrap(`<p>This is a university prototype. Accounts, bookings and messages are stored in the project's MongoDB database. Passwords are stored as bcrypt hashes, and sign-in uses a protected cookie. Your browser keeps only your city and language preferences. Do not enter real payment or identity details.</p>`),
  terms: () => ph("Terms and Conditions", "Please read.") + wrap(`<p>FixIt Pakistan is a demonstration. Providers are fictional and not independently verified. Prices are demonstration estimates, not market rates. Payments, refunds and payouts are simulated and no money is transferred.</p>`),
  404: () => ph("Page not found", "That page does not exist.") + wrap(`<a class="btn btn-fx" href="#home">Go home</a> <a class="btn btn-out" href="#services">Browse services</a>`)
};
const reviewCard = x => `<div class="stat mb-2">${"★".repeat(x.stars)} <b>${esc(x.customerName)}</b><br>${esc(x.text)}</div>`;
async function providerPage(id) {
  const el = $("v-page"), hash = location.hash;
  el.innerHTML = wrap(spinner);
  try {
    const [d, rv] = await Promise.all([API.get("/providers/" + id), API.get(`/providers/${id}/reviews`, { limit: 50 })]);
    if (location.hash !== hash) return;
    const p = d.provider;
    el.innerHTML = ph(esc(p.name), esc(p.category) + " · " + esc(p.neighbourhood ? p.neighbourhood + ", " + p.city : p.city)) + wrap(`<div class="row g-4"><div class="col-md-4 text-center"><img class="rounded-circle mb-3" width="140" height="140" src="${av(p.name)}" alt="Demo avatar of ${esc(p.name)}"><div><i class="bi bi-star-fill text-warning"></i> ${p.rating ? p.rating.toFixed(1) : "New"} (${p.reviewCount} reviews)</div><div class="my-2">${bdg("Approved")} <span class="badge-s Confirmed">Demo profile</span></div><button class="btn btn-fx w-100" onclick="openB('${p.id}')">Book now</button><div class="small text-secondary text-start mt-3">${[5, 4, 3, 2, 1].map(n => `<div>${n}★ ${d.distribution[n]}</div>`).join("")}</div></div><div class="col-md-8"><h4>About</h4><p class="text-secondary">${esc(p.bio || `${p.name} offers ${p.category.toLowerCase()} services in ${p.city}. Fictional demo profile.`)}</p><h4>Services &amp; pricing</h4>${d.services.map(s => `<p class="mb-1">${esc(s.name)} · ${rs(s.price)} <small class="text-secondary">(${s.minutes} min)</small></p>`).join("") || empty("No active services.")}<h4 class="mt-3">Reviews</h4>${rv.items.map(reviewCard).join("") || empty("No reviews yet.")}</div></div>`);
  } catch (e) { if (location.hash === hash) el.innerHTML = e.status === 404 || e.status === 400 ? PAGES[404]() : wrap(failed(e, "route()")); }
}
const cform = () => `<form class="ecard row g-3" onsubmit="cf(event)" novalidate><div class="col-md-6"><label class="form-label">Name</label><input name="n" class="form-control"></div><div class="col-md-6"><label class="form-label">Email</label><input name="e" type="email" class="form-control"></div><div class="col-12"><label class="form-label">Message</label><textarea name="m" rows="4" class="form-control"></textarea></div><div class="col-12"><button class="btn btn-fx">Send message</button> <small class="text-danger" role="alert"></small></div></form>`;
function cf(ev) {
  ev.preventDefault();
  const form = ev.target, f = form.elements, w = form.querySelector("small");
  if (f.n.value.trim().length < 2 || !/^\S+@\S+\.\S+$/.test(f.e.value) || f.m.value.trim().length < 10) return w.textContent = "Enter your name, a valid email and a message (10+ characters).";
  act("contact", async () => {
    const r = await API.post("/contact", { name: f.n.value.trim(), email: f.e.value.trim(), message: f.m.value.trim() });
    form.reset(); w.textContent = ""; toast(`Saved. Reference ${r.reference} (demo, no email sent).`);
  });
}
function nl(ev) {
  ev.preventDefault();
  const form = ev.target, email = form.elements.e.value.trim();
  if (!/^\S+@\S+\.\S+$/.test(email)) return toast("Enter a valid email.", 1);
  act("news", async () => { const r = await API.post("/newsletter", { email }); form.reset(); toast(r.message); });
}

/* ===== home extras ===== */
const WHY = [["people", "Compare Professionals", "Ratings, prices and experience side by side."], ["calendar-check", "Convenient Scheduling", "Pick a date and time slot online."], ["receipt", "Transparent Estimates", "See likely costs before you book."], ["card-checklist", "Booking and Review Management", "Track jobs and leave reviews."]];
const BASE = { "AC & HVAC": 1500, "Electrical": 800, "Plumbing": 1000, "Carpentry": 1200, "Appliance Repair": 900 };
const TS = [["Hira S.", "AC & HVAC", "The technician arrived on the booked slot and explained the estimate first.", "Oct 2026"], ["Kamran A.", "Plumbing", "Clear pricing and an easy booking process.", "Sep 2026"], ["Nida R.", "Home Cleaning", "Good communication, tidy work.", "Sep 2026"]];
function est() { const b = BASE[$("ec").value] || 1000, d = $("ed").checked ? Math.round(b * .1) : 0, t = b + +$("ex").value + +$("eu").value + +$("ea").value - d; $("etot").innerHTML = `Base ${rs(b)} + complexity ${$("ex").value} + urgency ${$("eu").value} + extra ${$("ea").value} − discount ${d} = <b class="fs-4 text-success">${rs(t)}</b>`; }
function cityGo(i) { $("fcity").value = CITIES[i]; $("fcat").value = ""; $("q").value = ""; go("find"); }
function hoodGo(i) { $("fcity").value = "Lahore"; $("fcat").value = ""; $("q").value = ""; $("fhood").value = (META.neighbourhoods.Lahore || [])[i] || ""; go("find"); }
function homeX() {
  $("homeX").innerHTML = `
<div class="container py-5 text-center rv"><p class="small text-success fw-semibold"><span class="line"></span>How it works</p><h2 class="mb-4">Professional Help in Four Simple Steps</h2>${steps(SP)}</div>
<div class="band py-5"><div class="container text-center rv"><p class="small text-success fw-semibold"><span class="line"></span>Why FixIt Pakistan</p><h2 class="mb-4">Built around how you book home help</h2><div class="row g-3">${WHY.map(w => `<div class="col-6 col-lg-3"><div class="cat"><i class="bi bi-${w[0]}"></i><h6 class="mt-2">${w[1]}</h6><small class="text-secondary">${w[2]}</small></div></div>`).join("")}</div></div></div>
<div class="container py-5 rv"><div class="row g-4 align-items-center"><div class="col-md-5"><p class="small text-success fw-semibold"><span class="line"></span>Price estimator</p><h2>Know the likely cost first</h2><p class="text-secondary">Demonstration estimates, not guaranteed market rates.</p></div><div class="col-md-7"><div class="ecard row g-3" oninput="est()"><div class="col-6"><label class="form-label" for="ec">Service</label><select id="ec" class="form-select">${opts(CATS.map(c => c.name))}</select></div><div class="col-6"><label class="form-label" for="ex">Complexity</label><select id="ex" class="form-select"><option value="0">Basic</option><option value="500">Standard</option><option value="1200">Complex</option></select></div><div class="col-6"><label class="form-label" for="eu">Urgency</label><select id="eu" class="form-select"><option value="0">Normal</option><option value="600">Same day</option></select></div><div class="col-6"><label class="form-label" for="ea">Additional service</label><select id="ea" class="form-select"><option value="0">None</option><option value="800">Inspection</option><option value="400">Parts sourcing</option></select></div><div class="col-12"><label><input type="checkbox" id="ed"> First-booking discount (10% of base)</label></div><div class="col-12" id="etot"></div><div class="col-12"><button class="btn btn-fx" onclick="cat($('ec').value)">Continue to booking</button></div></div></div></div></div>
<div class="band py-5"><div class="container rv"><h2 class="text-center mb-4">Trust and process</h2>${steps([["clipboard-check", "Application review", "Provider applications are reviewed by an admin."], ["cash-stack", "Clear estimates", "See the estimate before you confirm."], ["clock-history", "Appointment tracking", "Follow Pending to Completed."], ["headset", "Support", "Contact us about any issue."]])}<p class="text-center small text-secondary mt-3">No real background checks occur in this demo.</p></div></div>
<div class="container py-5 rv"><h2 class="text-center mb-1">Customer testimonials</h2><p class="text-center small text-secondary">Fictional demo content</p><div class="row g-3">${TS.map(t => `<div class="col-md-4"><div class="ecard h-100"><div class="d-flex gap-2 align-items-center mb-2"><img class="rounded-circle" width="44" height="44" src="${av(t[0])}" alt="Demo avatar of ${t[0]}"><div><b>${t[0]}</b><br><small class="text-secondary">${t[1]} · ${t[3]}</small></div></div><div class="text-warning">★★★★★</div><p class="mb-0">${t[2]}</p></div></div>`).join("")}</div></div>
<div class="band py-5"><div class="container rv"><h2 class="text-center mb-4">Service locations</h2><div class="row g-3">${CITIES.map((c, i) => `<div class="col-6 col-md-3"><div class="cat" role="button" tabindex="0" onclick="cityGo(${i})"><i class="bi bi-geo-alt"></i><div class="fw-semibold">${c}</div><small class="text-secondary" data-city="${c}"></small></div></div>`).join("")}</div><p class="text-center mt-3 small">Lahore areas: ${(META.neighbourhoods.Lahore || []).map((n, i) => `<a class="badge text-bg-light me-1" href="#find" onclick="hoodGo(${i});return false">${esc(n)}</a>`).join("")}</p></div></div>
<div class="container py-5 rv"><div class="recruit"><h2>Turn Your Skills Into Opportunities.</h2><p class="opacity-75">Register, list your services, and manage bookings from one dashboard.</p><a class="btn btn-fx" href="#provider-register">Become a Provider</a> <a class="btn btn-outline-light" href="#how">Learn More</a></div></div>
<div class="container pb-4 rv"><form class="ecard d-flex gap-2 flex-wrap align-items-center" onsubmit="nl(event)" novalidate><b class="me-auto">Get service tips (demo newsletter)</b><input name="e" type="email" class="form-control w-auto" placeholder="Email address" aria-label="Email"><button class="btn btn-fx">Subscribe</button></form></div>
<div class="container py-4 rv"><div class="row g-0 align-items-stretch"><div class="col-md-4"><div class="gbl"><h4 class="text-white">Get in touch</h4><p><i class="bi bi-envelope"></i> support@fixit.demo<br><i class="bi bi-geo-alt"></i> Lahore, Pakistan</p><small>Demo form: no email is sent.</small></div></div><div class="col-md-8 ps-md-3 mt-3 mt-md-0">${cform()}</div></div></div>`;
  est();
}
function renderFt() {
  const links = a => a.map(x => `<li><a href="${x[1]}" class="text-decoration-none" style="color:#b8c4d8">${x[0]}</a></li>`).join("");
  $("ft").innerHTML = `<div class="py-5" style="background:var(--deep);color:#b8c4d8"><div class="container"><div class="row g-4"><div class="col-lg-3"><b class="brand text-white fs-5">FixIt Pakistan</b><p class="small mt-2">Your Home. Your Services. One Trusted Place. Demo project; fictional providers.</p><div class="fs-5 d-flex gap-3"><i class="bi bi-facebook"></i><i class="bi bi-instagram"></i><i class="bi bi-twitter-x"></i><i class="bi bi-youtube"></i></div></div>
<div class="col-6 col-lg-2"><b class="text-white">Explore</b><ul class="list-unstyled small mt-2">${links([["Home", "#home"], ["Services", "#services"], ["Find Professionals", "#find"], ["How It Works", "#how"], ["About Us", "#about"]])}</ul></div>
<div class="col-6 col-lg-2"><b class="text-white">Services</b><ul class="list-unstyled small mt-2">${CATS.slice(0, 5).map((c, i) => `<li><a href="#find" onclick="cat(${i});return false" class="text-decoration-none" style="color:#b8c4d8">${esc(c.name)}</a></li>`).join("")}</ul></div>
<div class="col-6 col-lg-2"><b class="text-white">Customers</b><ul class="list-unstyled small mt-2">${links([["Sign in", "#sign-in"], ["Create account", "#sign-up"], ["My dashboard", "#dash"]])}</ul><b class="text-white">Providers</b><ul class="list-unstyled small mt-2">${links([["Become a provider", "#provider-register"], ["Provider sign in", "#sign-in"]])}</ul></div>
<div class="col-6 col-lg-3"><b class="text-white">Support</b><ul class="list-unstyled small mt-2">${links([["Help Center", "#help"], ["FAQ", "#faq"], ["Contact", "#contact"], ["Privacy Policy", "#privacy"], ["Terms and Conditions", "#terms"], ["Payment information", "#terms"]])}</ul><small>support@fixit.demo · Lahore</small></div></div>
<hr><div class="small">© 2026 FixIt Pakistan · <span class="badge text-bg-warning">Demo mode</span> simulated payments, no emails.</div></div></div>`;
}

/* ===== router + scroll effects ===== */
function route() {
  const r = (location.hash || "#home").slice(1), [k, a] = r.split("/");
  document.querySelectorAll(".view").forEach(e => e.classList.remove("on"));
  let v = "page";
  if (["home", "find", "dash"].includes(k)) v = k;
  else if (["sign-in", "sign-up", "forgot", "provider-register", "reset"].includes(k)) { v = "auth"; setMode(k, a); }
  else if (k === "provider" && a) providerPage(encodeURIComponent(a));
  else $("v-page").innerHTML = (Object.hasOwn(PAGES, k) ? PAGES[k] : PAGES[404])();
  $("v-" + v).classList.add("on");
  document.querySelectorAll("[data-r]").forEach(e => e.classList.toggle("act", e.dataset.r === k || (k === "provider" && e.dataset.r === "find")));
  if (v === "find") renderP();
  if (v === "dash") { renderD(); refreshUnread(); }
  bootstrap.Collapse.getInstance($("nvc"))?.hide(); scrollTo(0, 0); setTimeout(rvo, 30);
}
function rvo() {
  const els = document.querySelectorAll(".view.on .rv:not(.in)");
  if (!("IntersectionObserver" in window)) return els.forEach(e => e.classList.add("in"));
  const io = new IntersectionObserver(es => es.forEach(x => { if (x.isIntersecting) { x.target.classList.add("in"); io.unobserve(x.target); } }), { threshold: .12 });
  els.forEach(e => io.observe(e));
}

/* ===== startup (called at the end of advanced.js) ===== */
function fillSel() {
  const o = opts(CATS.map(c => c.name));
  $("fcat").innerHTML = '<option value="">All services</option>' + o;
  $("hcat").innerHTML = '<option value="">Select a service</option>' + o;
  $("ac").innerHTML = o;
}
async function boot() {
  addEventListener("scroll", () => $("hd").classList.toggle("sc", scrollY > 10));
  $("abk").onclick = () => { step--; draw(); };
  $("pcity").addEventListener("change", fillHoods);
  renderNav();
  try {
    const [meta, cats] = await Promise.all([API.get("/meta"), API.get("/categories")]);
    META = meta; CITIES = meta.cities; CATS = cats.items;
    try { await setSession(await API.get("/auth/me")); }
    catch (e) { if (!["UNAUTHENTICATED", "SESSION_EXPIRED", "SUSPENDED"].includes(e.code)) throw e; }
  } catch (e) {
    $("stats").innerHTML = ""; $("top").innerHTML = failed(e, "location.reload()"); toast(e.message, 1);
  }
  fillSel();
  const cityOpts = opts(CITIES);
  $("fcity").innerHTML = $("hc").innerHTML = '<option value="">All cities</option>' + cityOpts;
  $("hc").options[0].textContent = "Select a city";
  $("lc").innerHTML = $("ucity").innerHTML = $("pcity").innerHTML = cityOpts;
  fillHoods();
  const saved = localStorage.getItem("fx_city");
  if (CITIES.includes(saved)) { $("lc").value = saved; $("cityLbl").textContent = saved; }
  $("hdate").min = todayPk();
  initFind();
  applyLang(); renderFt(); homeX(); addEventListener("hashchange", route); route(); renderTop();
}
