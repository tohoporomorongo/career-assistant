const API = "/api";
const preview = document.documentElement.hasAttribute("data-preview");
const $ = (id) => document.getElementById(id);

const history = []; // Conversation history: [{role: "user" | "assistant", content: "..."}]
let busy = false;

// ---------- Errors ----------

function showError(text) {
  $("error").textContent = text;
  $("error").classList.remove("hidden");
}
function hideError() { $("error").classList.add("hidden"); }

async function getJson(path) {
  const res = await fetch(API + path);
  if (!res.ok) throw new Error(`GET ${path} returned ${res.status}`);
  return res.json();
}

// ---------- Tabs ----------

document.querySelectorAll(".tabs button").forEach((btn) => {
  btn.onclick = () => {
    document.querySelectorAll(".tabs button").forEach((b) => b.classList.toggle("active", b === btn));
    document.querySelectorAll(".tab").forEach((t) => t.classList.add("hidden"));
    $("tab-" + btn.dataset.tab).classList.remove("hidden");
  };
});

// ---------- Jobs ----------

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

async function openVacancy(id) {
  hideError();
  try {
    const job = await getJson(`/vacancies/${id}`);
    if (preview) {
      $("messages").replaceChildren();
      addBubble("assistant", job.text);
      $("messages").scrollTop = 0;
    } else {
      if ($("input").value.trim() && !confirm("Replace your draft with this job description?")) return;
      $("input").value = `Summarize the key requirements and suggest interview questions for this role.\n\n${job.text}`;
      $("input").focus();
    }
  } catch (error) {
    showError(error.message);
  }
}

async function compareVacancy(id, button, result) {
  button.disabled = true;
  button.textContent = "Comparing…";
  result.replaceChildren();
  try {
    const job = await getJson(`/vacancies/${id}`);
    const res = await fetch(API + "/vacancies/analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: job.text }),
    });
    if (!res.ok) {
      const error = await res.json().catch(() => null);
      throw new Error(typeof error?.detail === "string" ? error.detail : "Comparison failed. Please try again.");
    }
    const { match, skills } = await res.json();
    const list = items => items.map(item => `<li>${escapeHtml(item)}</li>`).join("");
    result.innerHTML = `
      <strong>${escapeHtml(match.score)}/100 resume match</strong>
      ${skills.length ? `<p>Required skills: ${escapeHtml(skills.join(", "))}</p>` : ""}
      ${match.strengths.length ? `<b>Strengths</b><ul>${list(match.strengths)}</ul>` : ""}
      ${match.gaps.length ? `<b>Gaps</b><ul>${list(match.gaps)}</ul>` : ""}`;
  } catch (error) {
    result.textContent = error.message;
  } finally {
    button.disabled = false;
    button.textContent = "Compare with resume";
  }
}

async function loadVacancies() {
  try {
    const list = await getJson("/vacancies");
    for (const job of list) {
      const li = document.createElement("li");
      li.innerHTML = `
        <button class="job" type="button">
          <span class="title">#${job.id} ${escapeHtml(job.title)}</span>
          <span class="meta">${escapeHtml(job.company)} · ${escapeHtml(job.salary)} · ${escapeHtml(job.format)} · ${escapeHtml(job.city)}</span>
        </button>`;
      const toggle = li.querySelector(".job");
      if (preview) {
        toggle.onclick = () => openVacancy(job.id);
      } else {
        const actions = document.createElement("div");
        actions.className = "job-actions";
        actions.id = `actions-${job.id}`;
        actions.hidden = true;
        actions.innerHTML = `
          <button type="button" data-act="compare">Compare with resume</button>
          <button type="button" data-act="ask">Discuss in chat</button>
          <div class="comparison" aria-live="polite"></div>`;
        toggle.setAttribute("aria-controls", actions.id);
        toggle.setAttribute("aria-expanded", "false");
        toggle.onclick = () => {
          actions.hidden = !actions.hidden;
          toggle.setAttribute("aria-expanded", String(!actions.hidden));
        };
        const compare = actions.querySelector('[data-act="compare"]');
        compare.onclick = () => compareVacancy(job.id, compare, actions.querySelector(".comparison"));
        actions.querySelector('[data-act="ask"]').onclick = () => openVacancy(job.id);
        li.appendChild(actions);
      }
      $("vacancies").appendChild(li);
    }
  } catch (error) {
    showError(error.message);
  }
}

// ---------- Chat ----------

function addBubble(role, text = "") {
  $("messages").querySelector(".hint")?.remove();
  const div = document.createElement("div");
  div.className = `msg ${role}`;
  div.textContent = text;
  $("messages").appendChild(div);
  scrollDown();
  return div;
}

function render(text) {
  // Escape HTML before rendering **bold** text.
  return escapeHtml(text.trim()).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>");
}

function scrollDown() { $("messages").scrollTop = $("messages").scrollHeight; }

async function send(text) {
  if (busy || !text.trim()) return;
  busy = true;
  $("send").disabled = true;
  hideError();

  history.push({ role: "user", content: text });
  addBubble("user", text);

  let bubble = null;   // Current assistant bubble
  let answer = "";     // Full reply for the conversation history

  try {
    const res = await fetch(API + "/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ messages: history }),
    });
    if (!res.ok) throw new Error(`POST /chat → ${res.status}: ${await res.text()}`);
    if (!res.body) throw new Error("The server did not return a response stream.");

    // A blank line separates server-sent events of the form "data: {...}".
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const parts = buffer.split("\n\n");
      buffer = parts.pop();
      for (const part of parts) {
        if (!part.startsWith("data: ")) continue;
        const event = JSON.parse(part.slice(6));

        if (event.type === "text") {
          if (!bubble) {
            if (!event.text.trim()) continue;
            bubble = addBubble("assistant");
            bubble.classList.add("typing");
          }
          answer += event.text;
          bubble.innerHTML = render(answer);
          scrollDown();
        } else if (event.type === "error") {
          showError(event.message);
        }
      }
    }
  } catch (e) {
    showError(e.message);
  } finally {
    bubble?.classList.remove("typing");
    if (answer.trim()) history.push({ role: "assistant", content: answer.trim() });
    else history.pop(); // Remove unanswered questions from the history.
    busy = false;
    $("send").disabled = false;
  }
}

$("chat-form").onsubmit = (e) => {
  e.preventDefault();
  if (busy) return;
  const text = $("input").value;
  $("input").value = "";
  send(text);
};
$("input").addEventListener("keydown", (e) => {
  if (e.key === "Enter" && !e.shiftKey) {
    e.preventDefault();
    $("chat-form").requestSubmit();
  }
});
document.querySelectorAll(".prompt").forEach((b) => (b.onclick = () => send(b.textContent)));

if (preview) {
  document.querySelector("header p").textContent = "Local job preview";
  document.querySelector(".hint").textContent =
    "Select a job on the left to read the description. Run npm run dev to chat about a job.";
  $("chat-form").remove();
}

getJson("/resume")
  .then(({ text }) => { $("resume").textContent = text; })
  .catch(error => showError(error.message));
loadVacancies();
