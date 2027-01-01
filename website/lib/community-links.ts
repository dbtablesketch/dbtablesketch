/** The project's GitHub and feedback links, shared by the header, the docs sidebar and the footer. */
export const repositoryUrl = "https://github.com/dbtablesketch/dbtablesketch";
export const bugReportUrl = `${repositoryUrl}/issues/new?template=bug_report.yml`;
export const featureRequestUrl = `${repositoryUrl}/issues/new?template=feature_request.yml`;
export const discussionsUrl = `${repositoryUrl}/discussions`;
export const securityReportUrl = `${repositoryUrl}/security/advisories/new`;

/** An `https:` address, or null for anything else, such as a variable that is empty or `not-set`. */
export function supportAddressOf(value: string | undefined): string | null {
  return value !== undefined && /^https:\/\/\S+$/.test(value) ? value : null;
}

/**
 * Where somebody can support the project with money, from the repository's variable SUPPORT_ADDRESS
 * (website.yml). Null without one, and then /sponsor/ says that sponsoring is not open yet.
 */
export const supportAddress = supportAddressOf(process.env.NEXT_PUBLIC_SUPPORT_ADDRESS);
