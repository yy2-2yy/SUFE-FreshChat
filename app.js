const SUPABASE_URL = "https://citymjhstvqweoqihcu.supabase.co";
const SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImNpdGl5bWpoc3R2cXdlb3FpaGN1Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODM0MjUwMDYsImV4cCI6MjA5OTAwMTAwNn0.Secr1HZgKeFkf3MI3Y_ch3s-nsn3IQAnVPH4xmE5e50";

const ADMIN_PASSWORD = "admin123";
const USER_KEY = "freshchat_user_v2";
const ROOM_ID = "public";

const names = [
  "月亮邮差",
  "小熊软糖",
  "草莓味的风",
  "喵喵不想睡",
  "薄荷与夏天",
  "一只小狐狸",
  "熊猫打滚",
  "晚风轻轻",
  "清晨汽水",
  "云朵同学"
];

const avatars = ["🌙", "🐻", "🍓", "🐱", "🌿", "🦊", "🐼", "☁️", "🍋", "🫧"];
const sensitiveWords = ["辱骂", "广告", "攻击"];

const supabaseReady =
  window.supabase &&
  SUPABASE_URL.startsWith("https://") &&
  SUPABASE_ANON_KEY.length > 30;

const db = supabaseReady ? window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY) : null;

const els = {
  pageTitle: document.querySelector("#pageTitle"),
  topbar: document.querySelector("#topbar"),
  backButton: document.querySelector("#backButton"),
  mineButton: document.querySelector("#mineButton"),
  adminButton: document.querySelector("#adminButton"),
  adminBadge: document.querySelector("#adminBadge"),
  privacyNotice: document.querySelector("#privacyNotice"),
  chatView: document.querySelector("#chatView"),
  detailView: document.querySelector("#detailView"),
  mineView: document.querySelector("#mineView"),
  messages: document.querySelector("#messages"),
  detailContent: document.querySelector("#detailContent"),
  mineContent: document.querySelector("#mineContent"),
  composer: document.querySelector("#composer"),
  imageButton: document.querySelector("#imageButton"),
  imageInput: document.querySelector("#imageInput"),
  messageInput: document.querySelector("#messageInput"),
  replyBar: document.querySelector("#replyBar"),
  replyName: document.querySelector("#replyName"),
  replyPreview: document.querySelector("#replyPreview"),
  cancelReply: document.querySelector("#cancelReply"),
  passwordModal: document.querySelector("#passwordModal"),
  passwordForm: document.querySelector("#passwordForm"),
  passwordInput: document.querySelector("#passwordInput"),
  passwordError: document.querySelector("#passwordError"),
  cancelPassword: document.querySelector("#cancelPassword"),
  confirmModal: document.querySelector("#confirmModal"),
  cancelDelete: document.querySelector("#cancelDelete"),
  confirmDelete: document.querySelector("#confirmDelete")
};

const user = loadUser();
let state = { messages: [] };
let currentView = "chat";
let isAdmin = false;
let replyTargetId = null;
let selectedQuestionId = null;
let pendingDeleteId = null;

function loadUser() {
  const saved = readJson(USER_KEY);
  if (saved) return saved;
  const index = Math.floor(Math.random() * names.length);
  const created = {
    id: crypto.randomUUID(),
    nickname: names[index],
    avatar: avatars[index]
  };
  localStorage.setItem(USER_KEY, JSON.stringify(created));
  return created;
}

function readJson(key) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function nowTime(value = new Date()) {
  return new Intl.DateTimeFormat("zh-CN", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false
  }).format(new Date(value));
}

function escapeHtml(value = "") {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function rowToMessage(row) {
  return {
    id: row.id,
    authorId: row.author_id,
    avatar: row.avatar,
    nickname: row.nickname,
    content: row.content || "",
    imageData: row.image_data || null,
    imageName: row.image_name || "",
    time: nowTime(row.created_at),
    createdAt: row.created_at,
    isAdmin: Boolean(row.is_admin),
    replyToId: row.parent_id || null,
    replies: [],
    ownedByCurrentUser: row.author_id === user.id,
    deleted: Boolean(row.deleted),
    pinned: Boolean(row.pinned),
    reminded: Boolean(row.reminded),
    warned: Boolean(row.warned)
  };
}

function rebuildReplies(messages) {
  const byId = new Map(messages.map((message) => [message.id, message]));
  for (const message of messages) {
    message.replies = [];
  }
  for (const message of messages) {
    if (!message.replyToId || message.deleted) continue;
    const parent = byId.get(message.replyToId);
    if (!parent || parent.deleted) continue;
    parent.replies.push({
      id: message.id,
      messageId: message.id,
      authorId: message.authorId,
      avatar: message.avatar,
      nickname: message.nickname,
      content: message.content,
      imageData: message.imageData,
      imageName: message.imageName,
      time: message.time,
      isAdmin: message.isAdmin
    });
  }
}

async function loadMessages() {
  if (!db) {
    els.messages.innerHTML = `<p class="empty">请先在 app.js 顶部填入 Supabase URL 和 anon key。</p>`;
    return;
  }

  const { data, error } = await db
    .from("messages")
    .select("*")
    .eq("room_id", ROOM_ID)
    .order("created_at", { ascending: true });

  if (error) {
    alert(`读取聊天记录失败：${error.message}`);
    return;
  }

  state.messages = data.map(rowToMessage);
  rebuildReplies(state.messages);
  render();
}

function subscribeMessages() {
  if (!db) return;
  db.channel(`messages:${ROOM_ID}`)
    .on(
      "postgres_changes",
      {
        event: "*",
        schema: "public",
        table: "messages",
        filter: `room_id=eq.${ROOM_ID}`
      },
      loadMessages
    )
    .subscribe();
}

function renderMessageBody(message) {
  const text = message.content ? `<span class="message-text">${escapeHtml(message.content)}</span>` : "";
  const image = message.imageData
    ? `<img class="message-image" src="${message.imageData}" alt="${escapeHtml(message.imageName || "上传图片")}" />`
    : "";
  return `${text}${image}`;
}

function getVisibleMessages() {
  const messages = state.messages.filter((message) => !message.deleted);
  return [...messages].sort((a, b) => {
    const pinnedSort = Number(Boolean(b.pinned)) - Number(Boolean(a.pinned));
    if (pinnedSort) return pinnedSort;
    return new Date(a.createdAt) - new Date(b.createdAt);
  });
}

function getMessageById(id) {
  return state.messages.find((message) => message.id === id && !message.deleted);
}

function getOriginalQuestion(message) {
  return message.replyToId ? getMessageById(message.replyToId) : null;
}

function getReplyRootQuestion(message) {
  return getOriginalQuestion(message) || message;
}

function isOwnMessage(message) {
  return Boolean(message.ownedByCurrentUser || message.authorId === user.id);
}

function isOwnQuestion(message) {
  return isOwnMessage(message) && !message.replyToId;
}

function isCurrentActorMessage(message) {
  return isAdmin ? message.authorId === "admin" : isOwnMessage(message);
}

function isCurrentActorQuestion(message) {
  return isCurrentActorMessage(message) && !message.replyToId;
}

function render() {
  els.adminBadge.classList.toggle("hidden", !isAdmin);
  els.messageInput.placeholder = isAdmin ? "以管理员身份发言..." : "匿名提问或分享...";
  renderHeader();
  renderReplyBar();
  if (currentView === "chat") renderChat();
  if (currentView === "detail") renderDetail();
  if (currentView === "mine") renderMine();
}

function renderHeader() {
  const titles = {
    chat: "FreshChat",
    detail: "问题详情",
    mine: "我的问题与回复"
  };
  els.pageTitle.textContent = titles[currentView];
  els.adminButton.textContent = isAdmin ? "退出管理员" : "管理员";
  els.backButton.classList.toggle("hidden", currentView === "chat");
  els.topbar.classList.toggle("has-back", currentView !== "chat");
  els.privacyNotice.classList.toggle("hidden", currentView !== "chat");
  els.composer.classList.toggle("hidden", currentView !== "chat");
  els.chatView.classList.toggle("hidden", currentView !== "chat");
  els.detailView.classList.toggle("hidden", currentView !== "detail");
  els.mineView.classList.toggle("hidden", currentView !== "mine");
}

function renderReplyBar() {
  const target = getMessageById(replyTargetId);
  const rootQuestion = target ? getReplyRootQuestion(target) : null;
  els.replyBar.classList.toggle("hidden", !rootQuestion);
  if (!rootQuestion) return;
  els.replyName.textContent = `回复 ${rootQuestion.nickname}`;
  els.replyPreview.textContent = rootQuestion.content || "[图片]";
}

function renderChat() {
  els.messages.innerHTML = "";
  const visibleMessages = getVisibleMessages();
  if (!visibleMessages.length) {
    els.messages.innerHTML = `<p class="empty">还没有聊天记录，发出第一条吧。</p>`;
    return;
  }
  for (const message of visibleMessages) {
    els.messages.appendChild(createMessageNode(message));
  }
  requestAnimationFrame(() => {
    els.chatView.scrollTop = els.chatView.scrollHeight;
  });
}

function createMessageNode(message) {
  const mine = isAdmin ? message.authorId === "admin" : isOwnMessage(message);
  const row = document.createElement("article");
  row.className = `message-row ${mine ? "mine" : ""}`;

  const bubbleClasses = ["bubble"];
  if (replyTargetId === message.id) bubbleClasses.push("reply-target");

  const adminLabel = message.isAdmin ? `<span class="admin-label">管理员</span>` : "";
  const statusBits = [
    message.pinned ? "已置顶" : "",
    message.reminded ? "已提醒" : "",
    message.warned ? "已警告" : ""
  ].filter(Boolean);
  const status = statusBits.length
    ? `<div class="admin-tools">${statusBits.map((bit) => `<span class="action-chip active">${bit}</span>`).join("")}</div>`
    : "";
  const redDot = isOwnQuestion(message) && message.replies.length > 0 ? `<span class="reply-dot">${message.replies.length}</span>` : "";
  const replyTag = replyTargetId === message.id ? `<span class="reply-tag">回复此问题</span>` : "";
  const originalQuestion = getOriginalQuestion(message);
  const replyContext = originalQuestion
    ? `<div class="reply-context">回复 ${escapeHtml(originalQuestion.nickname)}：${escapeHtml(originalQuestion.content || "[图片]")}</div>`
    : "";
  const content = renderMessageBody(message);
  const bubble = `
    <div class="bubble-wrap">
      <p class="meta">${adminLabel}${escapeHtml(message.nickname)}</p>
      <button class="${bubbleClasses.join(" ")}" data-message-id="${message.id}" type="button">
        ${redDot}${replyTag}${content}<span class="time">${message.time}</span>
      </button>
      ${replyContext}
      ${isAdmin ? renderAdminTools(message) : status}
    </div>
  `;

  if (mine) {
    row.innerHTML = bubble;
  } else {
    row.innerHTML = `<div class="avatar">${message.avatar}</div>${bubble}${isAdmin && !message.isAdmin ? `<button class="delete-icon" data-delete-id="${message.id}" type="button" aria-label="删除消息">⌫</button>` : ""}`;
  }
  return row;
}

function renderAdminTools(message) {
  if (message.isAdmin) return "";
  return `
    <div class="admin-tools">
      <button class="action-chip ${message.pinned ? "active" : ""}" data-action="pin" data-id="${message.id}" type="button">置顶</button>
      <button class="action-chip ${message.reminded ? "active" : ""}" data-action="remind" data-id="${message.id}" type="button">提醒</button>
      <button class="action-chip ${message.warned ? "active" : ""}" data-action="warn" data-id="${message.id}" type="button">警告</button>
      <button class="action-chip" data-action="delete" data-id="${message.id}" type="button">删除</button>
    </div>
  `;
}

function renderDetail() {
  const question = getMessageById(selectedQuestionId);
  if (!question) {
    currentView = "chat";
    render();
    return;
  }

  const replies = question.replies
    .map(
      (reply) => `
        <article class="reply-item">
          <div class="avatar">${reply.avatar}</div>
          <div>
            <h3>${escapeHtml(reply.nickname)} <span class="time">${reply.time}</span></h3>
            <div>${renderMessageBody(reply)}</div>
          </div>
        </article>
      `
    )
    .join("");

  els.detailContent.innerHTML = `
    <section class="panel">
      <h2 class="section-title">原问题</h2>
      <div class="question-card">
        <div class="avatar">${question.avatar}</div>
        <div>
          <p class="meta">${escapeHtml(question.nickname)}</p>
          <div class="bubble">${question.replies.length ? `<span class="reply-dot">${question.replies.length}</span>` : ""}${renderMessageBody(question)}<span class="time">${question.time}</span></div>
        </div>
      </div>
    </section>
    <section class="panel">
      <h2 class="section-title">全部回复（${question.replies.length}）</h2>
      <div class="reply-list">${replies || `<p class="empty">—— 没有更多回复啦 ——</p>`}</div>
    </section>
  `;
}

function renderMine() {
  const ownQuestions = state.messages.filter((message) => isCurrentActorQuestion(message) && !message.deleted);
  const ownReplies = state.messages.filter((message) => isCurrentActorMessage(message) && message.replyToId && !message.deleted);
  if (!ownQuestions.length && !ownReplies.length) {
    els.mineContent.innerHTML = `<section class="panel"><p class="empty">你还没有提出问题或分享。</p></section>`;
    return;
  }

  const questionHtml = ownQuestions
    .map((question) => {
      const replies = question.replies
        .map(
          (reply) => `
            <article class="reply-item">
              <div class="avatar">${reply.avatar}</div>
              <div>
                <h3>${escapeHtml(reply.nickname)} <span class="time">${reply.time}</span></h3>
                <div>${renderMessageBody(reply)}</div>
              </div>
            </article>
          `
        )
        .join("");
      return `
        <section class="panel">
          <h2 class="section-title">我提出的问题</h2>
          <div class="question-card">
            <div class="avatar">${question.avatar}</div>
            <div class="bubble">${question.replies.length ? `<span class="reply-dot">${question.replies.length}</span>` : ""}${renderMessageBody(question)}<span class="time">${question.time}</span></div>
          </div>
          <div class="reply-list">
            <h2 class="section-title">收到的回复（${question.replies.length}）</h2>
            ${replies || `<p class="empty">—— 没有更多回复啦 ——</p>`}
          </div>
        </section>
      `;
    })
    .join("");

  const replyHtml = ownReplies
    .map((reply) => {
      const originalQuestion = getOriginalQuestion(reply);
      return `
        <section class="panel">
          <h2 class="section-title">我发出的回复</h2>
          <div class="question-card">
            <div class="avatar">${reply.avatar}</div>
            <div>
              <div class="bubble">${renderMessageBody(reply)}<span class="time">${reply.time}</span></div>
              ${
                originalQuestion
                  ? `<div class="reply-context">回复 ${escapeHtml(originalQuestion.nickname)}：${escapeHtml(originalQuestion.content || "[图片]")}</div>`
                  : ""
              }
            </div>
          </div>
        </section>
      `;
    })
    .join("");

  els.mineContent.innerHTML = `${questionHtml}${replyHtml}`;
}

async function sendMessage(content, image = null) {
  if (!db) {
    alert("请先在 app.js 顶部填入 Supabase URL 和 anon key。");
    return;
  }
  if (!content && !image) return;
  if (sensitiveWords.some((word) => content.includes(word))) {
    alert("内容可能不适合展示，请调整后再发送。");
    return;
  }

  const target = getMessageById(replyTargetId);
  const rootQuestion = target ? getReplyRootQuestion(target) : null;
  const author = {
    id: isAdmin ? "admin" : user.id,
    avatar: isAdmin ? "☀️" : user.avatar,
    nickname: isAdmin ? "清风暖阳" : user.nickname,
    isAdmin
  };

  const { error } = await db.from("messages").insert({
    room_id: ROOM_ID,
    author_id: author.id,
    avatar: author.avatar,
    nickname: author.nickname,
    content,
    image_data: image?.data || null,
    image_name: image?.name || "",
    is_admin: author.isAdmin,
    parent_id: rootQuestion?.id || null
  });

  if (error) {
    alert(`发送失败：${error.message}`);
    return;
  }

  replyTargetId = null;
  els.messageInput.value = "";
}

async function updateMessage(id, patch) {
  if (!db) return;
  const { error } = await db.from("messages").update(patch).eq("id", id);
  if (error) alert(`操作失败：${error.message}`);
}

function openChat() {
  currentView = "chat";
  selectedQuestionId = null;
  render();
}

function openDetail(id) {
  selectedQuestionId = id;
  currentView = "detail";
  render();
}

function openMine() {
  currentView = "mine";
  selectedQuestionId = null;
  render();
}

function requestDelete(id) {
  pendingDeleteId = id;
  els.confirmModal.showModal();
}

function readImageFile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.addEventListener("load", () => resolve(reader.result));
    reader.addEventListener("error", () => reject(reader.error));
    reader.readAsDataURL(file);
  });
}

els.composer.addEventListener("submit", (event) => {
  event.preventDefault();
  sendMessage(els.messageInput.value.trim());
});

els.imageButton.addEventListener("click", () => {
  els.imageInput.click();
});

els.imageInput.addEventListener("change", async () => {
  const file = els.imageInput.files?.[0];
  els.imageInput.value = "";
  if (!file) return;
  if (!file.type.startsWith("image/")) {
    alert("请选择图片文件。");
    return;
  }
  if (file.size > 800 * 1024) {
    alert("图片不能超过 800KB。这个简化版把图片直接存在数据库里。");
    return;
  }
  try {
    const data = await readImageFile(file);
    sendMessage(els.messageInput.value.trim(), { data, name: file.name });
  } catch {
    alert("图片读取失败，请重新选择。");
  }
});

els.messages.addEventListener("click", async (event) => {
  const actionButton = event.target.closest("[data-action]");
  if (actionButton) {
    const message = getMessageById(actionButton.dataset.id);
    if (!message) return;
    const action = actionButton.dataset.action;
    if (action === "delete") requestDelete(message.id);
    if (action === "pin") await updateMessage(message.id, { pinned: !message.pinned });
    if (action === "remind") await updateMessage(message.id, { reminded: !message.reminded });
    if (action === "warn") await updateMessage(message.id, { warned: !message.warned });
    return;
  }

  const deleteButton = event.target.closest("[data-delete-id]");
  if (deleteButton) {
    requestDelete(deleteButton.dataset.deleteId);
    return;
  }

  const bubble = event.target.closest("[data-message-id]");
  if (!bubble) return;
  const message = getMessageById(bubble.dataset.messageId);
  if (!message) return;
  if (isCurrentActorMessage(message) && message.replyToId) {
    openDetail(message.replyToId);
    return;
  }
  if (isOwnQuestion(message) && !isAdmin) {
    openDetail(message.id);
    return;
  }
  if (isAdmin ? message.authorId !== "admin" : !isOwnMessage(message)) {
    replyTargetId = replyTargetId === message.id ? null : message.id;
    render();
  }
});

els.cancelReply.addEventListener("click", () => {
  replyTargetId = null;
  render();
});

els.mineButton.addEventListener("click", openMine);

els.adminButton.addEventListener("click", () => {
  if (isAdmin) {
    isAdmin = false;
    replyTargetId = null;
    currentView = "chat";
    els.passwordInput.value = "";
    els.passwordError.classList.add("hidden");
    render();
    return;
  }
  els.passwordInput.value = "";
  els.passwordError.classList.add("hidden");
  els.passwordModal.showModal();
  requestAnimationFrame(() => els.passwordInput.focus());
});

els.passwordForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const password = els.passwordInput.value.trim();
  if (password === ADMIN_PASSWORD) {
    isAdmin = true;
    currentView = "chat";
    replyTargetId = null;
    els.passwordInput.value = "";
    els.passwordError.classList.add("hidden");
    els.passwordModal.close();
    render();
    return;
  }
  els.passwordError.classList.remove("hidden");
});

els.cancelPassword.addEventListener("click", () => {
  els.passwordModal.close();
});

els.backButton.addEventListener("click", openChat);

els.cancelDelete.addEventListener("click", () => {
  pendingDeleteId = null;
  els.confirmModal.close();
});

els.confirmDelete.addEventListener("click", async () => {
  if (pendingDeleteId) await updateMessage(pendingDeleteId, { deleted: true });
  if (replyTargetId === pendingDeleteId) replyTargetId = null;
  pendingDeleteId = null;
  els.confirmModal.close();
});

render();
loadMessages();
subscribeMessages();
