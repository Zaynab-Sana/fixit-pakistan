// Saves the data of the OLD (LocalStorage) version of FixIt Pakistan to a file.
// Open the old site the same way you used to, press F12, open the Console tab, paste ALL of this and press Enter.
// (Chrome may ask you to type "allow pasting" first.) Password hashes are removed from the file.
(() => {
  const read = (key) => { try { return JSON.parse(localStorage.getItem(key)); } catch (e) { return null; } };
  const fixit2 = read("fixit2");
  if (!fixit2) return alert("No FixIt data found here. Open the old site at the same address you used before.");
  (fixit2.users || []).forEach((u) => delete u.pw);
  const data = { fixit2, fav: read("fx_fav") || [], contact: read("fx_contact") || [], news: read("fx_news") || [] };
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 1)], { type: "application/json" }));
  a.download = "fixit2-export.json";
  document.body.appendChild(a);
  a.click();
  a.remove();
})();
