import { tokenVariable } from "@dbtablesketch/core-protocol/agent-setup-texts";

import type { ApiReference } from "@/lib/reference/api-reference";

import { DescriptionText, inlineCodeClassName, InlineDescription } from "./description-text";
import { FieldList, objectSectionId, ValueRules } from "./field-list";
import { LinkedHeading } from "./linked-heading";
import { ReferenceContents, ReferenceGroup, ReferenceHeader } from "./reference-header";
import { RouteSection } from "./route-section";

/** `/api/`: everything the shown release's API can do (WS-08.2). */
export function ApiReferencePage({
  reference,
  version,
}: {
  reference: ApiReference;
  version: string;
}) {
  return (
    <>
      <ReferenceHeader title="REST API" version={version} subject="API">
        {reference.summary !== null && (
          <p>
            <InlineDescription text={reference.summary} />
          </p>
        )}
      </ReferenceHeader>
      <ReferenceGroup headingId="using-the-api" title="Using the API">
        <p className="max-w-3xl leading-7 text-fd-muted-foreground">
          Make a token on your server&apos;s page{" "}
          <code className={inlineCodeClassName}>/settings/tokens</code>. The examples take it from
          the environment variable <code className={inlineCodeClassName}>{tokenVariable}</code>.
        </p>
        {reference.tokenDescription !== null && (
          <DescriptionText text={reference.tokenDescription} />
        )}
        {reference.description !== null && <DescriptionText text={reference.description} />}
      </ReferenceGroup>
      <ReferenceGroup headingId="routes" title="Routes">
        <ReferenceContents
          label="Routes"
          entries={reference.routes.map((route) => ({
            sectionId: route.operationId,
            name: `${route.method} ${route.path}`,
            summary: route.summary,
          }))}
        />
        {reference.routes.map((route) => (
          <RouteSection key={route.operationId} route={route} />
        ))}
      </ReferenceGroup>
      {reference.objects.length > 0 && (
        <ReferenceGroup headingId="objects" title="Objects">
          {reference.objects.map(({ name, value }) => (
            <section
              key={name}
              aria-labelledby={objectSectionId(name)}
              className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-3"
              data-testid="object"
            >
              <LinkedHeading
                level="h3"
                id={objectSectionId(name)}
                className="font-mono text-lg font-semibold"
              >
                {name}
              </LinkedHeading>
              {value.description !== null && <DescriptionText text={value.description} />}
              <ValueRules value={value} />
              {value.fields.length > 0 && <FieldList fields={value.fields} />}
            </section>
          ))}
        </ReferenceGroup>
      )}
    </>
  );
}
