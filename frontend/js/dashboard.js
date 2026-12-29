/* Customer, provider and admin dashboards. Each section loads its own data from the API. */
const MENU = {
  customer: [["overview", "Overview", "speedometer2"], ["bookings", "My Bookings", "calendar-check"], ["saved", "Saved Professionals", "heart"], ["payments", "Payments", "credit-card"], ["reviews", "Reviews", "star"], ["notes", "Notifications", "bell"], ["complaints", "Complaints", "flag"], ["profile", "My Profile", "person"]],
  provider: [["overview", "Overview", "speedometer2"], ["requests", "Booking Requests", "inbox"], ["calendar", "Calendar", "calendar3"], ["services", "My Services", "tools"], ["availability", "Availability", "clock"], ["earnings", "Earnings & Payouts", "cash-coin"], ["reviews", "Reviews", "star"], ["notes", "Notifications", "bell"], ["profile", "Profile", "person"]],
  admin: [["overview", "Overview", "speedometer2"], ["users", "Users", "people"], ["providers", "Provider Verification", "patch-check"], ["cats", "Categories", "grid"], ["bookings", "Bookings", "calendar-check"], ["payments", "Payments & Refunds", "credit-card"], ["payouts", "Payout Requests", "cash-coin"], ["complaints", "Complaints", "flag"], ["reviews", "Review Moderation", "star-half"], ["reports", "Reports", "bar-chart"], ["messages", "Contact Messages", "envelope"], ["notes", "Notifications", "bell"], ["profile", "My Profile", "person"]]
};
let DS = "overview", BT = "All", PT = "Pending", CF = "All", MF = "All";
let UF = "", PF = "", BQ = "", RF = { from: "", to: "", status: "" };
let chart = null, chartData = null, rows = {};

const dgo = s => { DS = s; bootstrap.Offcanvas.getInstance($("sb"))?.hide(); renderD(); scrollTo(0, 0); };
const tabs = (a, cur, fn) => `<div class="mb-3 d-flex flex-wrap gap-1">${a.map(x => `<button class="btn btn-sm ${x === cur ? "btn-fx" : "btn-out"}" onclick="${fn}('${x}')">${x}</button>`).join("")}</div>`;
const setBT = x => { BT = x; renderD(); }, setPT = x => { PT = x; renderD(); }, setCF = x => { CF = x; renderD(); }, setMF = x => { MF = x; renderD(); };
const H = ["Ref", "Service", "Provider / Customer", "When", "Total", "Status", "Payment", ""];
const brow = (b, a) => [b.number, esc(b.serviceName), esc(b.providerName) + "<br><small>" + esc(b.customerName) + "</small>", b.date + " " + b.slot, rs(b.price), bdg(b.status), bdg(b.paymentStatus) + " <small>" + b.method + "</small>" + (b.refundStatus ? "<br><small>Refund: " + b.refundStatus + "</small>" : ""), a];
const bkReport = l => tbl(H.slice(0, 7), l.map(b => brow(b, "").slice(0, 7)));

const ca = b => {
  let a = "";
  if (["Pending", "Confirmed"].includes(b.status)) a += btn("Reschedule", `resch('${b.id}','${b.date}')`) + btn("Cancel", `setSt('${b.id}','Cancelled')`);
  if (b.method !== "Cash" && ["Unpaid", "Failed"].includes(b.paymentStatus) && b.status !== "Cancelled") a += btn(b.paymentStatus === "Failed" ? "Retry payment" : "Pay now", `payOpen('${b.id}','${b.number} · ${b.method} · ${rs(b.price)}')`, "btn-fx");
  if (b.paymentStatus === "Paid" && !b.refundStatus) a += btn("Request refund", `reqRefund('${b.id}')`);
  if (b.status === "Completed" && !b.reviewed) a += btn("Review", `revOpen('${b.id}')`, "btn-fx");
  if (b.status === "Completed") a += btn("Receipt", `receipt('${b.id}')`) + btn("Book again", `openB('${b.provider}')`);
  return a;
};
const pa = b => b.status === "Pending" ? btn("Accept", `setSt('${b.id}','Confirmed')`, "btn-fx") + btn("Reject", `setSt('${b.id}','Cancelled')`)
  : b.status === "Confirmed" ? btn("Start job", `setSt('${b.id}','In Progress')`, "btn-fx")
  : b.status === "In Progress" ? btn("Mark completed", `setSt('${b.id}','Completed')`, "btn-fx")
  : b.status === "Completed" && b.method === "Cash" && b.paymentStatus === "Unpaid" ? btn("Collect cash", `cash('${b.id}')`, "btn-fx") : "";

/* ----- shared sections ----- */
async function NOTES() {
  const n = await API.all("/notifications");
  return pan("Notifications", n.length ? `<ul class="list-group mb-2">${n.map(x => `<li class="list-group-item d-flex justify-content-between gap-2 ${x.read ? "" : "fw-semibold"}"><span>${esc(x.message)} <small class="text-secondary">${when(x.createdAt)}</small></span><span class="text-nowrap">${x.read ? "" : btn("Read", `noteSet('${x.id}','r')`)}${btn("Delete", `noteSet('${x.id}','d')`)}</span></li>`).join("")}</ul>${btn("Mark all read", "readAll()")}` : empty("No notifications yet."));
}
function noteSet(id, m) { act("n" + id, async () => { if (m === "d") await API.del("/notifications/" + id); else await API.patch(`/notifications/${id}/read`); reload(); }); }
function readAll() { act("readAll", async () => { await API.patch("/notifications/read-all"); reload(); }); }

const field = (id, label, value, cls = "col-md-6", type = "text", extra = "") => `<div class="${cls}"><label class="form-label" for="${id}">${label}</label><input id="${id}" type="${type}" class="form-control" value="${esc(value)}" ${extra}></div>`;
const passwordPanel = () => pan("Change password", `<div class="row g-3">${field("pwOld", "Current password", "", "col-md-4", "password", 'autocomplete="current-password"')}${field("pwNew", "New password", "", "col-md-4", "password", 'autocomplete="new-password"')}${field("pwAgain", "Repeat new password", "", "col-md-4", "password", 'autocomplete="new-password"')}<div class="col-12"><button class="btn btn-fx" onclick="pwSave()">Change password</button> <small class="text-secondary">Other devices will be signed out.</small></div></div>`);
function pwSave() {
  if ($("pwNew").value.length < 8) return toast("Password needs at least 8 characters.", 1);
  if ($("pwNew").value !== $("pwAgain").value) return toast("The new passwords do not match.", 1);
  act("pw", async () => { await API.patch("/auth/password", { currentPassword: $("pwOld").value, newPassword: $("pwNew").value }); ["pwOld", "pwNew", "pwAgain"].forEach(i => $(i).value = ""); toast("Password changed"); });
}
function profForm(pr) {
  const u = USER, city = pr ? pr.city : u.city;
  return pan("My profile", `<div class="row g-3">${field("xpn", "Name", u.name)}${field("xpp", "Phone", u.phone || "")}<div class="col-md-6"><label class="form-label" for="xpc">City</label><select id="xpc" class="form-select" ${pr ? 'onchange="$(\'xph\').innerHTML=hoodOpts(this.value)"' : ""}>${opts(CITIES, city)}</select></div>${pr ? `<div class="col-md-6"><label class="form-label" for="xph">Neighbourhood</label><select id="xph" class="form-select">${hoodOpts(pr.city, pr.neighbourhood)}</select></div>${field("xpr", "Base estimate (PKR)", pr.basePrice, "col-md-4", "number", 'min="200"')}${field("xpe", "Experience (years)", pr.experienceYears, "col-md-4", "number", 'min="0" max="50"')}${field("xps", "Skills (comma separated)", (pr.skills || []).join(", "), "col-md-4")}<div class="col-12"><label class="form-label" for="xpd">Biography</label><textarea id="xpd" rows="3" class="form-control">${esc(pr.bio)}</textarea></div><div class="col-12"><label><input type="checkbox" id="xpa" ${pr.availableNow ? "checked" : ""}> Available now (shown to customers)</label></div>` : ""}<div class="col-12"><button class="btn btn-fx" onclick="profSave()">Save changes</button> <small class="text-secondary">Your email and role cannot be changed.</small></div></div>`) + passwordPanel();
}
const hoodOpts = (city, sel) => `<option value="">Not specified</option>` + opts(META.neighbourhoods[city] || [], sel);
function profSave() {
  if ($("xpn").value.trim().length < 2) return toast("Enter a valid name.", 1);
  if ($("xpr") && +$("xpr").value < 200) return toast("Base estimate must be at least Rs 200.", 1);
  act("prof", async () => {
    const r = await API.patch("/auth/me", { name: $("xpn").value.trim(), phone: $("xpp").value.trim(), ...($("xpc").value && { city: $("xpc").value }) });
    USER = r.user;
    if (USER.role === "provider") await API.patch("/provider/profile", { neighbourhood: $("xph").value, basePrice: +$("xpr").value, experienceYears: +$("xpe").value, skills: $("xps").value.split(",").map(s => s.trim()).filter(Boolean), bio: $("xpd").value.trim(), availableNow: $("xpa").checked });
    PROVIDER = (await API.get("/auth/me")).provider;
    renderNav(); renderD(); toast("Profile saved");
  });
}

/* ----- section loaders ----- */
const approved = () => PROVIDER && PROVIDER.status === "Approved";
const SEC = {
  customer: {
    overview: async () => {
      const [m, top] = await Promise.all([API.all("/bookings"), API.get("/providers", { limit: 4 })]);
      const up = m.filter(b => ["Pending", "Confirmed"].includes(b.status) && b.date >= todayPk()).sort((a, b) => (a.date + a.slot).localeCompare(b.date + b.slot)), nx = up[0];
      return `<h3>Welcome, ${esc(USER.name)}</h3>` + sc([["Total bookings", m.length], ["Upcoming", up.length], ["Completed", m.filter(b => b.status === "Completed").length], ["Saved", SAVED.size]])
        + pan("Next appointment", nx ? `<b>${esc(nx.serviceName)}</b> with ${esc(nx.providerName)} on ${nx.date} at ${nx.slot} ${bdg(nx.status)}` : `Nothing booked. <a class="btn btn-fx btn-sm" href="#find">Book a service</a>`)
        + pan("Recent bookings", bkReport(m.slice(0, 3))) + `<h5>Recommended professionals</h5><div class="row g-3">${top.items.map(pcard).join("")}</div>`;
    },
    bookings: async () => `<h3>My bookings</h3>` + tabs(["All", ...STATUSES], BT, "setBT") + tbl(H, (await API.all("/bookings", { status: BT === "All" ? "" : BT })).map(b => brow(b, ca(b)))),
    saved: async () => { const l = (await API.get("/saved")).items; SAVED = new Set(l.map(p => p.id)); return `<h3>Saved professionals</h3><div class="row g-3">${l.map(pcard).join("") || "<p class='text-secondary'>Tap the heart on a provider to save them. <a href='#find'>Find professionals</a></p>"}</div>`; },
    payments: async () => `<h3>Payments</h3>` + tbl(["ID", "Booking", "Amount", "Method", "Status", "Refund", ""], (await API.all("/payments")).map(t => [t.number, t.booking.number, rs(t.amount), t.method, bdg(t.status), t.refund ? bdg(t.refund.status) : "-", t.status === "Success" ? btn("Receipt", `receipt('${t.booking.id}')`) : ""])),
    reviews: async () => {
      const [done, mine] = await Promise.all([API.all("/bookings", { status: "Completed" }), API.all("/reviews/mine")]);
      return `<h3>Reviews</h3>` + pan("Waiting for your review", done.filter(b => !b.reviewed).map(b => `<div class="d-flex justify-content-between mb-2"><span>${esc(b.providerName)} · ${b.date}</span>${btn("Review", `revOpen('${b.id}')`, "btn-fx")}</div>`).join("") || "<span class='text-secondary'>All caught up.</span>")
        + pan("My reviews", mine.map(r => `<div class="mb-2">${"★".repeat(r.stars)} <b>${esc(r.providerName)}</b> ${esc(r.text)} ${r.hidden ? bdg("Hidden") : ""}</div>`).join("") || "<span class='text-secondary'>None yet.</span>");
    },
    notes: NOTES,
    complaints: async () => {
      const [m, c] = await Promise.all([API.all("/bookings"), API.all("/complaints")]);
      return `<h3>Complaints &amp; support</h3>` + pan("New complaint", `<div class="row g-2"><div class="col-md-4"><select id="xcb" class="form-select" aria-label="Booking"><option value="">No booking</option>${m.map(b => `<option value="${b.id}">${b.number} · ${esc(b.providerName)}</option>`).join("")}</select></div><div class="col-md-8"><select id="xct" class="form-select" aria-label="Type">${opts(META.complaintTypes)}</select></div><div class="col-12"><textarea id="xcd" rows="3" class="form-control" placeholder="Describe what happened"></textarea></div><div class="col-12"><button class="btn btn-fx" onclick="cmpAdd()">Submit complaint</button></div></div>`)
        + pan("My complaints", tbl(["Ref", "Type", "Status", "Priority", "Admin update"], c.map(x => [x.number, esc(x.type), bdg(x.status), x.priority, esc(x.adminNote || "-")])));
    },
    profile: async () => profForm(null)
  },
  provider: {
    overview: async () => {
      PROVIDER = (await API.get("/auth/me")).provider;
      const [m, e] = await Promise.all([API.all("/bookings"), approved() ? API.get("/provider/earnings") : { total: 0 }]);
      const st = PROVIDER.status;
      chartData = { labels: STATUSES, values: STATUSES.map(s => m.filter(b => b.status === s).length) };
      return `<h3>${esc(USER.name)} ${bdg(st)}</h3>` + (st !== "Approved" ? `<div class="alert alert-warning">Your application is ${st}. You appear in public listings once approved.${PROVIDER.statusReason ? `<br>Admin message: ${esc(PROVIDER.statusReason)}` : ""}${["Rejected", "Info Requested"].includes(st) ? `<br>Update your profile, then ${btn("Resubmit application", "resubmit()", "btn-fx")}` : ""}</div>` : "")
        + sc([["New requests", m.filter(b => b.status === "Pending").length], ["Upcoming jobs", m.filter(b => b.status === "Confirmed").length], ["Completed", m.filter(b => b.status === "Completed").length], ["Demo earnings", rs(e.total)]])
        + `<div class="row g-3"><div class="col-md-6">${pan("Bookings by status", '<canvas id="ch" height="150"></canvas>')}</div><div class="col-md-6">${pan("Recent requests", bkReport(m.slice(0, 3)))}</div></div>`;
    },
    requests: async () => `<h3>Booking requests &amp; appointments</h3>` + tbl(H, (await API.all("/bookings")).map(b => { const r = brow(b, pa(b)); r[3] += `<br><small class="text-secondary">${esc(b.address)}<br>${esc(b.problem)}</small>`; return r; })),
    calendar: async () => {
      const c = await API.get("/provider/calendar");
      return `<h3>Calendar</h3>` + pan("Next 14 days", c.days.map(d => `<div class="d-flex gap-3 py-2 border-bottom"><b style="width:100px">${d.date}</b><span>${d.bookings.map(b => `${b.slot} ${esc(b.customerName)} ${bdg(b.status)}`).join(" · ") || (d.working ? "<span class='text-secondary'>Free</span>" : "<span class='text-danger'>Unavailable</span>")}</span></div>`).join(""));
    },
    services: async () => {
      const l = (await API.get("/provider/services")).items; rows = Object.fromEntries(l.map(s => [s.id, s]));
      return `<h3>My services</h3>` + tbl(["Service", "Price", "Minutes", "Status", ""], l.map(s => [esc(s.name), rs(s.price), s.minutes, bdg(s.active ? "Approved" : "Hidden"), btn(s.active ? "Deactivate" : "Activate", `svcSet('${s.id}','t')`) + btn("Edit", `svcSet('${s.id}','e')`) + btn("Delete", `svcSet('${s.id}','d')`)]))
        + pan("Add service", `<div class="row g-2"><div class="col-md-5"><input id="xsn" class="form-control" placeholder="Service name" aria-label="Service name"></div><div class="col-md-3"><input id="xsp" type="number" class="form-control" placeholder="Price PKR" aria-label="Price"></div><div class="col-md-2"><input id="xsm" type="number" class="form-control" placeholder="Minutes" aria-label="Minutes"></div><div class="col-md-2"><button class="btn btn-fx w-100" onclick="svcAdd()">Add</button></div></div>`);
    },
    availability: async () => {
      const a = await API.get("/provider/availability"); rows = { av: a };
      return `<h3>Availability</h3>` + pan("Working hours", `<div class="mb-3">${["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d, i) => `<label class="me-3"><input type="checkbox" class="xd" value="${i}" ${a.days.includes(i) ? "checked" : ""}> ${d}</label>`).join("")}</div><div class="row g-2"><div class="col-4"><label class="form-label" for="xas">Start</label><select id="xas" class="form-select">${opts(SLOTS, a.start)}</select></div><div class="col-4"><label class="form-label" for="xae">End</label><select id="xae" class="form-select">${opts(SLOTS, a.end)}</select></div>${field("xam", "Max bookings/day", a.maxPerDay, "col-4", "number", 'min="1" max="5"')}${field("xao", "Add unavailable date", "", "col-md-6", "date", `min="${todayPk()}"`)}</div><p class="small text-secondary mt-2">Unavailable: ${a.offDates.join(", ") || "none"}</p><button class="btn btn-fx" onclick="avSave()">Save availability</button> ${btn("Clear dates", "avSave(true)")}<p class="small text-secondary mt-2">These settings control the slots customers can book.</p>`);
    },
    earnings: async () => {
      const [e, t, p] = await Promise.all([API.get("/provider/earnings"), API.all("/payments", { status: "Success" }), API.all("/provider/payouts")]);
      return `<h3>Earnings &amp; payouts</h3>` + sc([["Total demo earnings", rs(e.total)], ["Available", rs(e.available)], ["Pending payments", rs(e.pendingPayments)], ["Avg booking", rs(e.averageBooking)]])
        + `<p>${btn("Request demo payout", "payReq()", "btn-fx")} <small class="text-secondary">Covers completed, paid jobs. No real money is transferred.</small></p>`
        + pan("Transactions", tbl(["ID", "Booking", "Amount", "Method", "Refund"], t.map(x => [x.number, x.booking.number, rs(x.amount), x.method, x.refund ? bdg(x.refund.status) : "-"])))
        + pan("Payout requests", tbl(["ID", "Amount", "Status"], p.map(x => [x.number, rs(x.amount), bdg(x.status)])));
    },
    reviews: async () => {
      const r = await API.all("/reviews/mine"), avg = r.length ? (r.reduce((s, x) => s + x.stars, 0) / r.length).toFixed(1) : "New";
      return `<h3>Reviews</h3>` + sc([["Average", avg], ["Published reviews", r.length]]) + pan("Rating distribution", [5, 4, 3, 2, 1].map(n => `<div>${n}★ ${"█".repeat(Math.min(40, r.filter(x => x.stars === n).length)) || "-"} <small>${r.filter(x => x.stars === n).length}</small></div>`).join(""))
        + pan("Reviews", r.map(x => `<div class="mb-2">${"★".repeat(x.stars)} <b>${esc(x.customerName)}</b> ${esc(x.text)} ${x.reported ? bdg("Requested") : btn("Report", `revReport('${x.id}')`)}</div>`).join("") || "<span class='text-secondary'>None yet.</span>");
    },
    notes: NOTES,
    profile: async () => { const p = await API.get("/provider/profile"); return profForm(p); }
  },
  admin: {
    overview: async () => {
      const [o, r] = await Promise.all([API.get("/admin/overview"), API.get("/bookings", { limit: 4 })]);
      const names = CATS.map(c => c.name);
      chartData = { labels: names, values: names.map(n => o.bookingsByCategory[n] || 0) };
      return `<h3>Admin overview</h3>` + sc([["Users", o.users], ["Active providers", o.activeProviders], ["Bookings", o.bookings], ["Completed", o.completed], ["Pending approvals", o.pendingApprovals], ["Open complaints", o.openComplaints], ["Open refunds", o.openRefunds], ["Demo volume", rs(o.demoVolume)]])
        + `<div class="row g-3"><div class="col-md-6">${pan("Bookings by service", '<canvas id="ch" height="160"></canvas>')}</div><div class="col-md-6">${pan("Recent bookings", bkReport(r.items))}</div></div>`;
    },
    users: async () => `<h3>Users</h3><input class="form-control mb-3" placeholder="Search name, email or role" value="${esc(UF)}" oninput="search('users',this.value)" aria-label="Search users"><div id="drows">${await TABLES.users()}</div>`,
    providers: async () => `<h3>Provider verification</h3>` + tabs(["Pending", "Approved", "Rejected", "Info Requested"], PT, "setPT") + `<input class="form-control mb-3" placeholder="Search name, service or city" value="${esc(PF)}" oninput="search('providers',this.value)" aria-label="Search providers"><div id="drows">${await TABLES.providers()}</div>`,
    cats: async () => {
      const l = (await API.get("/admin/categories")).items; rows = Object.fromEntries(l.map(c => [c.id, c]));
      return `<h3>Categories</h3>` + tbl(["Category", "Status", ""], l.map(c => [esc(c.name), bdg(c.active ? "Approved" : "Hidden"), btn(c.active ? "Deactivate" : "Activate", `catSet('${c.id}')`) + btn("Rename", `catRename('${c.id}')`) + (c.builtIn ? "" : btn("Delete", `catDel('${c.id}')`))]))
        + pan("Add category", `<div class="d-flex gap-2"><input id="xcn" class="form-control" placeholder="Category name" aria-label="Category name"><button class="btn btn-fx" onclick="catAdd()">Add</button></div>`);
    },
    bookings: async () => `<h3>Bookings ${btn("Export CSV", "csv()")}</h3><div class="row g-2 mb-3"><div class="col-md-8"><input class="form-control" placeholder="Search reference, customer, provider or service" value="${esc(BQ)}" oninput="search('bookings',this.value)" aria-label="Search bookings"></div><div class="col-md-4"><select class="form-select" aria-label="Status" onchange="BT=this.value;renderD()">${opts(["All", ...STATUSES], BT)}</select></div></div><div id="drows">${await TABLES.bookings()}</div>`,
    payments: async () => `<h3>Payments &amp; refunds</h3>` + await (async () => {
      const [t, r] = await Promise.all([API.all("/payments"), API.all("/refunds", { status: "Requested" })]);
      return pan("Refund requests", tbl(["Booking", "Customer", "Amount", "Reason", ""], r.map(x => [x.booking.number, esc(x.booking.customerName), rs(x.booking.price), esc(x.reason || "-"), btn("Approve", `refund('${x.id}','Refunded')`, "btn-fx") + btn("Reject", `refund('${x.id}','Rejected')`)])))
        + tbl(["ID", "Booking", "Amount", "Method", "Status", "Refund", ""], t.map(x => [x.number, x.booking.number, rs(x.amount), x.method, bdg(x.status), x.refund ? bdg(x.refund.status) : "-", x.status === "Success" ? btn("Receipt", `receipt('${x.booking.id}')`) : ""]));
    })(),
    payouts: async () => `<h3>Payout requests</h3>` + tbl(["ID", "Provider", "Amount", "Status", ""], (await API.all("/admin/payouts")).map(p => [p.number, esc(p.providerName), rs(p.amount), bdg(p.status), p.status === "Requested" ? btn("Approve", `payoutSet('${p.id}','Approved')`, "btn-fx") + btn("Reject", `payoutSet('${p.id}','Rejected')`) : ""])),
    complaints: async () => {
      const list = ["Open", "Under Review", "Waiting for Response", "Resolved", "Closed"];
      const c = await API.all("/complaints", { status: CF === "All" ? "" : CF });
      return `<h3>Complaints</h3>` + tabs(["All", ...list], CF, "setCF") + tbl(["Ref", "Customer", "Type", "Description", "Status", "Priority", "Note"], c.map(x => [x.number + (x.bookingNumber ? `<br><small>${x.bookingNumber}</small>` : ""), esc(x.customerName), esc(x.type), esc(x.description), `<select id="cs_${x.id}" class="form-select form-select-sm" aria-label="Status">${opts(list, x.status)}</select>`, `<select id="cp_${x.id}" class="form-select form-select-sm" aria-label="Priority">${opts(["Low", "Normal", "High"], x.priority)}</select>`, `<input id="cn_${x.id}" class="form-control form-control-sm mb-1" value="${esc(x.adminNote)}" aria-label="Note">${btn("Save", `cmpSave('${x.id}')`, "btn-fx")}`]));
    },
    reviews: async () => `<h3>Review moderation</h3>` + tabs(["All", "Reported", "Hidden"], MF, "setMF") + tbl(["Customer", "Provider", "Rating", "Comment", "Status", ""], (await API.all("/admin/reviews", MF === "Reported" ? { reported: "true" } : MF === "Hidden" ? { hidden: "true" } : {})).map(r => [esc(r.customerName), esc(r.providerName), "★".repeat(r.stars), esc(r.text), bdg(r.hidden ? "Hidden" : "Approved") + (r.reported ? " " + bdg("Requested") : ""), btn(r.hidden ? "Restore" : "Hide", `hideRev('${r.id}',${!r.hidden})`)])),
    reports: async () => {
      const r = await API.get("/admin/reports/bookings", { ...RF, limit: 100 });
      return `<h3>Reports</h3><div class="row g-2 mb-3"><div class="col-md-3"><input type="date" class="form-control" value="${RF.from}" onchange="RF.from=this.value;renderD()" aria-label="From"></div><div class="col-md-3"><input type="date" class="form-control" value="${RF.to}" onchange="RF.to=this.value;renderD()" aria-label="To"></div><div class="col-md-3"><select class="form-select" onchange="RF.status=this.value;renderD()" aria-label="Status"><option value="">All statuses</option>${opts(STATUSES, RF.status)}</select></div><div class="col-md-3">${btn("Export CSV", "csv(RF)")}${btn("Print", "print()")}</div></div>` + sc([["Bookings", r.total], ["Completed", r.completed], ["Value", rs(r.value)]]) + (r.total > r.items.length ? empty(`Showing the latest ${r.items.length}. Export CSV for all.`) : "") + bkReport(r.items);
    },
    messages: async () => `<h3>Contact messages</h3>` + tbl(["Ref", "Name", "Email", "Message", "Received"], (await API.all("/admin/contact-messages")).map(m => [m.reference, esc(m.name), esc(m.email), esc(m.message), when(m.createdAt)])),
    notes: NOTES,
    profile: async () => profForm(null)
  }
};

/* ----- admin search tables (only the rows are redrawn, so typing keeps focus) ----- */
const TABLES = {
  users: async () => tbl(["Name", "Email", "Role", "City", "Bookings", "Status", ""], (await API.all("/admin/users", { q: UF })).map(u => [esc(u.name), esc(u.email), u.role, esc(u.city || "-"), u.bookings, bdg(u.suspended ? "Rejected" : "Approved"), u.role === "admin" ? "" : btn(u.suspended ? "Activate" : "Suspend", `usrSet('${u.id}',${!u.suspended})`)])),
  providers: async () => tbl(["Provider", "Service", "City", "Experience", "Status", ""], (await API.all("/admin/providers", { status: PT, q: PF })).map(p => [esc(p.displayName) + `<br><small class="text-secondary">${esc(p.email || "no login")}</small><br><small>${esc(p.bio)}</small>`, esc(p.category), esc(p.city), p.experienceYears + " yrs", bdg(p.status), (p.status !== "Approved" ? btn("Approve", `setProv('${p.id}','Approved')`, "btn-fx") : "") + (p.status !== "Rejected" ? btn("Reject", `setProv('${p.id}','Rejected')`) : "") + (p.status !== "Info Requested" ? btn("Request info", `setProv('${p.id}','Info Requested')`) : "")])),
  bookings: async () => tbl(H, (await API.all("/bookings", { q: BQ, status: BT === "All" ? "" : BT })).map(b => brow(b, ["Pending", "Confirmed"].includes(b.status) ? btn("Cancel", `setSt('${b.id}','Cancelled')`) : "")))
};
let searchTimer, searchSeq = 0;
function search(kind, value) {
  if (kind === "users") UF = value; else if (kind === "providers") PF = value; else BQ = value;
  clearTimeout(searchTimer);
  searchTimer = setTimeout(async () => {
    const seq = ++searchSeq;
    try { const h = await TABLES[kind](); if (seq === searchSeq && $("drows")) $("drows").innerHTML = h; }
    catch (e) { toast(e.message, 1); }
  }, 300);
}

/* ----- actions ----- */
function usrSet(id, suspended) { act("u" + id, async () => { await API.patch(`/admin/users/${id}/status`, { suspended }); reload(); }); }
function setProv(id, status) {
  let reason = "";
  if (status !== "Approved") { reason = prompt(status === "Rejected" ? "Reason for rejection?" : "What information do you need?", ""); if (reason === null) return; }
  act("p" + id, async () => { await API.patch(`/admin/providers/${id}/status`, { status, reason: reason.trim().slice(0, 200) }); reload(); });
}
function resubmit() { act("resub", async () => { await API.post("/provider/resubmit"); toast("Application resubmitted"); reload(); }); }
async function refreshCats() { CATS = (await API.get("/categories")).items; fillSel(); homeX(); renderFt(); renderTop(); renderD(); }
function catSet(id) { act("c" + id, async () => { await API.patch("/admin/categories/" + id, { active: !rows[id].active }); await refreshCats(); }); }
function catRename(id) { const name = prompt("New category name", rows[id].name); if (!name) return; act("c" + id, async () => { await API.patch("/admin/categories/" + id, { name: name.trim() }); await refreshCats(); }); }
function catAdd() { const name = $("xcn").value.trim(); if (name.length < 3) return toast("Enter a category name.", 1); act("catAdd", async () => { await API.post("/admin/categories", { name }); toast("Category added"); await refreshCats(); }); }
function catDel(id) { if (!confirm("Delete " + rows[id].name + "?")) return; act("c" + id, async () => { await API.del("/admin/categories/" + id); await refreshCats(); }); }
function cmpAdd() {
  const description = $("xcd").value.trim();
  if (description.length < 10) return toast("Describe the problem in at least 10 characters.", 1);
  act("cmp", async () => { const c = await API.post("/complaints", { bookingId: $("xcb").value, type: $("xct").value, description }); toast(`Complaint ${c.number} submitted`); reload(); });
}
function cmpSave(id) { act("cm" + id, async () => { await API.patch("/admin/complaints/" + id, { status: $("cs_" + id).value, priority: $("cp_" + id).value, adminNote: $("cn_" + id).value.trim() }); toast("Complaint updated"); reload(); }); }
function svcSet(id, m) {
  const s = rows[id];
  if (m === "t") return act("s" + id, async () => { await API.patch("/provider/services/" + id, { active: !s.active }); renderD(); });
  if (m === "d") { if (confirm("Delete this service?")) act("s" + id, async () => { await API.del("/provider/services/" + id); renderD(); }); return; }
  const name = prompt("Service name", s.name); if (name === null) return;
  const price = prompt("Price (PKR)", s.price); if (price === null) return;
  const minutes = prompt("Duration (minutes)", s.minutes); if (minutes === null) return;
  act("s" + id, async () => { await API.patch("/provider/services/" + id, { name: name.trim(), price: +price, minutes: +minutes }); toast("Service updated"); renderD(); });
}
function svcAdd() {
  const name = $("xsn").value.trim(), price = +$("xsp").value, minutes = +$("xsm").value;
  if (name.length < 3 || !(price >= 200) || !(minutes >= 15)) return toast("Enter a name, a price of Rs 200+ and at least 15 minutes.", 1);
  act("svcAdd", async () => { await API.post("/provider/services", { name, price, minutes }); toast("Service added"); renderD(); });
}
function avSave(clear) {
  const off = clear ? [] : [...rows.av.offDates.filter(d => d >= todayPk()), ...($("xao").value ? [$("xao").value] : [])];
  if ($("xae").value < $("xas").value) return toast("End time must be after start time.", 1);
  act("av", async () => { await API.put("/provider/availability", { days: [...document.querySelectorAll(".xd:checked")].map(x => +x.value), start: $("xas").value, end: $("xae").value, maxPerDay: +$("xam").value || 4, offDates: off }); toast("Availability saved"); renderD(); });
}
function payReq() { act("payReq", async () => { await API.post("/provider/payouts"); toast("Demo payout requested"); reload(); }); }
function payoutSet(id, status) { act("po" + id, async () => { await API.patch("/admin/payouts/" + id, { status }); reload(); }); }
function csv(filter) { const a = document.createElement("a"); a.href = "/api/v1/admin/reports/bookings.csv" + API.qs(filter || {}); a.download = "bookings.csv"; document.body.appendChild(a); a.click(); a.remove(); }

/* ----- shell ----- */
let dashSeq = 0;
async function renderD() {
  const el = $("dashbody"), u = USER, seq = ++dashSeq;
  if (!u) { el.dataset.u = ""; el.innerHTML = `<div class="text-center py-5"><h2>Sign in to open your dashboard</h2><p class="text-secondary">Try the demo accounts for the customer, provider or admin view.</p>${btn("Sign in", "authOpen('in')", "btn-fx")}</div>`; return; }
  const M = MENU[u.role];
  if (!M.some(m => m[0] === DS)) DS = "overview";
  if (!$("dmain") || el.dataset.u !== u.id) {
    el.dataset.u = u.id;
    el.innerHTML = `<div class="row g-4"><div class="col-lg-3"><button class="btn btn-out d-lg-none mb-3" data-bs-toggle="offcanvas" data-bs-target="#sb"><i class="bi bi-list"></i> Dashboard menu</button><div class="offcanvas-lg offcanvas-start dside" id="sb" tabindex="-1"><div class="offcanvas-header d-lg-none"><h5>${u.role} menu</h5><button class="btn-close" data-bs-dismiss="offcanvas" data-bs-target="#sb" aria-label="Close"></button></div><div class="p-3 w-100">${M.map(m => `<a class="nl" data-s="${m[0]}" onclick="dgo('${m[0]}')" role="button" tabindex="0"><i class="bi bi-${m[2]}"></i>${m[1]}</a>`).join("")}${u.role === "customer" ? '<a class="nl" href="#find"><i class="bi bi-search"></i>Find Services</a>' : ""}<a class="nl" href="#contact"><i class="bi bi-headset"></i>Help &amp; Support</a><a class="nl" onclick="signOut()" role="button"><i class="bi bi-box-arrow-right"></i>Sign out</a></div></div></div><div class="col-lg-9" id="dmain"></div></div>`;
  }
  document.querySelectorAll(".dside .nl[data-s]").forEach(a => a.classList.toggle("on", a.dataset.s === DS));
  const main = $("dmain"), section = DS;
  // Show a spinner when changing section; a refresh of the same section stays in place.
  if (main.dataset.s !== section) { main.innerHTML = spinner; main.dataset.s = section; }
  const locked = u.role === "provider" && !approved() && !["overview", "notes", "profile"].includes(section);
  try {
    chartData = null;
    const html = locked ? `<div class="alert alert-warning">This section opens after an admin approves your application.</div>` : await SEC[u.role][section]();
    if (seq !== dashSeq || USER !== u && USER?.id !== u.id) return; // a newer view replaced this one
    main.innerHTML = html;
    chart?.destroy(); chart = null;
    if ($("ch") && window.Chart && chartData) chart = new Chart($("ch"), { type: "bar", data: { labels: chartData.labels, datasets: [{ label: "Bookings", data: chartData.values, backgroundColor: "#168A36" }] }, options: { plugins: { legend: { display: false } }, scales: { y: { beginAtZero: true, ticks: { stepSize: 1 } } } } });
    rvo();
  } catch (e) { if (seq === dashSeq && USER) main.innerHTML = failed(e, "renderD()"); }
}
