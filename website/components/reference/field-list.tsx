import type { FieldReference, ValueReference } from "@/lib/reference/schema-fields";

import { inlineCodeClassName, InlineDescription } from "./description-text";

/** The id of an object's section on `/api/`. */
export function objectSectionId(objectName: string): string {
  return `object-${objectName}`;
}

/** The kind of a value, with a link where an object of the page says more. */
function TypeText({ value }: { value: ValueReference }) {
  if (value.objectName === null) {
    return value.typeText;
  }
  const [before = "", after = ""] = value.typeText.split(value.objectName);
  return (
    <>
      {before}
      <a
        className="text-blueprint underline underline-offset-4"
        href={`#${objectSectionId(value.objectName)}`}
      >
        {value.objectName}
      </a>
      {after}
    </>
  );
}

/** What a value can be: the values it is one of and the rules it follows. */
export function ValueRules({ value }: { value: ValueReference }) {
  if (value.allowedValues.length === 0 && value.rules.length === 0) {
    return null;
  }
  return (
    <p className="text-xs leading-6 text-fd-muted-foreground">
      {value.allowedValues.length > 0 && (
        <>
          {value.allowedValues.length === 1 ? "Only" : "One of"}{" "}
          {value.allowedValues.map((allowedValue, index) => (
            <span key={allowedValue}>
              {index > 0 && ", "}
              <code className={inlineCodeClassName}>{allowedValue}</code>
            </span>
          ))}
          .{" "}
        </>
      )}
      {value.rules.length > 0 && <>Rules: {value.rules.join(", ")}.</>}
    </p>
  );
}

export type ListedField = FieldReference & { place?: string };

/** Fields, parameters, headers or arguments, each with what is in it below it. */
export function FieldList({ fields, testId }: { fields: ListedField[]; testId?: string }) {
  return (
    <dl className="grid min-w-0 divide-y rounded-xl border bg-fd-card" data-testid={testId}>
      {fields.map((field) => (
        <div
          key={`${field.place ?? ""} ${field.name ?? ""}`}
          className="grid min-w-0 gap-1 px-4 py-3"
          data-field={field.name ?? "*"}
        >
          <dt className="flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-1 text-sm text-fd-foreground">
            {field.name === null ? (
              <span className="font-semibold">Any other name</span>
            ) : (
              <code className="font-mono font-semibold [overflow-wrap:anywhere]">{field.name}</code>
            )}
            <span className="text-xs text-fd-muted-foreground">
              <TypeText value={field} />
              {field.place !== undefined && `, in the ${field.place}`}
            </span>
            {field.isRequired && (
              <span className="text-xs font-semibold text-fd-foreground">required</span>
            )}
          </dt>
          <dd className="grid min-w-0 gap-2 text-sm leading-6 text-fd-muted-foreground">
            {field.description !== null && (
              <p>
                <InlineDescription text={field.description} />
              </p>
            )}
            <ValueRules value={field} />
            {field.fields.length > 0 && <FieldList fields={field.fields} />}
          </dd>
        </div>
      ))}
    </dl>
  );
}
