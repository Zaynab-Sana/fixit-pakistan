/* Advanced search and comparison. Filtering, sorting and paging run in MongoDB (GET /providers). */
const st = { page: 1, per: 8, items: [], cmp: [], charts: [], seq: 0 };
const KEYS = [["work", "Workmanship"], ["punct", "Punctuality"], ["comm", "Communication"], ["value", "Value"]];
const filt = () => ({ q: $("q").value.trim(), category: $("fcat").value, city: $("fcity").value, neighbourhood: $("fhood").value, minRating: +$("frate").value || "", maxPrice: +$("fprice").value > 0 ? +$("fprice").value : "", minExp: +$("fexp").value || "", available: $("favail").checked ? "true" : "", sort: $("fsort").value });

function initFind() {
  if ($("fhood")) return;
  const params = new URLSearchParams(location.search);
  $("fsort").innerHTML = '<option value="rating">Highest rated</option><option value="rel">Relevance</option><option value="reviews">Most reviews</option><option value="low">Lowest price</option><option value="high">Highest price</option><option value="exp">Most experience</option>';
  const hoods = opts(Object.values(META.neighbourhoods).flat());
  $("plist").insertAdjacentHTML("beforebegin", `<datalist id="qs"></datalist><div class="row g-2 mb-2"><div class="col-6 col-md-3"><select id="fhood" class="form-select" aria-label="Neighbourhood"><option value="">Any neighbourhood</option>${hoods}</select></div><div class="col-6 col-md-2"><select id="frate" class="form-select" aria-label="Minimum rating"><option value="0">Any rating</option><option value="4.5">4.5+</option><option value="4">4.0+</option><option value="3">3.0+</option></select></div><div class="col-6 col-md-2"><input id="fprice" type="number" min="0" step="100" class="form-control" placeholder="Max price Rs" aria-label="Maximum price"></div><div class="col-6 col-md-2"><select id="fexp" class="form-select" aria-label="Minimum experience"><option value="0">Any experience</option><option value="3">3+ yrs</option><option value="6">6+ yrs</option><option value="10">10+ yrs</option></select></div><div class="col-6 col-md-2 d-flex align-items-center"><div class="form-check"><input id="favail" class="form-check-input" type="checkbox"><label class="form-check-label" for="favail">Available now</label></div></div><div class="col-6 col-md-1"><button class="btn btn-out w-100" id="fclr">Clear</button></div></div><div id="chips" class="d-flex flex-wrap gap-2 mb-2"></div><div id="rcount" class="small text-secondary mb-2" role="status" aria-live="polite"></div>`);
  $("q").setAttribute("list", "qs"); $("q").setAttribute("autocomplete", "off");
  $("plist").insertAdjacentHTML("afterend", '<div class="text-center my-3"><button id="more" class="btn btn-out d-none">Load more</button></div><details class="small text-secondary mt-3"><summary>Demo panel (database search)</summary><div id="dev" class="text-break"></div></details>');
  document.body.insertAdjacentHTML("beforeend", '<div id="tray" class="position-fixed bottom-0 start-0 end-0 bg-white border-top p-2 d-none" style="z-index:1040"><div class="container d-flex flex-wrap gap-2 align-items-center"><b class="small">Compare (max 3):</b><span id="trayl" class="d-flex flex-wrap gap-2 flex-grow-1"></span><button id="cgo" class="btn btn-fx btn-sm">Compare now</button><button id="cclr" class="btn btn-out btn-sm">Clear</button></div></div><div class="modal fade" id="cmpM" tabindex="-1" aria-labelledby="cmpT" aria-hidden="true"><div class="modal-dialog modal-xl modal-dialog-scrollable modal-fullscreen-md-down"><div class="modal-content"><div class="modal-header"><h5 class="modal-title" id="cmpT">Compare professionals</h5><button class="btn-close" data-bs-dismiss="modal" aria-label="Close"></button></div><div class="modal-body" id="cmpB"></div></div></div></div>');
  let timer;
  const now = () => { st.page = 1; renderP(); };
  const debounced = () => { clearTimeout(timer); timer = setTimeout(async () => { now(); suggest(); }, 250); };
  ["q", "fcat", "fcity", "fsort"].forEach(i => { $(i).removeAttribute("oninput"); $(i).removeAttribute("onchange"); });
  $("q").addEventListener("input", debounced); $("fprice").addEventListener("input", debounced);
  ["fcat", "fcity", "fsort", "fhood", "frate", "fexp", "favail"].forEach(i => $(i).addEventListener("change", now));
  $("fclr").onclick = () => { ["q", "fprice", "fcat", "fcity", "fhood"].forEach(i => $(i).value = ""); $("frate").value = $("fexp").value = "0"; $("favail").checked = false; now(); };
  $("more").onclick = () => { st.page++; renderP(true); };
  $("chips").addEventListener("click", e => { const b = e.target.closest("[data-k]"); if (!b) return; const c = $(b.dataset.k); if (c.type === "checkbox") c.checked = false; else c.value = ["frate", "fexp"].includes(b.dataset.k) ? "0" : ""; now(); });
  $("plist").addEventListener("click", e => {
    const b = e.target.closest(".cmp"); if (!b) return;
    const id = b.dataset.id, i = st.cmp.findIndex(x => x.id === id);
    if (i >= 0) st.cmp.splice(i, 1); else if (st.cmp.length < 3) st.cmp.push({ id, name: st.items.find(p => p.id === id).name }); else return toast("You can compare up to 3 professionals.", 1);
    draw_(); tray();
  });
  $("cclr").onclick = () => { st.cmp = []; tray(); draw_(); };
  $("cgo").onclick = () => { if (st.cmp.length < 2) return toast("Pick at least 2 professionals to compare.", 1); bootstrap.Modal.getOrCreateInstance($("cmpM")).show(); drawCmp(); };
  $("cmpB").addEventListener("click", e => { const b = e.target.closest("[data-rm]"); if (!b) return; st.cmp = st.cmp.filter(x => x.id !== b.dataset.rm); tray(); draw_(); st.cmp.length < 2 ? bootstrap.Modal.getOrCreateInstance($("cmpM")).hide() : drawCmp(); });
  [["q", "q"], ["cat", "fcat"], ["city", "fcity"], ["hood", "fhood"]].forEach(([k, i]) => { if (params.get(k)) $(i).value = params.get(k); });
}
async function suggest() {
  try { $("qs").innerHTML = (await API.get("/providers/suggest", { q: $("q").value.trim() })).items.map(x => `<option value="${esc(x)}">`).join(""); } catch (e) {}
}
function tray() {
  $("tray").classList.toggle("d-none", !st.cmp.length);
  $("trayl").innerHTML = st.cmp.map(p => `<span class="badge text-bg-light border">${esc(p.name)} <button class="btn-close btn-close-sm ms-1" style="font-size:.6rem" data-rmt="${p.id}" aria-label="Remove"></button></span>`).join("");
  $("trayl").querySelectorAll("[data-rmt]").forEach(b => b.onclick = () => { st.cmp = st.cmp.filter(x => x.id !== b.dataset.rmt); tray(); draw_(); });
}
// Redraws the loaded cards without asking the server again.
function draw_() {
  $("plist").innerHTML = st.items.map(p => { const on = st.cmp.some(x => x.id === p.id); return pcard(p).replace('<div class="pcard text-center">', `<div class="pcard text-center position-relative"><button class="btn btn-sm ${on ? "btn-fx" : "btn-light border"} position-absolute top-0 end-0 m-2 cmp" style="z-index:2" data-id="${p.id}" aria-pressed="${on}"><i class="bi bi-bar-chart-line"></i> Compare</button>`); }).join("");
  $("plist").querySelectorAll(".rv").forEach(e => e.classList.add("in"));
}
async function renderP(append) {
  if (!$("fhood")) return;
  if (!append) st.page = 1;
  const f = filt(), seq = ++st.seq;
  if (!append) { $("plist").innerHTML = spinner; $("rcount").textContent = ""; }
  url(f);
  try {
    const r = await API.get("/providers", { ...f, page: st.page, limit: st.per });
    if (seq !== st.seq) return; // a newer search replaced this one
    st.items = append ? st.items.concat(r.items) : r.items;
    draw_();
    if (!st.items.length) { const h = await noMatch(f); if (seq !== st.seq) return; $("plist").innerHTML = h; }
    $("rcount").textContent = r.total + " professional" + (r.total === 1 ? "" : "s") + " found";
    $("more").classList.toggle("d-none", st.items.length >= r.total);
    chips(f);
    $("dev").textContent = "Server query: GET /api/v1/providers" + API.qs({ ...f, page: st.page, limit: st.per }) + " | results: " + r.total;
  } catch (e) {
    if (seq !== st.seq) return;
    if (append) { st.page--; toast(e.message, 1); } else { $("plist").innerHTML = failed(e, "renderP()"); $("more").classList.add("d-none"); }
  }
}
function chips(f) {
  const ch = [["q", f.q], ["fcat", f.category], ["fcity", f.city], ["fhood", f.neighbourhood], ["frate", f.minRating && f.minRating + "+ stars"], ["fprice", f.maxPrice && "Up to Rs " + f.maxPrice], ["fexp", f.minExp && f.minExp + "+ yrs"], ["favail", f.available && "Available now"]].filter(c => c[1]);
  $("chips").innerHTML = ch.map(c => `<span class="badge rounded-pill text-bg-light border fw-normal">${esc(c[1])} <button class="btn-close ms-1" style="font-size:.55rem" data-k="${c[0]}" aria-label="Remove filter ${esc(c[1])}"></button></span>`).join("");
}
function url(f) {
  const u = new URLSearchParams();
  [["q", f.q], ["cat", f.category], ["city", f.city], ["hood", f.neighbourhood]].forEach(([k, v]) => v && u.set(k, v));
  try { history.replaceState(null, "", (u.toString() ? "?" + u : location.pathname) + location.hash); } catch (e) {}
}
function tryCity(i) { $("fcity").value = CITIES[i]; $("fhood").value = ""; renderP(); }
function tryCat(i) { $("fcat").value = CATS[i].name; renderP(); }
async function noMatch(f) {
  const others = CITIES.map((c, i) => [c, i]).filter(([c]) => c !== f.city);
  const found = await Promise.all(others.map(([c]) => API.get("/providers", { ...f, city: c, neighbourhood: "", limit: 1 }).then(r => r.total, () => 0)));
  const alt = others.filter((x, i) => found[i]).slice(0, 4);
  return `<div class="col-12 text-center py-5"><i class="bi bi-search fs-1 text-secondary"></i><h5 class="mt-2">No professionals match these filters</h5><p class="text-secondary">Try removing a filter${alt.length ? " or search nearby supported cities:" : "."}</p>${alt.map(([c, i]) => `<button class="btn btn-out btn-sm m-1" onclick="tryCity(${i})">${c}</button>`).join("")}<div class="mt-2">${CATS.slice(0, 5).map((c, i) => `<button class="btn btn-out btn-sm m-1" onclick="tryCat(${i})">${esc(c.name)}</button>`).join("")}</div></div>`;
}
async function drawCmp() {
  st.charts.forEach(c => c.destroy()); st.charts = [];
  $("cmpB").innerHTML = spinner;
  const wanted = st.cmp.map(x => x.id).join(",");
  let P;
  try { P = (await API.get("/providers/compare", { ids: wanted })).items; }
  catch (e) { return $("cmpB").innerHTML = failed(e, "drawCmp()"); }
  if (wanted !== st.cmp.map(x => x.id).join(",")) return;
  const col = ["#168A36", "#102B5C", "#F4B942"], f1 = v => v == null ? "No data" : v.toFixed(1), row = (l, fn) => `<tr><th scope="row">${l}</th>${P.map(p => `<td>${fn(p)}</td>`).join("")}</tr>`;
  $("cmpB").innerHTML = `<p class="small text-secondary">Demo data: ratings come from published reviews. Missing data is shown as "No data", never invented.</p><div class="row g-3 mb-3"><div class="col-lg-6"><div class="p-2 border rounded"><b class="small">Skill ratings (1-5)</b><div style="height:300px"><canvas id="c1" role="img" aria-label="Radar chart comparing workmanship, punctuality, communication and value"></canvas></div></div></div><div class="col-lg-3 col-6"><div class="p-2 border rounded"><b class="small">Starting price (Rs)</b><div style="height:300px"><canvas id="c2" role="img" aria-label="Bar chart of starting prices"></canvas></div></div></div><div class="col-lg-3 col-6"><div class="p-2 border rounded"><b class="small">Experience (years)</b><div style="height:300px"><canvas id="c3" role="img" aria-label="Bar chart of experience in years"></canvas></div></div></div></div><div class="table-responsive"><table class="table align-middle"><thead><tr><th></th>${P.map(p => `<th>${esc(p.name)}<br><button class="btn btn-link btn-sm p-0 text-danger" data-rm="${p.id}">Remove</button></th>`).join("")}</tr></thead><tbody>${row("Overall rating", p => p.rating == null ? "No reviews yet" : p.rating.toFixed(1) + " / 5 (" + p.reviewCount + " reviews)")}${KEYS.map(k => row(k[1], p => f1(p.subRatings[k[0]]))).join("")}${row("Starting price", p => rs(p.price))}${row("Experience", p => p.experienceYears ? p.experienceYears + " years" : "No data")}${row("Location", p => esc(p.city + (p.neighbourhood ? ", " + p.neighbourhood : "")))}${row("Availability", p => p.availableNow ? "Available" : "Busy")}${row("Skills", p => esc((p.skills || []).join(", ") || "No data"))}${row("Status", () => "Demo-approved")}${row("", p => `<button class="btn btn-fx btn-sm" data-bs-dismiss="modal" onclick="openB('${p.id}')">Book now</button>`)}</tbody></table></div>`;
  const mk = (id, cfg) => { if (window.Chart) st.charts.push(new Chart($(id), cfg)); }, lab = P.map(p => p.name);
  const bar = data => ({ type: "bar", data: { labels: lab, datasets: [{ data, backgroundColor: col }] }, options: { maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { y: { beginAtZero: true } } } });
  mk("c1", { type: "radar", data: { labels: KEYS.map(k => k[1]), datasets: P.map((p, i) => ({ label: p.name, data: KEYS.map(k => p.subRatings[k[0]] || 0), borderColor: col[i], backgroundColor: col[i] + "33" })) }, options: { maintainAspectRatio: false, scales: { r: { min: 0, max: 5, ticks: { stepSize: 1 } } } } });
  mk("c2", bar(P.map(p => p.price)));
  mk("c3", bar(P.map(p => p.experienceYears)));
}

boot();
