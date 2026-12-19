"use client";

import { useCurrentUser } from "@/hooks/useCurrentUser";
import { useTerminology } from "@/hooks/useTerminology";
import { useHasModule } from "@/hooks/useHasModule";
import PageHeader from "@/components/PageHeader";
import { EmptyState } from "@/components/DataStates";
import { SETTINGS_ROLES } from "@/components/navConfig";
import { tourWords } from "@/lib/tourPrograms";
import FieldsAndLabels from "./_components/FieldsAndLabels";
import SettingsNav, { settingsSections } from "./_components/SettingsNav";

const CRUMBS = [{ label: "Company" }, { label: "Settings" }];

// Company settings for admins: the left menu, then one card per section.
export default function SettingsPage() {
  const user = useCurrentUser();
  const { t } = useTerminology();
  const hasModule = useHasModule();
  const canEdit = SETTINGS_ROLES.includes(user?.roleCode);
  const activity = t("activity.singular");
  const sections = settingsSections(activity, {
    isSuper: user?.roleCode === "SUPER_ADMIN",
    hasCode: Boolean(user?.companyCode),
    dayRules: hasModule("DAILY_REPORTS"),
    tourRules: hasModule("TOUR_PROGRAMS"),
    tourLabel: tourWords(t).plural,
    changesLabel: `${t("account.singular")} changes`,
    locationsLabel: `${t("account.singular")} locations`,
  });

  return (
    <div className="wk-app">
      <div className="wk-main">
        <PageHeader
          title="Company settings"
          sub={`Labels, custom fields and ${activity.toLowerCase()} types for your company`}
          crumbs={CRUMBS}
        />
        {canEdit && (
          <div className="wk-po-settings">
            <SettingsNav sections={sections} />
            <div className="wk-settings-body"><FieldsAndLabels /></div>
          </div>
        )}
        {user && !canEdit && (
          <section className="wk-card">
            <EmptyState
              icon="lock"
              title="Company settings are managed by your admin"
              text="Ask an admin if a label, field or type needs to change."
            />
          </section>
        )}
      </div>
    </div>
  );
}
