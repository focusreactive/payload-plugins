import { viewerList } from "@focus-reactive/payload-plugin-admin-kit";
import { SegmentedBar } from "@focus-reactive/payload-plugin-admin-kit/ui";
import { Gutter } from "@payloadcms/ui";
import type { AdminViewServerProps } from "payload";

import { ROLES } from "../../collections/Users";

export const TeamOverviewView = async ({ initPageResult }: AdminViewServerProps) => {
  const { req } = initPageResult;
  const data = await Promise.all(
    ROLES.map(async (role) => ({
      key: role,
      label: role,
      value: await viewerList(req, {
        collection: "users",
        where:
          role === "admin"
            ? { or: [{ role: { equals: "admin" } }, { role: { exists: false } }] }
            : { role: { equals: role } },
      }).count(),
    }))
  );
  return (
    <Gutter>
      <h1>Team overview</h1>
      <SegmentedBar
        locale={req.i18n.language}
        model={{ total: data.reduce((sum, row) => sum + row.value, 0), groups: data }}
        title="Users per role"
      />
    </Gutter>
  );
};
