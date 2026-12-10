import {
  BarChart3,
  Bell,
  BookOpen,
  Building2,
  Calendar,
  CalendarCheck2,
  Check,
  ChevronDown,
  ChevronsUpDown,
  CreditCard,
  Gauge,
  Globe2,
  HelpCircle,
  History,
  Home,
  GraduationCap,
  Layers3,
  ListTodo,
  LogOut,
  MessageCircle,
  Megaphone,
  Moon,
  Search,
  Settings,
  Shield,
  Sun,
  UserPlus,
  Users,
  Video,
  X
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import { HelpCenterDrawer, NotificationDrawer, SearchCommandOverlay } from "../components/WorkspaceOperations";
import { QuickRoleSwitcher } from "../components/QuickRoleSwitcher";
import { useAuth } from "../contexts/AuthContext";
import { useLanguage } from "../contexts/LanguageContext";
import { useTheme } from "../contexts/ThemeContext";
import { useWorkspace } from "../contexts/WorkspaceContext";
import { useOrganization } from "../contexts/OrganizationContext";
import { shouldShowUpgradeCta } from "../utils/phase1Helpers";
import { roleDestination } from "../domain/organization";

const icons = {
  dashboard: Gauge,
  home: Home,
  rooms: Building2,
  files: BookOpen,
  members: Users,
  courses: GraduationCap,
  batches: Layers3,
  bookingRequests: CalendarCheck2,
  announcements: Megaphone,
  meetings: Video,
  tasks: ListTodo,
  notifications: Bell,
  calendar: Calendar,
  bookings: CalendarCheck2,
  analytics: BarChart3,
  security: Shield,
  subscription: CreditCard,
  settings: Settings,
  locked: Shield,
  invites: UserPlus,
  activity: History,
  attendance: CalendarCheck2,
  guardians: Users,
  reports: BarChart3,
  support: HelpCircle,
  messages: MessageCircle
};

export function AppLayout({ appTitle, user, nav, children }) {
  const { logout } = useAuth();
  const { direction, language, t, toggleLanguage } = useLanguage();
  const { theme, toggleTheme } = useTheme();
  const { notifications } = useWorkspace();
  const { memberships, activeOrganization, selectOrganization } = useOrganization();
  const [accountOpen, setAccountOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [workspaceOpen, setWorkspaceOpen] = useState(false);
  const accountRef = useRef(null);
  const workspaceRef = useRef(null);
  const navigate = useNavigate();
  const workspaceName = activeOrganization?.name || user.company || "AIN Platform";
  const rolePath = user.role === "super-admin" ? "/super-admin" : user.role === "tenant-admin" ? "/tenant-admin" : "/end-user";
  const unreadCount = notifications.filter((item) => item.unread && item.target?.startsWith(rolePath)).length;

  useEffect(() => {
    const closeAccount = (event) => {
      if (!accountRef.current?.contains(event.target)) setAccountOpen(false);
      if (!workspaceRef.current?.contains(event.target)) setWorkspaceOpen(false);
    };
    document.addEventListener("pointerdown", closeAccount);
    return () => document.removeEventListener("pointerdown", closeAccount);
  }, []);

  useEffect(() => {
    const onKeyDown = (event) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setCommandOpen(true);
      }
      if (event.key === "Escape") {
        setSearchOpen(false);
        setCommandOpen(false);
        setNotificationsOpen(false);
        setHelpOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const handleLogout = () => {
    logout();
    navigate("/login", { replace: true });
  };

  const navLabel = (item) => t.shell[item.id] || item.label;
  const switchWorkspace = (membership) => {
    selectOrganization(membership.organizationId);
    setWorkspaceOpen(false);
    navigate(roleDestination(membership.role));
  };

  const groupOrder = useMemo(() => [
    { key: "main", title: t.shell.groupMain || "Overview" },
    { key: "education", title: t.shell.groupEducation || "Education" },
    { key: "people", title: t.shell.groupPeople || "People" },
    { key: "sales_finance", title: t.shell.groupSalesFinance || "Sales & Finance" },
    { key: "operations", title: t.shell.groupOperations || "Operations" },
    { key: "reports_settings", title: t.shell.groupReportsSettings || "Reports & Settings" }
  ], [t.shell]);

  const hasGroups = nav.some((item) => Boolean(item.group));
  const groupedNav = useMemo(() => {
    if (!hasGroups) return null;
    const map = new Map();
    for (const g of groupOrder) {
      map.set(g.key, { key: g.key, title: g.title, items: [] });
    }
    const otherGroup = { key: "other", title: "", items: [] };

    for (const item of nav) {
      if (item.group && map.has(item.group)) {
        map.get(item.group).items.push(item);
      } else {
        otherGroup.items.push(item);
      }
    }
    const result = Array.from(map.values()).filter((g) => g.items.length > 0);
    if (otherGroup.items.length > 0) result.push(otherGroup);
    return result;
  }, [groupOrder, hasGroups, nav]);

  const [collapsedGroups, setCollapsedGroups] = useState({});
  const toggleGroup = (key) => setCollapsedGroups((prev) => ({ ...prev, [key]: !prev[key] }));

  useEffect(() => {
    if (!mobileOpen) return undefined;

    const previousOverflow = document.body.style.overflow;
    const closeOnEscape = (event) => {
      if (event.key === "Escape") setMobileOpen(false);
    };

    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", closeOnEscape);

    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [mobileOpen]);

  return (
    <div className={`stitch-shell shell-${language}`} dir={direction}>
      {mobileOpen && <button className="stitch-mobile-overlay" type="button" onClick={() => setMobileOpen(false)} aria-label={`${t.shell.closeMenu} overlay`} />}
      <aside id="workspace-navigation" className={`stitch-sidebar ${mobileOpen ? "mobile-open" : ""}`} aria-label={`${appTitle} navigation`}>
        <div className="stitch-brand">
          <div className="stitch-brand-icon"><img src="/images/ain-logo.png" alt="AIN Platform" /></div>
          <div><strong>AIN Platform</strong><span>{workspaceName}</span></div>
          <button className="stitch-sidebar-close" type="button" onClick={() => setMobileOpen(false)} aria-label={t.shell.closeMenu}><X size={20} /></button>
        </div>

        <nav className="stitch-nav" aria-label={`${appTitle} navigation`}>
          {hasGroups ? (
            groupedNav.map((group) => (
              <div key={group.key} className="stitch-nav-group">
                {group.title && (
                  <button
                    type="button"
                    className="stitch-nav-group-header"
                    onClick={() => toggleGroup(group.key)}
                    aria-expanded={!collapsedGroups[group.key]}
                  >
                    <span>{group.title}</span>
                    <ChevronDown size={14} className={`stitch-group-chevron ${collapsedGroups[group.key] ? "collapsed" : ""}`} />
                  </button>
                )}
                {(!collapsedGroups[group.key] || !group.title) && (
                  <div className="stitch-nav-group-items">
                    {group.items.map((item) => {
                      const Icon = icons[item.icon] || Gauge;
                      return (
                        <NavLink
                          onClick={() => setMobileOpen(false)}
                          className={({ isActive }) => (isActive ? "stitch-nav-item active" : "stitch-nav-item")}
                          key={item.id}
                          to={item.path}
                        >
                          <Icon size={20} />
                          <span>{navLabel(item)}</span>
                        </NavLink>
                      );
                    })}
                  </div>
                )}
              </div>
            ))
          ) : (
            nav.map((item) => {
              const Icon = icons[item.icon] || Gauge;
              return (
                <NavLink
                  onClick={() => setMobileOpen(false)}
                  className={({ isActive }) => (isActive ? "stitch-nav-item active" : "stitch-nav-item")}
                  key={item.id}
                  to={item.path}
                >
                  <Icon size={22} />
                  <span>{navLabel(item)}</span>
                </NavLink>
              );
            })
          )}
        </nav>

        <div className="stitch-sidebar-bottom">
          <button className="stitch-nav-item stitch-help-link" type="button" onClick={() => setHelpOpen(true)}><HelpCircle size={20} /><span>{t.shell.help}</span></button>
          {(() => {
            const upgradePath = nav.find((item) => item.id === "subscription" || item.id === "subscriptions")?.path;
            return shouldShowUpgradeCta(user) && upgradePath ? (
              <button className="stitch-upgrade" type="button" onClick={() => navigate(upgradePath)}>{t.shell.upgrade}</button>
            ) : null;
          })()}
        </div>
      </aside>

      <main className="stitch-main">
        <header className="stitch-topbar">
          <button
            className="stitch-mobile-menu"
            type="button"
            onClick={() => setMobileOpen(true)}
            aria-label={t.shell.menu}
            aria-controls="workspace-navigation"
            aria-expanded={mobileOpen}
          >
            <span className="mobile-menu-glyph" aria-hidden="true"><i /><i /><i /></span>
          </button>
          {user.role === "end-user" && memberships.length > 1 && <div className="workspace-unified-badge" title={language === "ar" ? "كل الأكاديميات في عرض واحد" : "All academies in one view"}>
            <span className="workspace-unified-logos">{memberships.slice(0, 3).map((membership) => <i style={{ backgroundColor: membership.organization.color }} key={membership.organizationId}>{membership.organization.logo}</i>)}</span>
            <div><strong>{language === "ar" ? "كل الأكاديميات" : "All academies"}</strong><small>{memberships.length} {language === "ar" ? "مساحات مدمجة" : "unified workspaces"}</small></div>
          </div>}
          {user.role !== "super-admin" && user.role !== "end-user" && activeOrganization && <div className="workspace-switcher" ref={workspaceRef}>
            <button type="button" onClick={() => setWorkspaceOpen((value) => !value)} aria-expanded={workspaceOpen}>
              <span style={{ backgroundColor: activeOrganization.color }}>{activeOrganization.logo}</span>
              <div><strong>{workspaceName}</strong><small>{activeOrganization.plan}</small></div>
              <ChevronDown size={16} />
            </button>
            {workspaceOpen && <div className="workspace-switcher-menu">
              <header><strong>{language === "ar" ? "مساحات العمل" : "Workspaces"}</strong><small>{memberships.length}</small></header>
              {memberships.map((membership) => <button className={membership.organizationId === activeOrganization.id ? "active" : ""} type="button" onClick={() => switchWorkspace(membership)} key={membership.organizationId}><span style={{ backgroundColor: membership.organization.color }}>{membership.organization.logo}</span><div><strong>{language === "ar" ? membership.organization.nameAr : membership.organization.name}</strong><small>{membership.organization.plan}</small></div>{membership.organizationId === activeOrganization.id && <Check size={16} />}</button>)}
              <button className="workspace-manage-link" type="button" onClick={() => { setWorkspaceOpen(false); navigate("/workspaces"); }}><ChevronsUpDown size={17} /> {language === "ar" ? "إدارة واختيار المساحات" : "Manage workspaces"}</button>
            </div>}
          </div>}
          <button className="stitch-search" type="button" onClick={() => setSearchOpen(true)} aria-label={t.shell.searchLabel}><Search size={22} /><span>{t.shell.search}</span><kbd>Ctrl K</kbd></button>
          <div className="stitch-top-actions">
            {import.meta.env.DEV && import.meta.env.VITE_SHOW_DEMO_ACCOUNTS === "true" && <QuickRoleSwitcher />}
            <button className="stitch-lang-toggle" onClick={toggleLanguage} type="button" aria-label={t.common.language}>{language === "ar" ? "English" : "العربية"}<Globe2 size={18} /></button>
            <button className="stitch-icon-button" onClick={toggleTheme} type="button" aria-label={t.shell.appearance} aria-pressed={theme === "dark"}>{theme === "dark" ? <Sun size={22} /> : <Moon size={22} />}</button>
            <button className={`stitch-icon-button stitch-topbar-notifications ${unreadCount ? "has-dot" : ""}`} type="button" onClick={() => setNotificationsOpen(true)} aria-label={t.shell.notifications}><Bell size={22} />{unreadCount > 0 && <small>{Math.min(unreadCount, 9)}</small>}</button>
            <span className="stitch-divider" />
            <div className="stitch-account-wrap" ref={accountRef}>
              <button className="stitch-profile" onClick={() => setAccountOpen((value) => !value)} type="button" aria-expanded={accountOpen} aria-label={t.shell.accountMenu}>
                <i>{user.avatar ? <img src={user.avatar} alt="" /> : user.name.slice(0, 2).toUpperCase()}</i>
                <span><strong>{user.name}</strong><small>{user.roleLabel || user.role}</small></span>
              </button>
              {accountOpen && <div className="stitch-account-menu">
                <div className="stitch-account-head"><i>{user.avatar ? <img src={user.avatar} alt="" /> : user.name.slice(0, 2).toUpperCase()}</i><div><strong>{user.name}</strong><span>{theme === "dark" ? t.common.dark : t.common.light} · {t.common.online}</span></div></div>
                {nav.find((item) => item.id === "settings")?.path && <NavLink onClick={() => setAccountOpen(false)} to={nav.find((item) => item.id === "settings").path}><Settings size={17} />{t.shell.settings}</NavLink>}
                <button onClick={toggleTheme} type="button">{theme === "dark" ? <Sun size={17} /> : <Moon size={17} />}{t.shell.appearance}</button>
                <button className="account-logout" onClick={handleLogout} type="button"><LogOut size={16} /> {t.shell.logout}</button>
              </div>}
            </div>
          </div>
        </header>

        <div className="stitch-content">{children}</div>
        <footer className="stitch-footer"><div><strong>AIN Platform</strong><span>© 2026 AIN Platform. {t.shell.footerRights}</span></div><nav><NavLink to="/privacy">{t.shell.privacy}</NavLink><NavLink to="/terms">{t.shell.terms}</NavLink><NavLink to="/support">{t.shell.support}</NavLink></nav></footer>
      </main>

      <SearchCommandOverlay open={searchOpen} onClose={() => setSearchOpen(false)} user={user} onHelp={() => setHelpOpen(true)} />
      <SearchCommandOverlay open={commandOpen} onClose={() => setCommandOpen(false)} user={user} initialMode="command" onHelp={() => setHelpOpen(true)} />
      <NotificationDrawer open={notificationsOpen} onClose={() => setNotificationsOpen(false)} user={user} />
      <HelpCenterDrawer open={helpOpen} onClose={() => setHelpOpen(false)} />
    </div>
  );
}
