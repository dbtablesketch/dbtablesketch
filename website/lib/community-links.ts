/** The project's GitHub and feedback links, shared by the header, the docs sidebar and the footer. */
export const repositoryUrl = "https://github.com/dbtablesketch/dbtablesketch";
export const bugReportUrl = `${repositoryUrl}/issues/new?template=bug_report.yml`;
export const featureRequestUrl = `${repositoryUrl}/issues/new?template=feature_request.yml`;
export const discussionsUrl = `${repositoryUrl}/discussions`;
export const securityReportUrl = `${repositoryUrl}/security/advisories/new`;
/** Where somebody reaches the maintainer about sponsoring, until there is a page to do it (D43). */
export const maintainerLinkedInUrl = "https://www.linkedin.com/in/shibbirweb/";

/** An `https:` address, or null for anything else, such as a variable that is empty or `not-set`. */
export function supportAddressOf(value: string | undefined): string | null {
  return value !== undefined && /^https:\/\/\S+$/.test(value) ? value : null;
}

/**
 * Where somebody can support the project with money, from the repository's variable SUPPORT_ADDRESS
 * (website.yml). Null without one, and then /sponsor/ leads to the maintainer on LinkedIn.
 */
export const supportAddress = supportAddressOf(process.env.NEXT_PUBLIC_SUPPORT_ADDRESS);
