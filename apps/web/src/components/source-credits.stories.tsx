import { SourceCredits } from "./source-credits";

export default { title: "Components / Source credits" };

/** A license and a work with its author, address and license (SRC-6, FEED-14, FEED-15). */
export const Full = () => (
  <div className="max-w-sm">
    <SourceCredits
      license="CC-BY-SA-4.0"
      credits={[
        {
          title: "OWASP Top 10:2021",
          author: "OWASP Foundation",
          url: "https://owasp.org/Top10/",
          license: "CC-BY-SA-4.0",
        },
      ]}
    />
  </div>
);

/** Only a license. */
export const LicenseOnly = () => (
  <div className="max-w-sm">
    <SourceCredits license="CC-BY-4.0" credits={null} />
  </div>
);

/** Several works: one without an address, one with only a title, one with a long title. */
export const SeveralWorks = () => (
  <div className="max-w-sm">
    <SourceCredits
      license={null}
      credits={[
        { title: "The Principles of Psychology", author: "William James", license: "CC0-1.0" },
        { title: "Lecture notes" },
        {
          title: "A rather long title of a work that has to wrap onto a second line on a phone",
          url: "https://example.com/work",
        },
      ]}
    />
  </div>
);
