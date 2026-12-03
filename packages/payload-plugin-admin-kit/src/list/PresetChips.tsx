import type { BeforeListTableServerProps, PayloadRequest } from "payload";
import { formatAdminURL } from "payload/shared";

import { NAMESPACE } from "../constants.js";
import { countAsViewer, findAsViewer, PRESETS, queueHref, resolveQueue } from "../data.js";
import { viewerReq } from "../payload-compat.js";
import type { ListKey } from "./translations.js";
import "./list.css";

export type Chip = { key: string; label: string; count: number; href: string; active: boolean };

const ALL = "all";

const isSet = (active: string | number | null | undefined): active is string | number =>
  active !== undefined && active !== null && active !== "";

const stillReads = async (req: PayloadRequest, active: string | number): Promise<boolean> => {
  const { docs } = await findAsViewer(req, {
    collection: PRESETS,
    where: { id: { equals: active } },
    limit: 1,
    depth: 0,
  });
  return docs.length > 0;
};

export const loadChips = async (
  req: PayloadRequest,
  {
    collection,
    presets,
    active,
  }: { collection: string; presets: string[]; active?: string | number | null }
): Promise<Chip[]> => {
  const adminRoute = req.payload.config.routes.admin;
  const shared = await Promise.all(
    presets.map(async (preset): Promise<Chip | undefined> => {
      const resolved = await resolveQueue(req, { collection, preset });
      if (!resolved) {
        return undefined;
      }
      return {
        key: String(resolved.presetId),
        label: preset,
        count: await countAsViewer(req, { collection, where: resolved.where }),
        href: queueHref(adminRoute, collection, resolved.presetId),
        active: isSet(active) && String(active) === String(resolved.presetId),
      };
    })
  );
  const chips = shared.filter((chip): chip is Chip => chip !== undefined);
  // Payload applies no preset when the stored one fails to read, so the list shows every row.
  const applied =
    isSet(active) && !chips.some((chip) => chip.active) && !(await stillReads(req, active))
      ? undefined
      : active;
  const all: Chip = {
    key: ALL,
    label: req.i18n.t(`${NAMESPACE}:${"listAll" satisfies ListKey}` as never),
    count: await countAsViewer(req, { collection }),
    href: `${formatAdminURL({ adminRoute, path: `/collections/${collection}` })}?preset=`,
    active: !isSet(applied),
  };
  return [...chips, all];
};

type Props = BeforeListTableServerProps & { presets?: string[] };

export const PresetChips = async ({
  collectionSlug,
  i18n,
  listPreferences,
  locale,
  payload,
  presets = [],
  user,
}: Props) => {
  if (!user || presets.length === 0) {
    return null;
  }
  const req = await viewerReq({ payload, user, locale: locale?.code });
  let chips: Chip[];
  try {
    chips = await loadChips(req, {
      collection: collectionSlug,
      presets,
      active: listPreferences?.preset,
    });
  } catch (error) {
    payload.logger.error({
      err: error,
      msg: `admin-kit: saved views of ${collectionSlug} could not be counted`,
    });
    return null;
  }
  return (
    <nav
      aria-label={i18n.t(`${NAMESPACE}:${"listViews" satisfies ListKey}` as never)}
      className="admin-kit-chips"
    >
      {chips.map((chip) => (
        <a
          aria-current={chip.active ? "true" : undefined}
          className="admin-kit-chips__chip"
          href={chip.href}
          key={chip.key}
        >
          {chip.label}
          <span className="admin-kit-chips__count">{chip.count}</span>
        </a>
      ))}
    </nav>
  );
};
