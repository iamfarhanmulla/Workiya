// Renders the dashboard shell (ThemeProvider + AppShell) with a signed-in person, for the
// shell tests. Mock next/navigation and @/lib/apiClient in the test file before using it.
import { configureStore } from "@reduxjs/toolkit";
// eslint-disable-next-line import-x/no-extraneous-dependencies -- test-only helper, never bundled
import { render } from "@testing-library/react";
import { Provider } from "react-redux";
import authReducer, { setUser } from "@/store/authSlice";
import settingsReducer from "@/store/settingsSlice";
import { ThemeProvider } from "@/components/ThemeProvider";
import AppShell from "@/components/shell/AppShell";

export const LABELS = {
  "account.plural": "Doctors", "activity.plural": "Visits", "activity.singular": "Visit",
};

export function makeUser(roleCode, extra = {}) {
  return {
    id: 1, firstName: "Asha", lastName: "Rao", roleName: "Admin", roleCode, ...extra,
  };
}

export default function renderShell(roleCode, extra = {}) {
  const store = configureStore({ reducer: { auth: authReducer, settings: settingsReducer } });
  store.dispatch(setUser(makeUser(roleCode, extra)));
  const view = render(
    <Provider store={store}>
      <ThemeProvider>
        <AppShell><p>Page body</p></AppShell>
      </ThemeProvider>
    </Provider>,
  );
  return { store, ...view };
}
