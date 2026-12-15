const api = async (url, method = "GET", body) => {
  const res = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: body && JSON.stringify(body) });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error(data?.error || "Something went wrong");
  return data;
};
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const box = document.createElement("dialog");
document.body.append(box);

function form(signup) {
  box.innerHTML = `<form class="auth">
    <h3>${signup ? "Sign up" : "Log in"}</h3>
    <input name="${signup ? "studentId" : "username"}" placeholder="${signup ? "Student ID (8 digits)" : "Student ID or staff username"}" required>
    ${signup ? '<input name="name" placeholder="Full name" required>' : ""}
    <input name="password" type="password" placeholder="Password" required>
    <p class="err"></p>
    <button class="btn btn-warning">${signup ? "Sign up" : "Log in"}</button>
    <button type="button" class="btn" data-close>Cancel</button></form>`;
  box.querySelector("form").onsubmit = async (e) => {
    e.preventDefault();
    try {
      const user = await api(signup ? "/api/signup" : "/api/login", "POST", Object.fromEntries(new FormData(e.target)));
      location.href = user.role === "staff" ? "/staff.html" : "/";
    } catch (err) { box.querySelector(".err").textContent = err.message; }
  };
  box.showModal();
}

async function history() {
  const rows = await api("/api/history");
  box.innerHTML = `<h3>My receipts</h3>${rows.map((o) => `<p><b>${esc(o.code)}</b> ₱${o.total} (${esc(o.payment)}), ${o.served ? "served" : "waiting"}<br>${esc(o.summary)}<br><small>${new Date(o.created).toLocaleString()}</small></p>`).join("") || "<p>No orders yet.</p>"}<button class="btn btn-warning" data-close>Close</button>`;
  box.showModal();
}

box.addEventListener("click", (e) => { if (e.target.closest("[data-close]")) box.close(); });

const [first, second] = document.querySelectorAll(".actions button");
api("/api/me").then((user) => {
  if (!user) { first.onclick = () => form(false); second.onclick = () => form(true); return; }
  first.textContent = user.role === "staff" ? "Staff page" : "My receipts";
  first.onclick = user.role === "staff" ? () => (location.href = "/staff.html") : history;
  second.textContent = "Log out";
  second.onclick = async () => { await api("/api/logout", "POST"); location.reload(); };
});
