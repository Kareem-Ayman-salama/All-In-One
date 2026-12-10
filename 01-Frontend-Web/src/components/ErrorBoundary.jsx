import { Component } from "react";

export class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  render() {
    if (!this.state.error) return this.props.children;

    const isAr = document.documentElement.lang === "ar";
    const t = (ar, en) => (isAr ? ar : en);
    const showDevDetails = import.meta.env.DEV && this.state.error?.message;

    const resetSessionOnly = () => {
      try {
        window.localStorage.removeItem("aiofront_token");
        window.localStorage.removeItem("aiofront_user");
        window.sessionStorage.removeItem("aiofront_token");
        window.sessionStorage.removeItem("aiofront_user");
      } catch {
        // Ignore storage restrictions during recovery.
      }
      window.location.href = "/login";
    };

    return (
      <main className="error-page" dir={isAr ? "rtl" : "ltr"}>
        <section className="card error-card" role="alert">
          <h1>{t("حدث خطأ غير متوقع", "Something went wrong")}</h1>
          <p>{t("تعذر عرض هذه الصفحة مؤقتًا. يمكنك إعادة المحاولة دون فقدان إعداداتك.", "This page encountered an unexpected issue. You can reload without losing your language or theme preferences.")}</p>
          {showDevDetails && <pre>{this.state.error.message}</pre>}
          <div style={{ display: "flex", gap: "10px", justifyContent: "center", flexWrap: "wrap", marginTop: "12px" }}>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => window.location.reload()}
            >
              {t("إعادة تحميل الصفحة", "Reload page")}
            </button>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={resetSessionOnly}
            >
              {t("إعادة تسجيل الدخول", "Sign in again")}
            </button>
          </div>
        </section>
      </main>
    );
  }
}
