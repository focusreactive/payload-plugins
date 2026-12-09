import { SectionHeading } from "@/components/SectionHeading";
import { CardsGrid } from "./ui";
import type { ICardContent } from "./ui/types";
import {
  Activity,
  BarChart3,
  Bell,
  Calendar,
  ChartLine,
  Clock,
  Compass,
  FileText,
  Funnel,
  Gauge,
  GitBranch,
  Layers,
  LayoutGrid,
  Mail,
  Map,
  Mic,
  PenLine,
  Phone,
  Plug,
  Shield,
  Signpost,
  Sparkles,
  Target,
  TrendingUp,
  Users,
  Wand2,
  Workflow,
  Zap,
} from "lucide-react";
import React from "react";

import { resolveLocale } from "@/lib/utils/resolveLocale";
import { SectionContainer } from "@/components/shared";
import { prepareMediaProps } from "@/lib/adapters/prepareMediaProps";
import { prepareLinkProps } from "@/lib/adapters/prepareLinkProps";
import type { WithEditedRows } from "@/lib/visualEditing/editedRows";
import { rowAttrsOf } from "@/lib/visualEditing/editedRows";
import type { CardsGridBlock } from "@/payload-types";

import {
  HourglassIcon,
  LightbulbIcon,
  LightningIcon,
  MonitorIcon,
  NotificationBoxIcon,
  StarIcon,
} from "./cadenceIcons";
import { prepareCardsGridSettings } from "./gridSettings";
import type { CardIcon } from "./icons";

const ICON_MAP: Record<CardIcon, React.ReactElement> = {
  activity: <Activity size={32} strokeWidth={1.5} />,
  "bar-chart-3": <BarChart3 size={32} strokeWidth={1.5} />,
  bell: <Bell size={32} strokeWidth={1.5} />,
  calendar: <Calendar size={32} strokeWidth={1.5} />,
  clock: <Clock size={32} strokeWidth={1.5} />,
  compass: <Compass size={32} strokeWidth={1.5} />,
  "file-text": <FileText size={32} strokeWidth={1.5} />,
  gauge: <Gauge size={32} strokeWidth={1.5} />,
  "git-branch": <GitBranch size={32} strokeWidth={1.5} />,
  layers: <Layers size={32} strokeWidth={1.5} />,
  "layout-grid": <LayoutGrid size={32} strokeWidth={1.5} />,
  map: <Map size={32} strokeWidth={1.5} />,
  plug: <Plug size={32} strokeWidth={1.5} />,
  shield: <Shield size={32} strokeWidth={1.5} />,
  sparkles: <Sparkles size={32} strokeWidth={1.5} />,
  target: <Target size={32} strokeWidth={1.5} />,
  users: <Users size={32} strokeWidth={1.5} />,
  "wand-2": <Wand2 size={32} strokeWidth={1.5} />,
  workflow: <Workflow size={32} strokeWidth={1.5} />,
  zap: <Zap size={32} strokeWidth={1.5} />,
  star: <StarIcon />,
  hourglass: <HourglassIcon />,
  lightning: <LightningIcon />,
  lightbulb: <LightbulbIcon />,
  monitor: <MonitorIcon />,
  "notification-box": <NotificationBoxIcon />,
  mic: <Mic size={32} strokeWidth={1.5} />,
  "pen-line": <PenLine size={32} strokeWidth={1.5} />,
  signpost: <Signpost size={32} strokeWidth={1.5} />,
  "chart-line": <ChartLine size={32} strokeWidth={1.5} />,
  phone: <Phone size={32} strokeWidth={1.5} />,
  mail: <Mail size={32} strokeWidth={1.5} />,
  funnel: <Funnel size={32} strokeWidth={1.5} />,
  "trending-up": <TrendingUp size={32} strokeWidth={1.5} />,
};

export async function CardsGridBlockComponent({
  heading,
  items,
  section,
  id,
  editedRows,
  ...settings
}: WithEditedRows<CardsGridBlock>) {
  const locale = await resolveLocale();

  const cards: ICardContent[] = (items ?? []).map((item) => {
    const iconKey = item.icon as CardIcon | null | undefined;
    const icon = iconKey ? (ICON_MAP[iconKey] ?? null) : undefined;

    return {
      description: item.description ?? undefined,
      icon,
      image: prepareMediaProps(item.image ?? null),
      link: prepareLinkProps(item.link, locale),
      rowAttrs: rowAttrsOf(editedRows, "items", item.id),
      title: item.title,
    };
  });

  return (
    <SectionContainer sectionData={{ ...section, id }}>
      <SectionHeading {...heading} align="split" className="mb-sectionGap" />
      <CardsGrid items={cards} {...prepareCardsGridSettings(settings)} />
    </SectionContainer>
  );
}
