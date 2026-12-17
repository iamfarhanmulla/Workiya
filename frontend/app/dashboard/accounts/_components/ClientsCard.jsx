"use client";

import { tabPanelProps } from "@/components/Tabs";
import AccountResults from "./AccountResults";
import AccountsToolbar from "./AccountsToolbar";
import ClientFilters from "./ClientFilters";
import ClientTabs, { CLIENT_TABS_ID } from "./ClientTabs";
import { typeLook } from "./clientTypeLook";

function CardHead({ terms, canManage, children }) {
  const sub = canManage
    ? `Locations and who covers each ${terms.singular.toLowerCase()}`
    : `${terms.plural} assigned to you`;
  return (
    <div className="wk-card-hd">
      <div>
        <h2 className="wk-card-title">{`${terms.singular} list`}</h2>
        <p className="wk-card-sub">{sub}</p>
      </div>
      {children}
    </div>
  );
}

// The list card (prototype #ca-clients): search and layout in the header, one tab per client
// type with its count, the type's filters, then the grid or table and the pager.
// page: useAccountsPage(); counts: clients per type id (useTypeCounts).
export default function ClientsCard({
  page, view, setView, canManage, typeFields, counts,
}) {
  const { terms, list, clientType } = page;
  const { types, type } = clientType;
  const hasTypes = types.length > 0;
  const selectType = (id) => {
    clientType.setChosen(id);
    list.setFilter("categoryId", "");
  };
  const panel = hasTypes ? tabPanelProps(CLIENT_TABS_ID, type?.id) : {};
  return (
    <section className="wk-card wk-results wk-field-list" aria-label={terms.plural}>
      <CardHead terms={terms} canManage={canManage}>
        <AccountsToolbar plural={terms.plural} list={list} view={view} onView={setView} />
      </CardHead>
      {hasTypes && (
        <ClientTabs types={types} selectedId={type?.id} counts={counts} onSelect={selectType} />
      )}
      <div {...panel}>
        {typeFields && (
          <ClientFilters
            list={list}
            categories={type?.categories ?? []}
            territory={clientType.setup.features.territory}
          />
        )}
        <AccountResults
          list={list}
          view={view}
          terms={terms}
          look={typeLook(types, type)}
          canManage={canManage}
          handlers={page.handlers}
          typeFields={typeFields}
        />
      </div>
    </section>
  );
}
