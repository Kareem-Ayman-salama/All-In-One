import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { useAuth } from "./AuthContext";
import { organizationRepository } from "../services/organizationRepository";
import { isLearningMembership } from "../domain/organization";

const OrganizationContext = createContext(null);

function selectionKey(user) {
  return `ain-active-organization:${user?.id || user?.email || "anonymous"}`;
}

export function OrganizationProvider({ children }) {
  const { user } = useAuth();
  const [memberships, setMemberships] = useState([]);
  const [activeOrganizationId, setActiveOrganizationId] = useState(null);
  const [loading, setLoading] = useState(Boolean(user && user.role !== "super-admin"));

  useEffect(() => {
    let current = true;
    if (!user || user.role === "super-admin") {
      setMemberships([]);
      setActiveOrganizationId(null);
      setLoading(false);
      return () => { current = false; };
    }
    setLoading(true);
    organizationRepository.listMemberships(user)
      .then((items) => {
        if (!current) return;
        const safeItems = Array.isArray(items) ? items : [];
        setMemberships(safeItems);
        const saved = window.localStorage.getItem(selectionKey(user));
        const validSaved = safeItems.some((item) => item.organizationId === saved);
        const firstLearningMembership = safeItems.find((item) => isLearningMembership(item.role));
        // End users get a unified learning view across every active membership.
        // We still keep a primary organization for scoped API actions, but we do
        // not force students through an organization picker on every sign-in.
        const shouldUseUnifiedView = safeItems.some((item) => isLearningMembership(item.role));
        setActiveOrganizationId(
          validSaved
            ? saved
            : (safeItems.length === 1 || shouldUseUnifiedView)
              ? firstLearningMembership?.organizationId || safeItems[0]?.organizationId || null
              : null
        );
        setLoading(false);
      })
      .catch(() => {
        if (!current) return;
        setMemberships([]);
        setActiveOrganizationId(null);
        setLoading(false);
      });
    return () => { current = false; };
  }, [user]);

  const activeMembership = memberships.find((item) => item.organizationId === activeOrganizationId) || null;
  const activeOrganization = activeMembership?.organization || null;

  const selectOrganization = useCallback((organizationId) => {
    const membership = memberships.find((item) => item.organizationId === organizationId && item.status === "active");
    if (!membership) return null;
    window.localStorage.setItem(selectionKey(user), organizationId);
    setActiveOrganizationId(organizationId);
    return membership;
  }, [memberships, user]);

  const value = useMemo(() => ({
    loading,
    memberships,
    activeMembership,
    activeOrganization,
    selectOrganization,
    clearOrganization() {
      window.localStorage.removeItem(selectionKey(user));
      setActiveOrganizationId(null);
    },
    can(permission) {
      if (user?.role === "super-admin") return true;
      return Array.isArray(activeMembership?.permissions) && Boolean(activeMembership?.permissions.includes(permission));
    },
    hasOrganizationRole(role) {
      return activeMembership?.role === role;
    },
    hasPlatformRole(role) {
      return user?.role === role;
    },
    isModuleEnabled(module) {
      return Array.isArray(activeMembership?.modules) && Boolean(activeMembership?.modules.includes(module));
    },
    isFeatureAvailable(feature) {
      return Array.isArray(activeMembership?.modules) && Boolean(activeMembership?.modules.includes(feature));
    },
    getPlanLimit(limit) {
      return activeMembership?.limits?.[limit] ?? null;
    }
  }), [activeMembership, activeOrganization, loading, memberships, selectOrganization, user]);

  return <OrganizationContext.Provider value={value}>{children}</OrganizationContext.Provider>;
}

export function useOrganization() {
  const value = useContext(OrganizationContext);
  if (!value) throw new Error("useOrganization must be used inside OrganizationProvider");
  return value;
}
