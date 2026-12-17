import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";

type Mode = "assistant" | "research" | "projects";
type Message = { id: string; role: "user" | "assistant"; text: string };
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
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" }), [messages]);

  function newConversation() {
    setMessages([]);
    setDraft("");
    setNotice("");
    setDrawerOpen(false);
    inputRef.current?.focus();
  }

  function submit(event?: FormEvent) {
    event?.preventDefault();
    const value = draft.trim();
    if (!value) return;
    setMessages((current) => [...current, { id: makeId(), role: "user", text: value }]);
    setDraft("");
    setNotice("The production model connection has not been configured. Your message remains in this browser session.");
  }

  function onComposerKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      submit();
    }
  }

  const hasMessages = messages.length > 0;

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
        <div className="sidebar-note"><span className="live-dot" /> PRIVATE PREVIEW<br /><small>Session-only workspace</small></div>
        <a className="back-link" href="../../">← SILENT Labs</a>
      </aside>

      <main className="main">
        <header className="topbar">
          <div className="top-left">
            <button className="icon-button mobile-only" aria-label="Open navigation" onClick={() => setDrawerOpen(true)}>☰</button>
            <span className="crumb">SILENT <b>/</b> INTELLIGENCE</span>
          </div>
          <div className="top-actions">
            <span className="status"><span className="status-dot" /> FRONTEND PREVIEW</span>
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
                  <div className="message-body"><div className="message-label">{message.role === "user" ? "YOU" : "SILENT AI · PREVIEW"}</div><p>{message.text}</p></div>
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
            <div className="composer-footer"><span><kbd>Enter</kbd> to send <span className="muted">·</span> <kbd>Shift + Enter</kbd> for a new line</span><button className="send-button" type="submit" disabled={!draft.trim()}>Send <span>↗</span></button></div>
          </form>
          <p className="disclaimer">Preview interface only. Messages are not sent to an AI model or stored on a server.</p>
        </footer>
      </main>

      {settingsOpen && <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setSettingsOpen(false); }}>
        <section className="settings-modal" role="dialog" aria-modal="true" aria-labelledby="settings-title">
          <div className="modal-heading"><div><span className="eyebrow">WORKSPACE</span><h2 id="settings-title">Settings</h2></div><button className="icon-button" onClick={() => setSettingsOpen(false)} aria-label="Close settings">×</button></div>
          <div className="setting-row"><div><strong>Model connection</strong><p>No provider connected in this preview.</p></div><span className="pill">NOT CONNECTED</span></div>
          <div className="setting-row"><div><strong>Memory</strong><p>Long-term memory is not enabled. This preview keeps messages in page memory only.</p></div><span className="pill">OFF</span></div>
          <div className="setting-row"><div><strong>Privacy</strong><p>No account, server-side conversation history or external actions are enabled.</p></div><span className="pill">SESSION ONLY</span></div>
          <button className="modal-done" onClick={() => setSettingsOpen(false)}>Done</button>
        </section>
      </div>}
    </div>
  );
}
