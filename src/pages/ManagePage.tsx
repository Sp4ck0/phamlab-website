import { useQuery } from "convex/react";
import { api } from "@convex/api";
import { GatedPage } from "../components/layout/GatedPage";
import { PageLoading } from "../components/layout/PageLoading";
import { type TripRow, type BoardRow, type CodeRow, cellStyle } from "../components/manage/shared";
import { AddCodeForm } from "../components/manage/AddCodeForm";
import { WhoHasAccess } from "../components/manage/WhoHasAccess";
import { CodeTableRow } from "../components/manage/CodeTableRow";
import { GoogleFeatures } from "../components/manage/GoogleFeatures";

export function ManagePage() {
  return (
    <GatedPage check={api.management.checkManagementAccess} tab="/manage">
      {(code) => <ManagementConsole code={code} />}
    </GatedPage>
  );
}

function ManagementConsole({ code }: { code: string }) {
  const trips = useQuery(api.management.listTrips, { code }) as TripRow[] | undefined;
  const boards = useQuery(api.management.listBoards, { code }) as BoardRow[] | undefined;
  const codes = useQuery(api.management.listAccessCodes, { code }) as CodeRow[] | undefined;

  if (trips === undefined || boards === undefined || codes === undefined) {
    return <PageLoading />;
  }

  return (
    <div style={{ padding: "40px 0 0" }}>
      <h2 className="shead" style={{ marginTop: 0 }}>
        Manage access
      </h2>
      <p className="sdek">Create access codes and control which trips and boards each one unlocks.</p>

      <h2 className="section-title" style={{ marginTop: 32 }}>
        Existing codes
      </h2>
      <AddCodeForm code={code} existingCodes={codes.map((c) => c.code)} />

      {codes.length === 0 ? (
        <p className="sdek">No access codes yet.</p>
      ) : (
        <div style={{ overflowX: "auto", marginTop: 14 }}>
          <table style={{ borderCollapse: "collapse", fontSize: 14 }}>
            <thead>
              <tr>
                {["Name", "Code", "", "Status", ""].map((h, i) => (
                  <th key={i} scope="col" style={{ ...cellStyle, textAlign: "left", fontWeight: 500 }}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {codes.map((c) => (
                <CodeTableRow key={c._id} code={code} row={c} />
              ))}
            </tbody>
          </table>
        </div>
      )}

      <WhoHasAccess code={code} trips={trips} boards={boards} codes={codes} />

      <GoogleFeatures code={code} />
    </div>
  );
}
