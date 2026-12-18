import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "./lib/supabase";

type Mode = "assistant" | "research" | "projects";
type Message = { id: string; role: "user" | "assistant"; text: string };
type BackendStatus = "preview" | "checking" | "ready" | "needs-key" | "offline";
const suggestions = [
  { icon: "⌁", title: "Think through a problem", prompt: "Help me think through a difficult problem. Challenge my assumptions and show your reasoning." },
  { icon: "⌕", title: "Research with evidence", prompt: "Help me research a topic. Separate verified facts from assumptions and identify useful sources." },
  { icon: "▦", title: "Build something", prompt: "Help me turn an idea into a practical project plan with milestones and acceptance tests." },
];
const labels: Record<Mode, string> = { assistant: "Assistant", research: "Research", projects: "Projects" };

function makeId() {
  return globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

export default function App() {
  const [mode, setMode] = useState<Mode>("assistant");
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState("");
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [notice, setNotice] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [backendStatus, setBackendStatus] = useState<BackendStatus>("checking");
  const [session, setSession] = useState<Session | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [loginEmail, setLoginEmail] = useState("");
  const [loginNotice, setLoginNotice] = useState("");
  const [loginBusy, setLoginBusy] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const apiBase = import.meta.env.VITE_API_BASE_URL?.replace(/\/+$/, "") ?? "";
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let active = true;
    supabase.auth.getSession().then(({ data }) => { if (active) { setSession(data.session); setAuthLoading(false); } }).catch(() => { if (active) { setLoginNotice("Unable to restore your sign-in session. Please request a new sign-in link."); setAuthLoading(false); } });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => { setSession(nextSession); setAuthLoading(false); });
    return () => { active = false; listener.subscription.unsubscribe(); };
  }, []);

  async function requestSignIn(event: FormEvent) {
    event.preventDefault();
    const email = loginEmail.trim().toLowerCase();
    if (!email || loginBusy) return;
    setLoginBusy(true); setLoginNotice("");
    const { error } = await supabase.auth.signInWithOtp({ email, options: { shouldCreateUser: false, emailRedirectTo: window.location.href.split("#")[0] } });
    setLoginNotice(error ? "Sign-in link could not be sent. Confirm that this owner account exists and email sign-in is enabled." : "If this owner account is registered, a sign-in link has been sent. Check your inbox.");
    setLoginBusy(false);
  }

  async function signOut() { await supabase.auth.signOut(); setSession(null); newConversation(); }

  useEffect(() => {
    const element = bottomRef.current;
    // Some mobile WebViews do not implement Element.scrollIntoView. Never let
    // a cosmetic scroll operation crash the conversation after a valid reply.
    if (element && typeof element.scrollIntoView === "function") {
      try {
        element.scrollIntoView({ behavior: "smooth", block: "end" });
      } catch {
        // Scrolling is optional; message rendering must continue.
      }
    }
  }, [messages]);

  useEffect(() => {
    if (!apiBase) { setBackendStatus("preview"); return; }
    let active = true;
    setBackendStatus("checking");
    fetch(`${apiBase}/health`)
      .then(async (response) => {
        if (!response.ok) throw new Error("Backend health check failed");
        return response.json() as Promise<{ model_configured?: boolean }>;
      })
      .then((health) => { if (active) setBackendStatus(health.model_configured ? "ready" : "needs-key"); })
      .catch(() => { if (active) setBackendStatus("offline"); });
    return () => { active = false; };
  }, [apiBase]);

  function newConversation() {
    abortRef.current?.abort();
    abortRef.current = null;
    setIsSending(false);
    setMessages([]);
    setDraft("");
    setNotice("");
    setDrawerOpen(false);
    inputRef.current?.focus();
  }

  async function submit(event?: FormEvent) {
    event?.preventDefault();
    const value = draft.trim();
    if (!value || isSending) return;
    const userMessage: Message = { id: makeId(), role: "user", text: value };
    const nextMessages = [...messages, userMessage];
    setMessages(nextMessages);
    setDraft("");
    setNotice("");

    if (!apiBase) {
      setNotice("This is a frontend preview. No backend URL is configured, so this message was not sent to a model.");
      return;
    }

    const controller = new AbortController();
    let timedOut = false;
    // The backend provider has a 45-second timeout. Keep the browser request bounded too,
    // including cold starts and intermediary network stalls.
    const timeoutId = window.setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, 60_000);
    abortRef.current = controller;
    setIsSending(true);
    try {
      const response = await fetch(`${apiBase}/api/v1/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: "Bearer " + (session?.access_token ?? "") },
        body: JSON.stringify({
          messages: nextMessages.map(({ role, text }) => ({ role, content: text })),
        }),
        signal: controller.signal,
      });
      const data: unknown = await response.json().catch(() => ({}));
      const payload = data as { message?: unknown; detail?: { message?: unknown } };
      if (!response.ok) {
        const reason = typeof payload.detail?.message === "string" ? payload.detail.message : "The AI service could not complete this request.";
        throw new Error(reason);
      }
      if (typeof payload.message !== "string" || !payload.message.trim()) {
        throw new Error("The AI service returned an empty response.");
      }
      setMessages((current) => [...current, { id: makeId(), role: "assistant", text: payload.message as string }]);
    } catch (error) {
      if (timedOut) {
        setNotice("This request took too long and was stopped. Your message is still here; try again.");
      } else if (error instanceof DOMException && error.name === "AbortError") {
        setNotice("Response stopped. You can continue with another message.");
      } else {
        setNotice(error instanceof Error ? error.message : "The AI service is temporarily unavailable.");
      }
    } finally {
      window.clearTimeout(timeoutId);
      // An older aborted request must not clear the loading state of a newer request.
      if (abortRef.current === controller) {
        abortRef.current = null;
        setIsSending(false);
      }
    }
  }

  function stopResponse() {
    abortRef.current?.abort();
  }

  function onComposerKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      submit();
    }
  }

  const hasMessages = messages.length > 0;

  if (authLoading) return <main className="auth-screen"><section className="auth-card"><div className="brand-mark">S</div><p className="eyebrow">SILENT / PRIVATE PREVIEW</p><h1>Checking your session.</h1><p>Verifying your sign-in with Supabase Auth…</p></section></main>;
  if (!session) return (
    <main className="auth-screen"><section className="auth-card">
      <div className="brand-mark">S</div><p className="eyebrow">SILENT / PRIVATE PREVIEW</p><h1>Owner sign-in</h1>
      <p>This workspace is restricted to its authorized owner. Public account creation is disabled.</p>
      <form onSubmit={requestSignIn} className="auth-form"><label htmlFor="owner-email">Owner email</label>
        <input id="owner-email" type="email" autoComplete="email" required value={loginEmail} onChange={(event) => setLoginEmail(event.target.value)} placeholder="Enter your authorized email" />
        <button className="modal-done" type="submit" disabled={loginBusy || !loginEmail.trim()}>{loginBusy ? "Sending link…" : "Send secure sign-in link"}</button>
      </form>{loginNotice && <p className="auth-notice" role="status">{loginNotice}</p>}
      <p className="auth-footnote">Only pre-authorized accounts can sign in. No public registration.</p>
    </section></main>
  );

  return (
    <div className="shell">
      {drawerOpen && <button className="scrim" aria-label="Close navigation" onClick={() => setDrawerOpen(false)} />}
      <aside className={`sidebar ${drawerOpen ? "sidebar-open" : ""}`} aria-label="Main navigation">
        <a className="brand" href="../../" aria-label="SILENT Labs home">
          <span className="brand-mark">S</span><span>SILENT <i>AI</i></span>
        </a>
        <button className="new-chat" onClick={newConversation}><span>＋</span> New conversation</button>
        <div className="nav-label">WORKSPACE</div>
        {(Object.keys(labels) as Mode[]).map((item) => (
          <button key={item} className={`nav-item ${mode === item ? "active" : ""}`} onClick={() => { setMode(item); setDrawerOpen(false); }}>
            <span className="nav-icon">{item === "assistant" ? "◈" : item === "research" ? "⌕" : "▦"}</span>{labels[item]}
          </button>
        ))}
        <div className="sidebar-spacer" />
        <div className="sidebar-note"><span className="live-dot" /> PRIVATE PREVIEW<br /><small>{session.user.email}</small><br /><button className="text-button" onClick={signOut}>Sign out</button></div>
        <a className="back-link" href="../../">← SILENT Labs</a>
      </aside>

      <main className="main">
        <header className="topbar">
          <div className="top-left">
            <button className="icon-button mobile-only" aria-label="Open navigation" onClick={() => setDrawerOpen(true)}>☰</button>
            <span className="crumb">SILENT <b>/</b> INTELLIGENCE</span>
          </div>
          <div className="top-actions">
            <span className="status"><span className="status-dot" /> {backendStatus === "ready" ? "MODEL READY" : backendStatus === "needs-key" ? "BACKEND READY · KEY REQUIRED" : backendStatus === "offline" ? "BACKEND OFFLINE" : backendStatus === "checking" ? "CONNECTING" : "FRONTEND PREVIEW"}</span>
            <button className="icon-button" aria-label="Open settings" onClick={() => setSettingsOpen(true)}>⚙</button>
          </div>
        </header>

        <section className="workspace">
          {!hasMessages ? (
            <div className="welcome">
              <div className="orb-wrap"><div className="orb">S</div></div>
              <div className="eyebrow">A CLEARER WAY TO THINK</div>
              <h1>Make room for<br /><span>better thinking.</span></h1>
              <p className="intro">A focused workspace for learning, research and creation. SILENT AI is being built to question assumptions, connect ideas and help turn thought into useful work.</p>
              <div className="capabilities">
                <span><b>01</b> Think critically</span><span><b>02</b> Research carefully</span><span><b>03</b> Build deliberately</span>
              </div>
              <div className="suggestions">
                {suggestions.map((item) => (
                  <button className="suggestion" key={item.title} onClick={() => { setDraft(item.prompt); inputRef.current?.focus(); }}>
                    <span className="suggestion-icon">{item.icon}</span><span>{item.title}</span><span className="suggestion-arrow">↗</span>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="conversation" aria-live="polite">
              <div className="conversation-heading"><span className="eyebrow">{labels[mode]} SESSION</span><button className="text-button" onClick={newConversation}>Clear conversation</button></div>
              {messages.map((message) => (
                <article className={`message ${message.role}`} key={message.id}>
                  <div className="message-avatar">{message.role === "user" ? "YOU" : "S"}</div>
                  <div className="message-body"><div className="message-label">{message.role === "user" ? "YOU" : "SILENT AI"}</div><p>{message.text}</p></div>
                </article>
              ))}
              {notice && <div className="preview-notice"><span>i</span><p>{notice}</p></div>}
              <div ref={bottomRef} />
            </div>
          )}
        </section>

        <footer className="composer-area">
          <form className="composer" onSubmit={submit}>
            <textarea ref={inputRef} value={draft} onChange={(event) => setDraft(event.target.value)} onKeyDown={onComposerKeyDown} placeholder="Ask a question or explore an idea…" rows={2} aria-label="Message SILENT AI" />
            <div className="composer-footer"><span><kbd>Enter</kbd> to send <span className="muted">·</span> <kbd>Shift + Enter</kbd> for a new line</span>{isSending ? <button className="send-button stop-button" type="button" onClick={stopResponse}>Stop <span>■</span></button> : <button className="send-button" type="submit" disabled={!draft.trim()}>Send <span>↗</span></button>}</div>
          </form>
          <p className="disclaimer">{apiBase ? "Authenticated messages are sent to the SILENT AI backend and selected model provider. Conversation history remains session-only." : "Preview interface only. Messages are not sent to an AI model or stored on a server."}</p>
        </footer>
      </main>

      {settingsOpen && <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setSettingsOpen(false); }}>
        <section className="settings-modal" role="dialog" aria-modal="true" aria-labelledby="settings-title">
          <div className="modal-heading"><div><span className="eyebrow">WORKSPACE</span><h2 id="settings-title">Settings</h2></div><button className="icon-button" onClick={() => setSettingsOpen(false)} aria-label="Close settings">×</button></div>
          <div className="setting-row"><div><strong>Model connection</strong><p>{backendStatus === "ready" ? "Backend and model credential are configured. A real request still depends on provider availability." : backendStatus === "needs-key" ? "Backend is online. Add the provider key in the backend secret settings to enable responses." : backendStatus === "offline" ? "The backend could not be reached. It may be waking from the free hosting sleep state." : backendStatus === "checking" ? "Checking backend availability…" : "No backend URL is configured in this preview."}</p></div><span className="pill">{backendStatus === "ready" ? "READY" : backendStatus === "needs-key" ? "KEY REQUIRED" : backendStatus === "offline" ? "OFFLINE" : backendStatus === "checking" ? "CHECKING" : "PREVIEW"}</span></div>
          <div className="setting-row"><div><strong>Memory</strong><p>Long-term memory is not enabled. This preview keeps messages in page memory only.</p></div><span className="pill">OFF</span></div>
          <div className="setting-row"><div><strong>Privacy</strong><p>No account or server-side conversation history is enabled. External actions remain disabled.</p></div><span className="pill">SESSION ONLY</span></div>
          <button className="modal-done" onClick={() => setSettingsOpen(false)}>Done</button>
        </section>
      </div>}
    </div>
  );
}
