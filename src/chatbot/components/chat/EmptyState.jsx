import React, { useState, useEffect, useRef } from "react";
import { useLocation } from "react-router-dom";
import { useChat } from "../../context/ChatContext";

const EXAMPLE_PROMPTS = [
  "Summarize recent admissions",
  "Show enquiry trends by month",
  "Which courses need attention?",
];

export function EmptyState() {
  const { isWidgetMaximized } = useChat();
  const { pathname } = useLocation();
  const rootRef = useRef(null);
  const [containerWidth, setContainerWidth] = useState(null);

  useEffect(() => {
    if (!rootRef.current) return;
    const checkWidth = () => {
      if (rootRef.current) {
        setContainerWidth(rootRef.current.offsetWidth);
      }
    };
    checkWidth();
    const ro = new ResizeObserver(checkWidth);
    ro.observe(rootRef.current);
    window.addEventListener("resize", checkWidth);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", checkWidth);
    };
  }, []);

  const isFullPage = pathname.startsWith("/chatbot");
  const isSidePanel = !isFullPage && !isWidgetMaximized;
  // Compact mode when in side panel or container width is narrow (< 640px)
  const isCompact = isSidePanel || (containerWidth !== null && containerWidth < 640);

  return (
    <div
      id="empty"
      ref={rootRef}
      className={`empty-state-modern ${isCompact ? "empty-state-compact" : "empty-state-expanded"}`}
    >
      <div className="empty-hero">
        <div className="empty-ico-ring" aria-hidden="true">
          <div className="empty-ico-inner">
            <img
              src="/logo-seal.png"
              alt=""
              className="empty-ico-img"
              onError={(e) => {
                e.target.style.display = "none";
              }}
            />
          </div>
        </div>

        <p className="empty-eyebrow">YOUR AI DATA ASSISTANT</p>
        <h1 className="empty-hero-title">
          Ask <span className="empty-gradient-text">Zeal AI</span>
        </h1>
        <p className="empty-hero-subtitle">
          Explore your CRM data with a question in plain language.
        </p>

        <div className="empty-prompt-examples" aria-label="Example questions">
          <span className="empty-examples-label">TRY ASKING</span>
          <div className="empty-prompt-list">
            {EXAMPLE_PROMPTS.map((prompt) => (
              <span className="empty-prompt-chip" key={prompt}>{prompt}</span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
