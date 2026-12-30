import {
  poweredByStreamlyLinkClassName,
  STREAMLY_POWERED_BY_URL,
} from "@/lib/powered-by-streamly";
import { cn } from "@/lib/utils";

type Props = {
  className?: string;
};

/** Crawlable backlink for forks and self-hosted installs (SSR — plain anchor, no JS). */
export function PoweredByStreamlyLink({ className }: Props) {
  return (
    <a
      href={STREAMLY_POWERED_BY_URL}
      target="_blank"
      rel="noopener"
      className={cn(poweredByStreamlyLinkClassName, className)}
    >
      Powered by Streamly
    </a>
  );
}