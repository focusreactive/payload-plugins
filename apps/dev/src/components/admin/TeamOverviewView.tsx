import { countAsViewer } from "@focus-reactive/payload-plugin-admin-kit";
import { BarChart } from "@focus-reactive/payload-plugin-admin-kit/ui";
import { Gutter } from "@payloadcms/ui";
import type { AdminViewServerProps } from "payload";

import { ROLES } from "../../collections/Users";

export const TeamOverviewView = async ({ initPageResult }: AdminViewServerProps) => {
  const { req } = initPageResult;
  const data = await Promise.all(
    ROLES.map(async (role) => ({
      label: role,
      value: await countAsViewer(req, {
        collection: "users",
        where:
          role === "admin"
            ? { or: [{ role: { equals: "admin" } }, { role: { exists: false } }] }
            : { role: { equals: role } },
      }),
    }))
  );
  return (
    <Gutter>
      <h1>Team overview</h1>
      <BarChart data={data} labelHeading="Role" title="Users per role" valueHeading="Users" />
    </Gutter>
  );
};
