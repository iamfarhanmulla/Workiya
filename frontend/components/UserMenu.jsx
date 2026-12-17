"use client";

import { useCallback, useState } from "react";
import { useRouter } from "next/navigation";
import { useDispatch, useSelector } from "react-redux";
import { logoutUser, selectUser } from "@/store/authSlice";
import { getDisplayName, getInitials } from "@/hooks/useCurrentUser";
import Dropdown from "@/components/Dropdown";
import Icon from "@/components/Icon";

function UserMenuPanel({
  name, user, logoutError, onLogout,
}) {
  return (
    <>
      <div className="wk-menu-head">
        <div className="wk-menu-head-title">{name}</div>
        <div className="wk-menu-head-sub">
          {[user?.roleName, user?.email].filter(Boolean).join(" · ")}
        </div>
      </div>
      {logoutError && (
        <p className="wk-error-text" role="alert" style={{ padding: "4px 10px" }}>
          {logoutError}
        </p>
      )}
      <button type="button" className="wk-menu-item wk-menu-item--danger" onClick={onLogout}>
        <Icon name="logout" />
        Sign out
      </button>
    </>
  );
}

export default function UserMenu() {
  const router = useRouter();
  const dispatch = useDispatch();
  const user = useSelector(selectUser);
  const [logoutError, setLogoutError] = useState("");
  const name = getDisplayName(user);
  const role = user?.roleName ? `, ${user.roleName}` : "";

  // If the API never revoked the session, the cookies are still set and the proxy would
  // bounce /login back to the dashboard, so stay here and say so instead.
  const handleLogout = useCallback(async () => {
    setLogoutError("");
    const result = await dispatch(logoutUser());
    if (logoutUser.rejected.match(result)) {
      setLogoutError("Could not sign out. Check your connection and try again.");
      return;
    }
    router.push("/login");
  }, [dispatch, router]);

  return (
    <Dropdown
      align="end"
      triggerClassName="wk-who"
      triggerLabel={`Account menu: ${name}${role}`}
      triggerContent={(
        <>
          <span className="wk-avatar wk-avatar--sm" aria-hidden="true">{getInitials(user)}</span>
          <span className="wk-who-text" aria-hidden="true">
            <b>{name}</b>
            <small>{user?.roleName}</small>
          </span>
          <Icon name="expand_more" size={16} />
        </>
      )}
    >
      {() => (
        <UserMenuPanel name={name} user={user} logoutError={logoutError} onLogout={handleLogout} />
      )}
    </Dropdown>
  );
}
