import type { BeforeListTableServerProps, PayloadRequest } from "payload";

import { QUEUE_SORT } from "../constants";
import { viewerReq } from "../payload-compat";
import { savedViews } from "../saved-view";
import { kitText } from "../translations";
import { viewerList } from "../viewer-list";
import "./list.css";

type Chip = { key: string; label: string; count: number; href: string; active: boolean };

const ALL = "all";

const withSort = (href: string, sort: string) =>
  href.replace(/([?&]sort=)[^&]*/u, `$1${encodeURIComponent(sort)}`);

export const loadChips = async (
  req: PayloadRequest,
  {
    collection,
    presets,
    active,
    sort,
  }: { collection: string; presets: string[]; active?: string | number | null; sort?: string }
): Promise<Chip[]> => {
  const views = savedViews(req);
  // A stored QUEUE_SORT is the order a queue link left behind, not one the person picked.
  const linkTo = (href: string) => (sort && sort !== QUEUE_SORT ? withSort(href, sort) : href);

  const found = await Promise.all(presets.map((title) => views.find({ collection, title })));
  const current = await views.current({ collection, stored: active });

  const shared = await Promise.all(
    found.map(async (view): Promise<Chip | undefined> =>
      view
        ? {
            key: String(view.id),
            label: view.title,
            count: await view.list.count(),
            href: linkTo(view.list.href),
            active: current !== undefined && String(current) === String(view.id),
          }
        : undefined
    )
  );
  const all: Chip = {
    key: ALL,
    label: kitText(req.i18n.t, "listAll"),
    count: await viewerList(req, { collection }).count(),
    href: linkTo(views.clearHref(collection)),
    active: current === undefined,
  };
  return [...shared.filter((chip): chip is Chip => chip !== undefined), all];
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
      sort: listPreferences?.sort,
    });
  } catch (error) {
    payload.logger.error({
      err: error,
      msg: `admin-kit: saved views of ${collectionSlug} could not be counted`,
    });
    return null;
  }
  return (
    <nav aria-label={kitText(i18n.t, "listViews")} className="admin-kit-chips">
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
