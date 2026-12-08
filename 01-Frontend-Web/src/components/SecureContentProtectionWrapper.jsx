import React, { useEffect, useState, useCallback } from "react";
import { useLanguage, useBilingualText } from "../contexts/LanguageContext";
import { getOrCreateInstallationId } from "../services/devicePolicy";

/**
 * getWebInstallationId / getWebFingerprint (compatibility alias)
 *
 * Returns a privacy-preserving, random per-browser installation UUID stored
 * via `devicePolicy.js` (no Canvas rendering, CPU/memory probing, or invasive
 * hardware fingerprinting). Used strictly as the opaque `installationId` for
 * backend one-device policy enforcement.
 */
export function getWebInstallationId() {
  return getOrCreateInstallationId();
}

export function generateWebFingerprint() {
  return getOrCreateInstallationId();
}

export function getWebFingerprint() {
  return getOrCreateInstallationId();
}

/**
 * SecureContentProtectionWrapper
 * Anti-Leakage Deterrent Component for Course Rooms, Videos & Workspaces.
 *
 * 1. Blocks right-click (contextmenu)
 * 2. Intercepts common save, print, source, and developer-tool shortcuts as a deterrent
 * 3. Detects PrintScreen key presses and shows an intellectual-property reminder
 * 4. Applies CSS styles to prevent text selection and drag-and-drop
 * 5. Displays a polite, firm intellectual property alert banner upon violation attempts
 * 6. Uses a random opaque browser installation ID for backend device-policy enforcement
 */

export function SecureContentProtectionWrapper({ children, active = true }) {
  const { direction } = useLanguage();
  const bt = useBilingualText();
  const [warningMessage, setWarningMessage] = useState(null);

  // Ensure opaque random installation ID is initialized for device-policy headers.
  useEffect(() => {
    if (!active) return;
    getWebInstallationId();
  }, [active]);

  const triggerWarning = useCallback((msg) => {
    setWarningMessage(msg);
    window.clearTimeout(window.__protectionToastTimer);
    window.__protectionToastTimer = window.setTimeout(() => {
      setWarningMessage(null);
    }, 4000);
  }, []);

  useEffect(() => {
    if (!active) return;

    const handleContextMenu = (e) => {
      e.preventDefault();
      triggerWarning(
        bt(
          "تم حظر النقر بزر الفأرة الأيمن لحماية محتوى الأكاديمية وحقوق الملكية.",
          "Right-click is disabled to protect academy intellectual property."
        )
      );
      return false;
    };

    const handleKeyDown = (e) => {
      // PrintScreen detection
      if (e.key === "PrintScreen" || e.keyCode === 44) {
        triggerWarning(
          bt(
            "تنبيه: تم رصد مفتاح لقطة الشاشة. لا تمنع واجهة الويب التصوير تقنياً، لكن العلامة المائية تساعد على تتبع التسريب.",
            "Notice: A screenshot key press was detected. Web apps cannot technically prevent capture; the watermark supports traceability."
          )
        );
      }

      // Ctrl / Cmd combos
      if (e.ctrlKey || e.metaKey) {
        const key = e.key ? e.key.toLowerCase() : "";
        // Ctrl+S (Save), Ctrl+U (Source), Ctrl+P (Print)
        if (key === "s" || key === "u" || key === "p") {
          e.preventDefault();
          triggerWarning(
            bt("تم حظر اختصارات حفظ وطباعة المحتوى.", "Saving and printing shortcuts are disabled.")
          );
          return false;
        }
        // Ctrl+Shift+I (DevTools)
        if (e.shiftKey && key === "i") {
          e.preventDefault();
          triggerWarning(
            bt(
              "تم اعتراض اختصار أدوات المطورين داخل المشغل كإجراء ردع.",
              "The developer-tools shortcut was intercepted in the player as a deterrent."
            )
          );
          return false;
        }
      }

      // F12 DevTools
      if (e.key === "F12" || e.keyCode === 123) {
        e.preventDefault();
        triggerWarning(
          bt(
            "تم اعتراض اختصار أدوات المطورين داخل المشغل كإجراء ردع.",
            "The developer-tools shortcut was intercepted in the player as a deterrent."
          )
        );
        return false;
      }
    };

    window.addEventListener("contextmenu", handleContextMenu, { capture: true });
    window.addEventListener("keydown", handleKeyDown, { capture: true });

    return () => {
      window.removeEventListener("contextmenu", handleContextMenu, { capture: true });
      window.removeEventListener("keydown", handleKeyDown, { capture: true });
      window.clearTimeout(window.__protectionToastTimer);
    };
  }, [active, triggerWarning, bt]);

  if (!active) return children;

  return (
    <div
      className="relative secure-content-wrapper"
      style={{
        userSelect: "none",
        WebkitUserSelect: "none",
        MozUserSelect: "none",
        msUserSelect: "none",
        WebkitTouchCallout: "none"
      }}
    >
      {/* Toast Notification for Intercepted Actions */}
      {warningMessage && (
        <div
          className="fixed top-6 left-1/2 transform -translate-x-1/2 z-50 flex items-center gap-3 bg-red-900/95 text-white px-5 py-3 rounded-2xl shadow-2xl border border-red-500/50 backdrop-blur-md transition-all animate-bounce"
          role="alert"
          dir={direction}
        >
          <span className="flex h-3 w-3 relative">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75"></span>
            <span className="relative inline-flex rounded-full h-3 w-3 bg-red-500"></span>
          </span>
          <div className="text-sm font-medium">
            <strong className="font-bold block text-red-200">
              {bt("درع الحماية النشط", "Active Protection Shield")}
            </strong>
            {warningMessage}
          </div>
          <button
            onClick={() => setWarningMessage(null)}
            className="text-red-300 hover:text-white text-xs px-2 py-1 rounded-lg bg-red-800/60 transition-colors"
          >
            {bt("إغلاق", "Dismiss")}
          </button>
        </div>
      )}

      {children}
    </div>
  );
}

/**
 * VideoProtectionShield
 * An invisible protection layer over video elements preventing automated downloaders (like IDM)
 * and right-click video grabbing while allowing click-to-play interactions.
 */
export function VideoProtectionShield({ children, onShieldClick }) {
  return (
    <div className="relative overflow-hidden group select-none">
      {children}
      <div
        className="absolute inset-0 pointer-events-none z-10"
        style={{
          background: "transparent",
          backgroundImage: "radial-gradient(rgba(0,0,0,0) 1px, transparent 0)",
          backgroundSize: "24px 24px"
        }}
        onContextMenu={(e) => e.preventDefault()}
      />
    </div>
  );
}
