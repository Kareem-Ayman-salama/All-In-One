import { AlertTriangle, Building2, CreditCard, Download, MoreVertical, Plus, Shield, TrendingUp, Users } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, Navigate, useParams } from "react-router-dom";
import { AccountSettings } from "../components/AccountSettings";
import { OtpOperationsPanel } from "../components/OtpOperationsPanel";
import { Badge } from "../components/Badge";
import { Button } from "../components/Button";
import { FormField } from "../components/FormField";
import { Modal } from "../components/Modal";
import { AppLayout } from "../layouts/AppLayout";
import { useBilingualText } from "../contexts/LanguageContext";
import { useToast } from "../contexts/ToastContext";
import { api } from "../services/api";
import { ActivityAuditPage, NotificationCenterPage } from "../components/WorkspaceOperations";
import { PlatformOrganizationsPage } from "../components/PlatformOrganizationOperations";
import {
  AcademyApprovalsPage,
  CategoryManagementPage,
  CourseApprovalsPage,
  ProviderApplicationApprovalsPage,
  PromotionsManagementPage
} from "../components/MarketplaceAdminOperations";
import { SupportLeadsHub } from "../components/SupportLeadsHub";

// nav labels are resolved at render time via useBilingualText inside AppLayout;
// we pass a navKey instead and translate there, OR we keep English keys
// and translate only the display label. For simplicity the AppLayout already
// uses the label field as-is, so we make each label a bilingual string pair
// by exporting a builder that the component calls after it has tx available.
const NAV_KEYS = [
  { id: "dashboard",            labelAr: "لوحة التحكم",          labelEn: "Dashboard",               icon: "dashboard",     path: "/super-admin/dashboard",            group: "main" },
  { id: "tenants",              labelAr: "الشركات والمؤسسات",    labelEn: "Organizations",           icon: "rooms",         path: "/super-admin/tenants",              group: "main" },
  { id: "academies",            labelAr: "موافقات الأكاديميات",  labelEn: "Academy approvals",       icon: "members",       path: "/super-admin/academies",            group: "education" },
  { id: "providerApplications", labelAr: "طلبات المدرسين",       labelEn: "Instructor applications", icon: "courses",       path: "/super-admin/providerApplications", group: "education" },
  { id: "courseApprovals",      labelAr: "موافقات الكورسات",     labelEn: "Course approvals",        icon: "courses",       path: "/super-admin/courseApprovals",      group: "education" },
  { id: "categories",           labelAr: "التصنيفات",            labelEn: "Categories",              icon: "settings",      path: "/super-admin/categories",           group: "education" },
  { id: "revenue",              labelAr: "الإيرادات",            labelEn: "Revenue",                 icon: "analytics",     path: "/super-admin/revenue",              group: "sales_finance" },
  { id: "subscriptions",        labelAr: "الاشتراكات",           labelEn: "Subscriptions",           icon: "subscription",  path: "/super-admin/subscriptions",        group: "sales_finance" },
  { id: "promotions",           labelAr: "العروض والتخفيضات",    labelEn: "Promotions",              icon: "announcements", path: "/super-admin/promotions",           group: "sales_finance" },
  { id: "pricing",              labelAr: "الباقات",              labelEn: "Pricing",                 icon: "settings",      path: "/super-admin/pricing",              group: "sales_finance" },
  { id: "support",              labelAr: "طلبات التجربة والدعم", labelEn: "Leads & Support",         icon: "support",       path: "/super-admin/support",              group: "reports_settings" },
  { id: "notifications",        labelAr: "الإشعارات",            labelEn: "Notifications",           icon: "notifications", path: "/super-admin/notifications",        group: "reports_settings" },
  { id: "activity",             labelAr: "السجل",                labelEn: "Activity",                icon: "locked",        path: "/super-admin/activity",             group: "reports_settings" },
  { id: "settings",             labelAr: "الإعدادات",            labelEn: "Settings",                icon: "settings",      path: "/super-admin/settings",             group: "reports_settings" },
];

export function SuperAdminApp({ data, user }) {
  const { page = "dashboard" } = useParams();
  const tx = useBilingualText();
  const appUser = { ...user, roleLabel: tx("مدير المنصة", "Super Admin"), company: "AIN Platform Admin" };

  // Build localised nav at render time so labels follow the active language.
  const nav = NAV_KEYS.map((item) => ({ ...item, label: tx(item.labelAr, item.labelEn) }));

  if (!nav.some((item) => item.id === page)) {
    return <Navigate to="/super-admin/dashboard" replace />;
  }

  return (
    <AppLayout appTitle={tx("مدير المنصة", "Super Admin")} user={appUser} nav={nav}>
      {page === "dashboard" && <Dashboard data={data} />}
      {page === "tenants" && <PlatformOrganizationsPage />}
      {page === "academies" && <AcademyApprovalsPage />}
      {page === "providerApplications" && <ProviderApplicationApprovalsPage />}
      {page === "courseApprovals" && <CourseApprovalsPage />}
      {page === "support" && <SupportLeadsHub />}
      {page === "promotions" && <PromotionsManagementPage platform />}
      {page === "categories" && <CategoryManagementPage />}
      {page === "revenue" && <RevenuePage data={data} />}
      {page === "subscriptions" && <SubscriptionsPage tenants={data.tenants} />}
      {page === "pricing" && <Pricing />}
      {page === "activity" && <ActivityAuditPage />}
      {page === "notifications" && <NotificationCenterPage user={user} />}
      {page === "settings" && (
        <div className="super-admin-settings-stack">
          <OtpOperationsPanel user={user} />
          <AccountSettings user={user} workspaceLabel={tx("مساحة مدير المنصة", "Super Admin workspace")} />
        </div>
      )}
    </AppLayout>
  );
}

function Dashboard({ data }) {
  const [open, setOpen] = useState(false);
  const tx = useBilingualText();
  const metrics = data.analytics?.metrics || {};
  const expiring = Number(metrics.expiringOrganizationSubscriptions || 0);

  return (
    <>
      <div className="stitch-page-head">
        <div>
          <h1>{tx("لوحة تحكم مدير المنصة", "Platform overview")}</h1>
          <p>{tx("إدارة الشركات، الإيرادات، الاشتراكات، والتنبيهات التشغيلية من مكان واحد.", "Manage tenants, revenue, subscriptions, and operational alerts from one place.")}</p>
        </div>
        <Button onClick={() => setOpen(true)}><Plus size={18} /> {tx("شركة جديدة", "New tenant")}</Button>
      </div>

      <section className="stitch-stat-grid five">
        <StatCard title={tx("الشركات النشطة", "Active tenants")} value={metrics.activeOrganizations ?? 0} hint={`${metrics.organizations ?? 0} ${tx("إجمالي", "total")}`} icon={<Building2 />} tone="primary" />
        <StatCard title={tx("الإيرادات المؤكدة", "Confirmed revenue")} value={new Intl.NumberFormat().format(Number(metrics.confirmedRevenueMinor || 0) / 100)} hint="EGP" icon={<TrendingUp />} tone="success" />
        <StatCard title={tx("اشتراكات تنتهي قريباً", "Expiring subscriptions")} value={expiring} hint={tx("خلال 7 أيام", "Within 7 days")} icon={<CreditCard />} tone="warning" />
        <StatCard title={tx("إجمالي المستخدمين", "Total users")} value={metrics.memberships ?? 0} hint={tx("عضويات نشطة", "active memberships")} icon={<Users />} tone="primary" />
        <StatCard title={tx("الحجوزات المؤكدة", "Confirmed bookings")} value={metrics.confirmedBookings ?? 0} hint={`${metrics.bookings ?? 0} ${tx("إجمالي الحجوزات", "total bookings")}`} icon={<AlertTriangle />} tone="success" />
      </section>

      <section className="stitch-dashboard-grid super">
        <div className="stitch-performance-card">
          <div className="stitch-card-head">
            <h2>{tx("أحدث الشركات", "Latest tenants")}</h2>
            <Link to="/super-admin/tenants">{tx("عرض الكل", "View all")}</Link>
          </div>
          {data.tenants.slice(0, 4).map((tenant) => (
            <div className="stitch-room-mini tenant" key={tenant.id}>
              <span className={tenant.subscriptionStatus === "past_due" ? "warning" : "success"} />
              <strong>{tenant.name}</strong>
              <small>{tenant.plan} / {tenant.users} {tx("مستخدم", "users")}</small>
              <Badge tone={tenant.subscriptionStatus === "past_due" ? "warning" : "success"}>{tenant.subscriptionStatus === "past_due" ? tx("قريب الانتهاء", "Expiring") : tx("نشط", "Active")}</Badge>
            </div>
          ))}
          {!data.tenants.length && <p>{tx("لا توجد شركات مسجلة بعد.", "No organizations have been registered yet.")}</p>}
        </div>

        <div className="stitch-quick-card">
          <h2>{tx("إجراءات سريعة", "Quick actions")}</h2>
          <button onClick={() => setOpen(true)} type="button"><Plus size={20} /> {tx("إنشاء مؤسسة", "Create organization")}</button>
          <Link to="/super-admin/subscriptions"><CreditCard size={20} /> {tx("مراجعة التجديدات", "Review renewals")}</Link>
          <Link to="/super-admin/revenue"><Download size={20} /> {tx("عرض الإيرادات", "View revenue")}</Link>
        </div>

        <div className="stitch-activity-card">
          <h2>{tx("صندوق الإجراءات", "Action inbox")}</h2>
          {expiring > 0
            ? <ActivityItem tone="warning" title={tx("اشتراكات تحتاج متابعة", "Subscriptions need attention")} body={`${expiring} ${tx("تنتهي خلال 7 أيام", "expire within 7 days")}`} time={tx("الآن", "Now")} />
            : <p>{tx("لا توجد إجراءات عاجلة حاليًا.", "There are no urgent actions right now.")}</p>}
        </div>
      </section>
      <CreateTenantModal open={open} onClose={() => setOpen(false)} />
    </>
  );
}

function TenantsPage({ tenants }) {
  const [open, setOpen] = useState(false);
  const tx = useBilingualText();
  return (
    <>
      <div className="stitch-page-head">
        <div>
          <h1>{tx("إدارة الشركات", "Tenant management")}</h1>
          <p>{tx("الشركات، الخطط، الحصص، تاريخ الانتهاء، وحالة التشغيل.", "Manage plans, quotas, expiration dates, and tenant status.")}</p>
        </div>
        <Button onClick={() => setOpen(true)}><Plus size={18} /> {tx("شركة جديدة", "New tenant")}</Button>
      </div>
      <TenantTable tenants={tenants} />
      <CreateTenantModal open={open} onClose={() => setOpen(false)} />
    </>
  );
}

function SubscriptionsPage() {
  const tx = useBilingualText();
  const [subscriptions, setSubscriptions] = useState([]);
  const [loading, setLoading] = useState(false);
  const [draft, setDraft] = useState({ subscription: null, action: null, note: "" });

  const load = () => {
    setLoading(true);
    api.getPlatformSubscriptions()
      .then(setSubscriptions)
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, []);

  const closeDraft = () => setDraft({ subscription: null, action: null, note: "" });
  const approve = async () => {
    await api.approvePlatformSubscription(draft.subscription.id, {
      periodMonths: draft.subscription.billingInterval === "yearly" ? 12 : 1,
      note: draft.note || "Manual activation approved."
    });
    closeDraft();
    load();
  };
  const reject = async () => {
    await api.rejectPlatformSubscription(draft.subscription.id, draft.note || "Payment proof was not accepted.");
    closeDraft();
    load();
  };
  const suspend = async () => {
    await api.suspendOrganization(draft.subscription.organization.id, draft.note || "Manual suspension from subscription review.");
    closeDraft();
    load();
  };
  const activate = async (organization) => {
    await api.activateOrganization(organization.id);
    load();
  };

  return (
    <>
      <div className="stitch-page-head">
        <div>
          <h1>{tx("الاشتراكات", "Subscriptions")}</h1>
          <p>{tx("راجع طلبات التفعيل اليدوي ووافق أو ارفض أو علق مساحة العمل.", "Review manual activation requests, approve, reject, or suspend workspaces.")}</p>
        </div>
        <Button variant="ghost" onClick={load}><Download size={18} /> {tx("تحديث", "Refresh")}</Button>
      </div>
      <div className="stitch-table-card">
        <table>
          <thead>
            <tr>
              <th>{tx("المؤسسة", "Organization")}</th>
              <th>{tx("الخطة", "Plan")}</th>
              <th>{tx("الحالة", "Status")}</th>
              <th>{tx("إثبات الدفع", "Proof")}</th>
              <th>{tx("نهاية الفترة", "Period end")}</th>
              <th>{tx("إجراءات", "Actions")}</th>
            </tr>
          </thead>
          <tbody>
            {loading && <tr><td colSpan="6">{tx("جاري التحميل...", "Loading...")}</td></tr>}
            {!loading && subscriptions.length === 0 && <tr><td colSpan="6">{tx("لا توجد اشتراكات بعد", "No subscriptions yet")}</td></tr>}
            {!loading && subscriptions.map((subscription) => (
              <tr key={subscription.id}>
                <td><AvatarName initials={(subscription.organization?.name || "?").slice(0, 2).toUpperCase()} name={subscription.organization?.name || "-"} sub={subscription.organization?.status} /></td>
                <td>{subscription.plan?.name || subscription.plan?.code || "-"}</td>
                <td><Badge tone={subscription.status === "pending_activation" ? "warning" : subscription.status === "rejected" ? "danger" : "success"}>{subscription.status}</Badge></td>
                <td>{subscription.paymentProofReference || subscription.activationNote || "—"}</td>
                <td>{subscription.currentPeriodEndsAt ? new Intl.DateTimeFormat("en", { dateStyle: "medium" }).format(new Date(subscription.currentPeriodEndsAt)) : "—"}</td>
                <td>
                  <div className="inline-actions">
                    <Button variant="ghost" onClick={() => setDraft({ subscription, action: "approve", note: "" })}>{tx("موافقة", "Approve")}</Button>
                    <Button variant="ghost" onClick={() => setDraft({ subscription, action: "reject", note: "" })}>{tx("رفض", "Reject")}</Button>
                    {subscription.organization?.status === "suspended"
                      ? <Button variant="ghost" onClick={() => activate(subscription.organization)}>{tx("تفعيل", "Activate")}</Button>
                      : <Button variant="ghost" onClick={() => setDraft({ subscription, action: "suspend", note: "" })}>{tx("تعليق", "Suspend")}</Button>}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Modal
        title={
          draft.action === "approve"
            ? tx("موافقة على الاشتراك", "Approve subscription")
            : draft.action === "reject"
              ? tx("رفض الاشتراك", "Reject subscription")
              : tx("تعليق مساحة العمل", "Suspend workspace")
        }
        open={Boolean(draft.subscription)}
        onClose={closeDraft}
        footer={<Button onClick={() => {
          if (draft.action === "approve") return approve();
          if (draft.action === "reject") return reject();
          return suspend();
        }}>{tx("تأكيد", "Confirm")}</Button>}
      >
        <div className="form-grid">
          <p>{draft.subscription?.organization?.name} / {draft.subscription?.plan?.name}</p>
          <FormField label={draft.action === "reject" ? tx("سبب الرفض", "Reason") : tx("ملاحظة", "Note")}>
            <textarea value={draft.note} onChange={(event) => setDraft({ ...draft, note: event.target.value })} />
          </FormField>
        </div>
      </Modal>
    </>
  );
}

function LegacySubscriptionsPage({ tenants }) {
  const tx = useBilingualText();
  return (
    <>
      <div className="stitch-page-head">
        <div>
          <h1>{tx("الاشتراكات", "Subscriptions")}</h1>
          <p>{tx("تتبع التجديدات والاشتراكات الشهرية والسنوية وتصدير التقارير.", "Track renewals, monthly and yearly subscriptions, and export reports.")}</p>
        </div>
        <Button variant="ghost"><Download size={18} /> {tx("تصدير CSV", "Export CSV")}</Button>
      </div>
      <TenantTable tenants={tenants} />
    </>
  );
}

function TenantTable({ tenants }) {
  const tx = useBilingualText();
  return (
    <div className="stitch-table-card">
      <table>
        <thead>
          <tr>
            <th>{tx("الشركة", "Tenant")}</th>
            <th>{tx("الخطة", "Plan")}</th>
            <th>{tx("المستخدمين", "Users")}</th>
            <th>{tx("الملفات", "Files")}</th>
            <th>{tx("الإيراد", "Revenue")}</th>
            <th>{tx("ينتهي في", "Expires")}</th>
            <th>{tx("الحالة", "Status")}</th>
            <th>{tx("إجراءات", "Actions")}</th>
          </tr>
        </thead>
        <tbody>
          {tenants.map((tenant) => (
            <tr key={tenant.id}>
              <td><AvatarName initials={tenant.name.slice(0, 2).toUpperCase()} name={tenant.name} sub={`${tenant.rooms} rooms`} /></td>
              <td>{tenant.plan}</td>
              <td>{tenant.users}</td>
              <td>{tenant.files}</td>
              <td>{tenant.revenue == null ? "—" : `${tenant.revenue} EGP`}</td>
              <td>{tenant.expiresAt ? new Intl.DateTimeFormat(document.documentElement.lang || "en", { dateStyle: "medium" }).format(new Date(tenant.expiresAt)) : "—"}</td>
              <td><Badge tone={tenant.subscriptionStatus === "past_due" ? "warning" : "success"}>{tenant.subscriptionStatus}</Badge></td>
              <td><MoreVertical size={20} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Pricing() {
  const [period, setPeriod] = useState("monthly");
  const tx = useBilingualText();
  const prices = {
    Starter: { monthly: "500", yearly: "4,800" },
    Growth: { monthly: "1,200", yearly: "11,520" },
    Pro: { monthly: "2,500", yearly: "24,000" }
  };

  return (
    <>
      <div className="stitch-page-head">
        <div>
          <h1>{tx("الباقات", "Plans")}</h1>
          <p>{tx("الباقات تعمل شهرياً وسنوياً، والاختيار يغير الأسعار فوراً.", "Switch between monthly and yearly billing to update prices instantly.")}</p>
        </div>
        <div className="stitch-period-toggle">
          <button className={period === "monthly" ? "active" : ""} onClick={() => setPeriod("monthly")} type="button">{tx("شهري", "Monthly")}</button>
          <button className={period === "yearly" ? "active" : ""} onClick={() => setPeriod("yearly")} type="button">{tx("سنوي -20%", "Yearly -20%")}</button>
        </div>
      </div>
      <div className="stitch-pricing-grid">
        {Object.entries(prices).map(([name, price]) => (
          <article className={name === "Growth" ? "stitch-plan-card featured" : "stitch-plan-card"} key={name}>
            {name === "Growth" && <Badge tone="primary">{tx("الخطة الموصى بها", "Recommended plan")}</Badge>}
            <h2>{name}</h2>
            <strong>{price[period]} {tx("جنيه", "EGP")} / {period === "monthly" ? tx("شهر", "month") : tx("سنة", "year")}</strong>
            <p>{name === "Starter" ? tx("غرفة واحدة / 100 مستخدم", "1 room / 100 users") : name === "Growth" ? tx("10 غرف / 500 مستخدم / تحليلات", "10 rooms / 500 users / Analytics") : tx("غير محدود / علامة بيضاء / مدفوعات", "Unlimited / White label / Payments")}</p>
            <Button variant={name === "Growth" ? "primary" : "ghost"}>{tx("تعديل", "Edit")}</Button>
          </article>
        ))}
      </div>
    </>
  );
}

function RevenuePage({ data }) {
  const tx = useBilingualText();
  const metrics = data.analytics?.metrics || {};
  const revenue = Number(metrics.confirmedRevenueMinor || 0) / 100;
  return (
    <>
      <div className="stitch-page-head">
        <div>
          <h1>{tx("الإيرادات", "Revenue")}</h1>
          <p>{tx("عرض واضح للإيرادات حسب الخطة والحالة.", "A clear revenue breakdown by plan and status.")}</p>
        </div>
      </div>
      <section className="stitch-stat-grid four">
        <StatCard title={tx("الإيراد المؤكد", "Confirmed revenue")} value={new Intl.NumberFormat().format(revenue)} hint="EGP" icon={<TrendingUp />} tone="success" />
        <StatCard title={tx("الحجوزات المدفوعة والمؤكدة", "Paid confirmed bookings")} value={metrics.confirmedBookings ?? 0} hint={`${metrics.bookings ?? 0} ${tx("إجمالي", "total")}`} icon={<CreditCard />} tone="primary" />
        <StatCard title={tx("الشركات النشطة", "Active organizations")} value={metrics.activeOrganizations ?? 0} hint={`${metrics.organizations ?? 0} ${tx("إجمالي", "total")}`} icon={<Building2 />} tone="primary" />
        <StatCard title={tx("الاشتراكات القريبة من الانتهاء", "Expiring subscriptions")} value={metrics.expiringOrganizationSubscriptions ?? 0} hint={tx("خلال 7 أيام", "Within 7 days")} icon={<Shield />} tone="warning" />
      </section>
    </>
  );
}

function StatCard({ title, value, hint, icon, tone = "primary" }) {
  return (
    <article className={`stitch-stat-card ${tone}`}>
      <div>
        <span>{title}</span>
        <div className="stitch-stat-icon">{icon}</div>
      </div>
      <strong>{value}</strong>
      <small>{hint}</small>
    </article>
  );
}

function ActivityItem({ title, body, time, tone }) {
  return (
    <div className={`stitch-activity-item ${tone}`}>
      <i />
      <div>
        <strong>{title}</strong>
        <span>{body}</span>
        <small>{time}</small>
      </div>
    </div>
  );
}

function AvatarName({ initials, name, sub }) {
  return (
    <div className="stitch-avatar-name">
      <i>{initials}</i>
      <div>
        <strong>{name}</strong>
        {sub && <small>{sub}</small>}
      </div>
    </div>
  );
}

function CreateTenantModal({ open, onClose }) {
  const [form, setForm] = useState({
    name: "",
    type: "academy",
    ownerName: "",
    adminEmail: "",
    plan: "growth"
  });
  const [submitting, setSubmitting] = useState(false);
  const tx = useBilingualText();
  const { showToast } = useToast();

  const submit = async (event) => {
    event.preventDefault();
    setSubmitting(true);
    try {
      if (form.type === "academy" && form.adminEmail.trim()) {
        await api.createPilotAcademy({
          academyName: form.name.trim(),
          ownerName: form.ownerName.trim() || form.name.trim(),
          ownerEmail: form.adminEmail.trim(),
          planCode: form.plan.toLowerCase()
        });
      } else {
        await api.createOrganization({
          name: form.name.trim(),
          type: form.type,
          planCode: form.plan.toLowerCase()
        });
      }
      showToast(tx("تم إنشاء المؤسسة بنجاح", "Organization created successfully"), "success");
      setForm({ name: "", type: "academy", ownerName: "", adminEmail: "", plan: "growth" });
      onClose();
    } catch (error) {
      showToast(error?.message || tx("تعذر إنشاء المؤسسة، تحقق من البيانات وصلاحيات الحساب.", "Could not create organization. Please verify inputs and permissions."), "danger");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      title={tx("إنشاء مؤسسة جديدة", "Create organization")}
      open={open}
      onClose={onClose}
      footer={<Button form="create-tenant-form" disabled={submitting}>{submitting ? tx("جارٍ الإنشاء...", "Creating...") : tx("إنشاء", "Create")}</Button>}
    >
      <form id="create-tenant-form" className="form-grid" onSubmit={submit}>
        <FormField label={tx("نوع المؤسسة", "Organization type")}>
          <select value={form.type} onChange={(event) => setForm({ ...form, type: event.target.value })}>
            <option value="academy">{tx("أكاديمية تعليمية", "Educational academy")}</option>
            <option value="training_center">{tx("مركز تدريب", "Training center")}</option>
            <option value="company">{tx("شركة / مؤسسة أعمال", "Corporate organization")}</option>
          </select>
        </FormField>
        <FormField label={tx("اسم المؤسسة", "Organization name")}>
          <input required minLength={3} value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} />
        </FormField>
        {form.type === "academy" && (
          <>
            <FormField label={tx("اسم المسؤول / المالك", "Owner name")}>
              <input required minLength={3} value={form.ownerName} onChange={(event) => setForm({ ...form, ownerName: event.target.value })} />
            </FormField>
            <FormField label={tx("بريد المسؤول", "Owner email")}>
              <input type="email" required value={form.adminEmail} onChange={(event) => setForm({ ...form, adminEmail: event.target.value })} />
            </FormField>
          </>
        )}
        <FormField label={tx("الخطة", "Plan")}>
          <select value={form.plan} onChange={(event) => setForm({ ...form, plan: event.target.value })}>
            <option value="starter">Starter</option>
            <option value="growth">Growth</option>
            <option value="pro">Pro</option>
          </select>
        </FormField>
      </form>
    </Modal>
  );
}
