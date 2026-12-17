"use client";

import Link from "next/link";
import Icon from "@/components/Icon";
import PersonCell, { ActiveState } from "@/components/PersonCell";
import InviteStatusPill from "@/components/invites/InviteStatusPill";
import { ListBody } from "@/components/DataStates";
import Paged from "@/components/Paged";
import useRecordList from "@/hooks/useRecordList";
import { lastSeenLabel } from "@/lib/platform";
import RolePill from "@/app/dashboard/users/_components/RolePill";

const nameOf = (u) => u.DisplayName
  || [u.FirstName, u.LastName].filter(Boolean).join(" ") || u.Email;

function PeopleTable({ rows }) {
  return (
    <div className="wk-table-wrap">
      <table className="wk-table">
        <thead>
          <tr>
            <th scope="col">Person</th>
            <th scope="col">Role</th>
            <th scope="col">Reports to</th>
            <th scope="col">Last sign-in</th>
            <th scope="col">Status</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((u) => (
            <tr key={u.Id}>
              <td><PersonCell name={nameOf(u)} sub={u.Email} /></td>
              <td><RolePill user={u} /></td>
              <td className="wk-muted">{u.ManagerName?.trim() || "—"}</td>
              <td className="wk-muted">{lastSeenLabel(u.LastLoginAt)}</td>
              <td>
                {u.InviteStatus
                  ? <InviteStatusPill row={u} />
                  : <ActiveState isActive={u.IsActive} />}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// Everyone in the company. Adding and editing happen on the Users page.
export default function PeopleTab({ companyId }) {
  const users = useRecordList("/users");
  const mine = users.items.filter((u) => u.CompanyId === companyId);
  return (
    <section className="wk-card wk-results" aria-labelledby="company-people-title">
      <div className="wk-card-hd">
        <div>
          <h2 className="wk-card-title" id="company-people-title">People</h2>
          <p className="wk-card-sub">Everyone who can sign in to this company</p>
        </div>
        <Link href="/dashboard/users" className="wk-btn wk-btn--secondary wk-btn--sm">
          <Icon name="manage_accounts" size={16} />
          Manage on the Users page
        </Link>
      </div>
      <ListBody
        list={users}
        plural="people"
        shown={mine.length}
        emptyTitle="Nobody yet"
        emptyText="Invite the Company Admin first; they add their team."
      >
        <Paged items={mine}>
          {(rows) => <PeopleTable rows={rows} />}
        </Paged>
      </ListBody>
    </section>
  );
}
