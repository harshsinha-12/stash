import {
  FileText,
  FolderGit2,
  Globe,
  GraduationCap,
  Headphones,
  Link2,
  MessageSquareText,
  Newspaper,
  Play,
  ScrollText,
  Sparkles,
  Wrench,
  type LucideIcon,
} from "lucide-react";

import { CONTENT_TYPE_LABELS, type ContentType } from "@/lib/capture/types";
import type { Tone } from "@/lib/tones";

/** Icon and pastel tone for each content type; `null` tone is neutral. */
export const TYPE_META: Record<
  ContentType,
  { label: string; icon: LucideIcon; tone: Tone | null }
> = {
  article: { label: CONTENT_TYPE_LABELS.article, icon: FileText, tone: "lilac" },
  course: { label: CONTENT_TYPE_LABELS.course, icon: GraduationCap, tone: "mint" },
  paper: { label: CONTENT_TYPE_LABELS.paper, icon: ScrollText, tone: "sky" },
  video: { label: CONTENT_TYPE_LABELS.video, icon: Play, tone: "peach" },
  podcast: { label: CONTENT_TYPE_LABELS.podcast, icon: Headphones, tone: "peach" },
  repository: { label: CONTENT_TYPE_LABELS.repository, icon: FolderGit2, tone: "sky" },
  tool: { label: CONTENT_TYPE_LABELS.tool, icon: Wrench, tone: "mint" },
  website: { label: CONTENT_TYPE_LABELS.website, icon: Globe, tone: null },
  social_post: { label: CONTENT_TYPE_LABELS.social_post, icon: MessageSquareText, tone: "sky" },
  social_article: { label: CONTENT_TYPE_LABELS.social_article, icon: Newspaper, tone: "lilac" },
  inspiration: { label: CONTENT_TYPE_LABELS.inspiration, icon: Sparkles, tone: "peach" },
  other: { label: CONTENT_TYPE_LABELS.other, icon: Link2, tone: null },
};
