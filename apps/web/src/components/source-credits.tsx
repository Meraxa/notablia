import type { FeedCredit } from "@notablia/feed";
// Only the link: the package's index brings Ajv, which the app's CSP doesn't allow (APP-9).
import { licenseUrl } from "@notablia/feed/license-url";
import { ExternalLink } from "@/components/external-link";
import { Text } from "@/components/text";
import { messages } from "@/messages/en";

type SourceCreditsProps = {
  /** An SPDX license identifier (FEED-14), or null. */
  license: string | null;
  /** The works the source is based on (FEED-15), or null. */
  credits: readonly FeedCredit[] | null;
};

/** A credit's key: what it says. Two identical credits would say the same anyway. */
function creditKey(work: FeedCredit): string {
  return [work.title, work.author ?? "", work.url ?? "", work.license ?? ""].join("\n");
}

/**
 * A source's license, linked to its SPDX page, and the works it is based on,
 * each with its title, linked to its address, and below it its author and
 * license (SRC-6). Shows nothing when the source names neither.
 */
export function SourceCredits({ license, credits }: SourceCreditsProps) {
  const m = messages.preview;
  const works = credits ?? [];
  if (!license && works.length === 0) return null;
  return (
    <div className="grid gap-3">
      {license && (
        <div className="flex flex-wrap items-center gap-x-1">
          <Text>{m.license}</Text>
          <ExternalLink href={licenseUrl(license)}>{license}</ExternalLink>
        </div>
      )}
      {works.length > 0 && (
        <div className="grid gap-1">
          <Text tone="muted" size="sm">
            {m.basedOn}
          </Text>
          <ul className="grid gap-2">
            {works.map((work) => (
              <li key={creditKey(work)} className="grid">
                {work.url ? (
                  <ExternalLink href={work.url}>{work.title}</ExternalLink>
                ) : (
                  <Text>{work.title}</Text>
                )}
                {(work.author || work.license) && (
                  <Text tone="muted" size="sm">
                    {m.credit(work.author, work.license)}
                  </Text>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
