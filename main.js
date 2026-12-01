"use strict";

const API_BASE = "https://demo2.z-bit.ee";
const STORAGE_KEY = "task-list-session-v1";
const state = { user: null, tasks: [], authMode: "login", busy: false };

const $ = (selector) => document.querySelector(selector);
const taskList = $("#task-list");
const message = $("#message");
const backdrop = $("#auth-backdrop");
const authForm = $("#auth-form");

function readSession() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
    return saved?.access_token ? saved : null;
  } catch {
    localStorage.removeItem(STORAGE_KEY);
    return null;
  }
}

function setSession(user) {
  state.user = user;
  localStorage.setItem(STORAGE_KEY, JSON.stringify(user));
  renderAccount();
}

function clearSession() {
  state.user = null;
  state.tasks = [];
  localStorage.removeItem(STORAGE_KEY);
  renderAccount();
  renderTasks();
}

async function api(path, { method = "GET", body, authenticated = true } = {}) {
  const headers = { Accept: "application/json" };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (authenticated && state.user?.access_token) {
    headers.Authorization = `Bearer ${state.user.access_token}`;
  }

  let response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      method,
      headers,
      ...(body === undefined ? {} : { body: JSON.stringify(body) })
    });
  } catch {
    throw new Error("Could not connect to the server. Check your internet connection and try again.");
  }

  const text = await response.text();
  let data = null;
  if (text) {
    try { data = JSON.parse(text); } catch { data = null; }
  }
  if (!response.ok) {
    if (response.status === 401 && authenticated) {
      clearSession();
      throw new Error("Your session expired. Please log in again.");
    }
    throw new Error(data?.message || data?.error || `Request failed (${response.status}).`);
  }
  return data;
}

function renderAccount() {
  const signedIn = Boolean(state.user?.access_token);
  $("#login-open").hidden = signedIn;
  $("#register-open").hidden = signedIn;
  $("#logout-button").hidden = !signedIn;
  const label = $("#signed-in-label");
  label.hidden = !signedIn;
  label.textContent = signedIn ? `Signed in: ${state.user.username}` : "";
}

function openAuth(mode = "login") {
  state.authMode = mode;
  const registering = mode === "register";
  $("#auth-title").textContent = registering ? "Create account" : "Log in";
  $("#auth-description").textContent = registering
    ? "Create an account to save your task list."
    : "Log in to see and save your tasks.";
  $("#register-fields").hidden = !registering;
  $("#password").autocomplete = registering ? "new-password" : "current-password";
  $("#password").minLength = registering ? 3 : 1;
  $("#auth-submit").textContent = registering ? "Create account" : "Log in";
  $("#switch-question").textContent = registering ? "Already have an account?" : "New here?";
  $("#auth-switch").textContent = registering ? "Log in" : "Create an account";
  $("#auth-error").hidden = true;
  $("#auth-error").textContent = "";
  authForm.reset();
  backdrop.hidden = false;
  $("#username").focus();
}

function closeAuth() {
  if (!state.busy) backdrop.hidden = true;
}

function showAuthError(error) {
  const target = $("#auth-error");
  target.textContent = error;
  target.hidden = !error;
}

async function handleAuth(event) {
  event.preventDefault();
  if (state.busy) return;
  const form = new FormData(authForm);
  const username = String(form.get("username") || "").trim();
  const password = String(form.get("password") || "");
  const registering = state.authMode === "register";
  const body = registering
    ? {
        username,
        newPassword: password,
        ...(String(form.get("firstname") || "").trim() ? { firstname: String(form.get("firstname")).trim() } : {}),
        ...(String(form.get("lastname") || "").trim() ? { lastname: String(form.get("lastname")).trim() } : {})
      }
    : { username, password };

  state.busy = true;
  const submit = $("#auth-submit");
  submit.disabled = true;
  submit.textContent = registering ? "Creating account…" : "Logging in…";
  showAuthError("");
  try {
    const user = await api(registering ? "/users" : "/users/get-token", {
      method: "POST",
      body,
      authenticated: false
    });
    if (!user?.access_token) throw new Error("The server did not return a login token.");
    setSession(user);
    backdrop.hidden = true;
    message.textContent = "";
    await loadTasks();
  } catch (error) {
    showAuthError(error.message);
  } finally {
    state.busy = false;
    submit.disabled = false;
    submit.textContent = registering ? "Create account" : "Log in";
  }
}

async function loadTasks() {
  if (!state.user) return;
  message.textContent = "Loading tasks…";
  try {
    const result = await api("/tasks");
    state.tasks = Array.isArray(result) ? result : [];
    renderTasks();
    message.textContent = "";
  } catch (error) {
    message.textContent = error.message;
  }
}

function createTaskRow(task) {
  const row = document.createElement("article");
  row.className = `task-row${task.marked_as_done ? " is-done" : ""}`;
  row.dataset.taskId = String(task.id);

  const checkbox = document.createElement("input");
  checkbox.type = "checkbox";
  checkbox.className = "task-check";
  checkbox.checked = Boolean(task.marked_as_done);
  checkbox.setAttribute("aria-label", "Mark task as done");
  checkbox.addEventListener("change", () => toggleTask(task, checkbox));

  const title = document.createElement("input");
  title.type = "text";
  title.className = "task-title";
  title.value = task.title || "Task";
  title.maxLength = 255;
  title.dataset.original = title.value;
  title.setAttribute("aria-label", "Task title");
  title.addEventListener("keydown", (event) => {
    if (event.key === "Enter") title.blur();
    if (event.key === "Escape") {
      title.value = title.dataset.original;
      title.blur();
    }
  });
  title.addEventListener("change", () => saveTaskTitle(task, title));

  const remove = document.createElement("button");
  remove.type = "button";
  remove.className = "delete-button";
  remove.setAttribute("aria-label", "Delete task");
  remove.title = "Delete task";
  remove.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16M10 11v6m4-6v6M6 7l1 14h10l1-14M9 7V4h6v3"/></svg>';
  remove.addEventListener("click", () => deleteTask(task));

  row.append(checkbox, title, remove);
  return row;
}

function renderTasks() {
  taskList.replaceChildren(...state.tasks.map(createTaskRow));
}

async function addTask() {
  if (!state.user) {
    openAuth("login");
    return;
  }
  const button = $("#add-task");
  button.disabled = true;
  try {
    await api("/tasks", { method: "POST", body: { title: "Task", desc: "" } });
    await loadTasks();
    const lastTitle = taskList.querySelector(".task-row:last-child .task-title");
    lastTitle?.focus();
    lastTitle?.select();
  } catch (error) {
    message.textContent = error.message;
  } finally {
    button.disabled = false;
  }
}

async function toggleTask(task, checkbox) {
  checkbox.disabled = true;
  try {
    await api(`/tasks/${encodeURIComponent(task.id)}`, {
      method: "PUT",
      body: { marked_as_done: checkbox.checked }
    });
    task.marked_as_done = checkbox.checked;
    renderTasks();
  } catch (error) {
    checkbox.checked = Boolean(task.marked_as_done);
    checkbox.disabled = false;
    message.textContent = error.message;
  }
}

async function saveTaskTitle(task, input) {
  const title = input.value.trim();
  if (!title) {
    input.value = input.dataset.original;
    return;
  }
  if (title === input.dataset.original) return;
  input.disabled = true;
  try {
    await api(`/tasks/${encodeURIComponent(task.id)}`, {
      method: "PUT",
      body: { title }
    });
    task.title = title;
    input.dataset.original = title;
    message.textContent = "";
  } catch (error) {
    input.value = input.dataset.original;
    message.textContent = error.message;
  } finally {
    input.disabled = false;
  }
}

async function deleteTask(task) {
  if (!window.confirm(`Delete “${task.title}”?`)) return;
  try {
    await api(`/tasks/${encodeURIComponent(task.id)}`, { method: "DELETE" });
    state.tasks = state.tasks.filter((item) => String(item.id) !== String(task.id));
    renderTasks();
  } catch (error) {
    message.textContent = error.message;
  }
}

function init() {
  state.user = readSession();
  renderAccount();

  $("#login-open").addEventListener("click", () => openAuth("login"));
  $("#register-open").addEventListener("click", () => openAuth("register"));
  $("#logout-button").addEventListener("click", () => {
    clearSession();
    message.textContent = "You are logged out.";
  });
  $("#auth-close").addEventListener("click", closeAuth);
  $("#auth-switch").addEventListener("click", () => openAuth(state.authMode === "login" ? "register" : "login"));
  backdrop.addEventListener("click", (event) => {
    if (event.target === backdrop) closeAuth();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !backdrop.hidden) closeAuth();
  });
  authForm.addEventListener("submit", handleAuth);
  $("#add-task").addEventListener("click", addTask);

  if (state.user) loadTasks();
}

init();
