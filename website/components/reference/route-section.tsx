import {
  type AnswerReference,
  type BodyReference,
  isPlainError,
  type RouteReference,
} from "@/lib/reference/api-reference";

import { ErrorCodes, ScopeChip } from "./code-chips";
import { DescriptionText, inlineCodeClassName, InlineDescription } from "./description-text";
import { ExampleBlock } from "./example-block";
import { FieldList, ValueRules } from "./field-list";
import { FoldedPart } from "./folded-part";
import { LinkedHeading } from "./linked-heading";

const partHeadingClassName = "text-sm font-semibold";

function Body({ body, owner }: { body: BodyReference; owner: string }) {
  return (
    <>
      <p className="text-sm text-fd-muted-foreground">
        <code className={inlineCodeClassName}>{body.contentType}</code>
        {body.value.description !== null && (
          <>
            {" "}
            <InlineDescription text={body.value.description} />
          </>
        )}
      </p>
      <ValueRules value={body.value} />
      {body.value.fields.length > 0 && <FieldList fields={body.value.fields} />}
      {body.examples.map((example, index) => (
        <FoldedPart
          key={index}
          title={`Example${example.title === null ? "" : `: ${example.title}`}`}
        >
          <ExampleBlock text={example.text} label={`Example ${index + 1} of ${owner}`} />
        </FoldedPart>
      ))}
    </>
  );
}

function Answer({ answer, route }: { answer: AnswerReference; route: RouteReference }) {
  const owner = `the ${answer.status} answer to ${route.method} ${route.path}`;
  const isError = answer.errorCodes.length > 0;
  return (
    <li
      className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-2 px-4 py-3"
      data-testid="answer"
      data-status={answer.status}
    >
      <p className="text-sm leading-6 text-fd-muted-foreground">
        <span className="mr-2 font-mono font-semibold text-fd-foreground">{answer.status}</span>
        <InlineDescription text={answer.description} />
      </p>
      {isError && <ErrorCodes codes={answer.errorCodes} />}
      {answer.bodies.map((body) => (
        <FoldedPart
          key={body.contentType}
          title={isError ? "The error" : `The answer as ${body.contentType}`}
        >
          {isError && isPlainError(body.value) ? (
            body.examples.map((example, index) => (
              <ExampleBlock key={index} text={example.text} label={`Example of ${owner}`} />
            ))
          ) : (
            <Body body={body} owner={owner} />
          )}
        </FoldedPart>
      ))}
      {answer.headers.length > 0 && (
        <FoldedPart title="Headers">
          <FieldList fields={answer.headers} testId="answer-headers" />
        </FoldedPart>
      )}
    </li>
  );
}

/** One route: what to send, what comes back and an example (WS-08.2). */
export function RouteSection({ route }: { route: RouteReference }) {
  return (
    <section
      aria-labelledby={route.operationId}
      className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-5 border-t pt-8"
      data-testid="route"
    >
      <div className="grid gap-3">
        <LinkedHeading
          level="h3"
          id={route.operationId}
          className="text-xl font-semibold tracking-tight"
        >
          {route.summary}
        </LinkedHeading>
        <p className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <code className="font-mono text-sm [overflow-wrap:anywhere]">
            <span className="font-semibold text-(--tint)" data-testid="method">
              {route.method}
            </span>{" "}
            <span data-testid="path">{route.path}</span>
          </code>
          <ScopeChip scope={route.scope} />
        </p>
        {route.description !== null && <DescriptionText text={route.description} />}
      </div>
      <ExampleBlock
        text={route.curlExample}
        label={`Example request: ${route.method} ${route.path}`}
        copyLabel={`Copy the example: ${route.summary}`}
        testId="curl-example"
      />
      {route.parameters.length > 0 && (
        <div className="grid min-w-0 gap-2">
          <h4 className={partHeadingClassName}>Parameters</h4>
          <FieldList fields={route.parameters} testId="parameters" />
        </div>
      )}
      {route.requestBodies.length > 0 && (
        <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-2" data-testid="request">
          <h4 className={partHeadingClassName}>Request body</h4>
          {route.requestBodies.map((body) => (
            <Body
              key={body.contentType}
              body={body}
              owner={`the request ${route.method} ${route.path}`}
            />
          ))}
        </div>
      )}
      <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-2">
        <h4 className={partHeadingClassName}>Answers</h4>
        <ul className="grid min-w-0 divide-y rounded-xl border bg-fd-card">
          {route.answers.map((answer) => (
            <Answer key={answer.status} answer={answer} route={route} />
          ))}
        </ul>
      </div>
    </section>
  );
}
