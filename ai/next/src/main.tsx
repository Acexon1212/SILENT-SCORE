import React, { Component, type ErrorInfo, type ReactNode } from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import "./styles.css";

type BoundaryState = { error: Error | null };

class AppErrorBoundary extends Component<{ children: ReactNode }, BoundaryState> {
  state: BoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): BoundaryState {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("SILENT AI render failure", error, info.componentStack);
  }

  render() {
    if (this.state.error) {
      return (
        <main style={{
          minHeight: "100dvh",
          display: "grid",
          placeItems: "center",
          padding: "24px",
          background: "#080b10",
          color: "#edf2f5",
          fontFamily: "system-ui, sans-serif",
        }}>
          <section style={{
            width: "min(560px, 100%)",
            padding: "24px",
            border: "1px solid #35434c",
            borderRadius: "14px",
            background: "#111922",
          }}>
            <p style={{ color: "#b9f27c", fontSize: "11px", letterSpacing: "0.14em" }}>SILENT AI · DISPLAY DIAGNOSTIC</p>
            <h1 style={{ fontSize: "24px" }}>The interface hit an error.</h1>
            <p style={{ color: "#b8c4cc", lineHeight: 1.6 }}>
              Your message may have reached the service, but the app could not display the conversation.
              The error has been written to the browser console for diagnosis.
            </p>
            <pre style={{
              whiteSpace: "pre-wrap",
              overflowWrap: "anywhere",
              padding: "12px",
              borderRadius: "8px",
              background: "#080b10",
              color: "#f0c6a7",
              fontSize: "12px",
            }}>{this.state.error.message || "Unknown interface error"}</pre>
            <button
              onClick={() => window.location.reload()}
              style={{
                border: 0,
                borderRadius: "7px",
                padding: "11px 16px",
                background: "#b9f27c",
                color: "#10170d",
                fontWeight: 700,
              }}
            >
              Reload SILENT AI
            </button>
          </section>
        </main>
      );
    }
    return this.props.children;
  }
}

const root = document.getElementById("root");
if (!root) {
  throw new Error("SILENT AI could not find its application root element.");
}

ReactDOM.createRoot(root).render(
  <React.StrictMode>
    <AppErrorBoundary>
      <App />
    </AppErrorBoundary>
  </React.StrictMode>,
);
