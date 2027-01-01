import {
  CheckIcon,
  ClipboardPasteIcon,
  CodeIcon,
  MinusIcon,
  MousePointer2Icon,
  SquareMousePointerIcon,
} from "lucide-react";
import Link from "next/link";

import { buttonClassName } from "@/components/control-styles";
import { ArrowLinkButton } from "@/components/landing/arrow-link-button";
import { DbmlLine } from "@/components/landing/dbml-line";
import { DocsLinks } from "@/components/landing/docs-links";
import { QuestionList } from "@/components/landing/question-list";
import { SectionHeading } from "@/components/landing/section-heading";
import { SqlLine } from "@/components/landing/sql-line";
import { type TableColor, tintStyle } from "@/components/landing/table-tint";
import { PanelTitle } from "@/components/panel-title";
import { appUrl, basePath } from "@/lib/layout.shared";
import { appPageLink, exampleLink } from "@/lib/search-pages/example-link";
import {
  type SearchPage,
  searchPageById,
  type SearchPageExample,
} from "@/lib/search-pages/search-pages";

import { ExampleDiagram } from "./example-diagram";

const sectionClassName = "mx-auto w-full max-w-6xl scroll-mt-20 px-4 py-10 sm:py-14";

/** What the page is about, and the two ways to start: with its example, or with one's own schema. */
function SearchPageIntro({ searchPage }: { searchPage: SearchPage }) {
  return (
    <header className="mx-auto flex w-full max-w-6xl flex-col items-start gap-6 px-4 pt-10 pb-8 sm:pt-16 sm:pb-10">
      <nav aria-label="Breadcrumb" className="font-mono text-sm text-fd-muted-foreground">
        <ol className="flex flex-wrap gap-x-2">
          <li>
            <Link href="/" className="underline-offset-4 hover:text-fd-foreground hover:underline">
              DBTableSketch
            </Link>
          </li>
          <li aria-hidden="true">/</li>
          <li aria-current="page">{searchPage.name}</li>
        </ol>
      </nav>
      <h1 className="max-w-4xl text-4xl leading-[1.05] font-bold tracking-tight text-balance sm:text-5xl">
        {searchPage.heading}
      </h1>
      <p className="max-w-2xl text-lg text-fd-muted-foreground">{searchPage.intro}</p>
      <div className="flex w-full flex-wrap items-center gap-3 max-sm:*:w-full">
        <a
          href={exampleLink(appUrl, searchPage.example)}
          className={buttonClassName("primary", "large")}
        >
          <MousePointer2Icon aria-hidden="true" className="size-4" />
          Open the example
        </a>
        <a
          href={appPageLink(appUrl, searchPage.ownStart.appPage)}
          className={buttonClassName("secondary", "large")}
        >
          <ClipboardPasteIcon aria-hidden="true" className="size-4" />
          {searchPage.ownStart.label}
        </a>
      </div>
      <p className="flex flex-wrap gap-x-2 gap-y-1 font-mono text-xs text-fd-muted-foreground *:whitespace-nowrap">
        <span>runs in your browser ·</span>
        <span>no account needed ·</span>
        <span>free and open source</span>
      </p>
    </header>
  );
}

/** The example's text as an editor shows it; a long line goes on further in. */
function ExampleText({ format, text }: Pick<SearchPageExample, "format" | "text">) {
  return (
    <pre className="min-w-0 px-4 py-5 font-mono text-[11px] leading-5 whitespace-pre-wrap sm:px-5 sm:text-[13px]">
      <code>
        {text.split("\n").map((line, index) => (
          <span key={index} className="block min-h-[1lh] pl-[6ch] -indent-[6ch] wrap-anywhere">
            {format === "ddl" ? <SqlLine text={line} /> : <DbmlLine text={line} />}
            {"\n"}
          </span>
        ))}
      </code>
    </pre>
  );
}

function ExampleSection({ example }: { example: SearchPageExample }) {
  return (
    <section id="example" aria-labelledby="example-heading" className={sectionClassName}>
      <SectionHeading
        headingId="example-heading"
        query="SELECT * FROM example;"
        title={example.title}
        description={example.description}
      />
      <div className="mt-8 grid overflow-hidden rounded-2xl border bg-fd-card shadow-lg lg:grid-cols-2">
        <figure
          className="flex min-w-0 flex-col border-b bg-fd-background lg:border-r lg:border-b-0"
          style={tintStyle("teal")}
        >
          <PanelTitle Icon={CodeIcon} title={example.fileName} />
          <ExampleText format={example.format} text={example.text} />
        </figure>
        <figure
          className="flex min-w-0 flex-col bg-fd-background"
          style={tintStyle("blue")}
          data-example-diagram
        >
          <PanelTitle Icon={SquareMousePointerIcon} title="On the canvas" />
          <ExampleDiagram {...example} />
        </figure>
      </div>
      {example.importLog?.map((message) => (
        <p
          key={message}
          className="mt-4 max-w-3xl text-sm text-fd-muted-foreground"
          data-import-log
        >
          When you open the example, the app tells you what it changed:{" "}
          <span className="font-mono text-fd-foreground wrap-anywhere">{message}</span>
        </p>
      ))}
    </section>
  );
}

function StepsSection({ steps: { title, description, steps } }: Pick<SearchPage, "steps">) {
  return (
    <section id="steps" aria-labelledby="steps-heading" className={sectionClassName}>
      <SectionHeading
        headingId="steps-heading"
        query="SELECT step FROM guide ORDER BY position;"
        title={title}
        description={description}
      />
      <ol className="mt-8 grid gap-4 lg:grid-cols-3" style={tintStyle("blue")}>
        {steps.map((step, index) => (
          <li key={step.title} className="min-w-0 rounded-2xl border bg-fd-card p-5 shadow-sm">
            <span
              aria-hidden="true"
              className="flex size-9 items-center justify-center rounded-lg bg-(--tint)/10 font-mono text-sm font-semibold text-(--tint)"
            >
              {index + 1}
            </span>
            <h3 className="mt-4 font-display text-lg font-semibold">{step.title}</h3>
            <p className="mt-2 text-sm text-fd-muted-foreground sm:text-base">{step.description}</p>
            {step.commands !== undefined && (
              <ul className="mt-4 grid gap-2">
                {step.commands.map((command) => (
                  <li key={command}>
                    <code className="block rounded-lg border bg-fd-background px-3 py-2 font-mono text-xs wrap-anywhere">
                      {command}
                    </code>
                  </li>
                ))}
              </ul>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}

function LimitList({
  title,
  entries,
  color,
  Icon,
}: {
  title: string;
  entries: readonly string[];
  color: TableColor;
  Icon: typeof CheckIcon;
}) {
  return (
    <div className="min-w-0 rounded-2xl border bg-fd-card p-5 shadow-sm" style={tintStyle(color)}>
      <h3 className="font-display text-lg font-semibold">{title}</h3>
      <ul className="mt-3 grid gap-2.5 text-sm text-fd-muted-foreground sm:text-base">
        {entries.map((entry) => (
          <li key={entry} className="flex gap-2.5">
            <Icon aria-hidden="true" className="mt-1 size-4 shrink-0 text-(--tint)" />
            <span className="min-w-0">{entry}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function LimitsSection({ limits }: Pick<SearchPage, "limits">) {
  return (
    <section id="limits" aria-labelledby="limits-heading" className={sectionClassName}>
      <SectionHeading
        headingId="limits-heading"
        query="SELECT kept, left_out FROM import_log;"
        title={limits.title}
        description={limits.description}
      />
      <div className="mt-8 grid gap-4 lg:grid-cols-2">
        <LimitList title={limits.keptTitle} entries={limits.kept} color="teal" Icon={CheckIcon} />
        <LimitList
          title={limits.leftOutTitle}
          entries={limits.leftOut}
          color="slate"
          Icon={MinusIcon}
        />
      </div>
    </section>
  );
}

/** The questions, and where to go from here: the docs, and other search pages. */
function QuestionsAndLinks({ searchPage }: { searchPage: SearchPage }) {
  return (
    <section
      id="questions"
      aria-labelledby="questions-heading"
      className={`${sectionClassName} pb-16 sm:pb-20`}
    >
      <SectionHeading
        headingId="questions-heading"
        query="SELECT answer FROM questions;"
        title={`Questions about ${searchPage.name}`}
        description="Short answers, each with the page that says more."
      />
      <QuestionList questions={searchPage.questions} />
      <DocsLinks links={searchPage.docsPages} tint={tintStyle("blue")} />
      {searchPage.related.length > 0 && (
        <nav aria-label="Related pages" className="mt-3 flex flex-wrap gap-3">
          {searchPage.related.map(searchPageById).map(({ id, path, name }) => (
            <ArrowLinkButton key={id} href={`${basePath}${path}`} tint={tintStyle("teal")}>
              {name}
            </ArrowLinkButton>
          ))}
        </nav>
      )}
    </section>
  );
}

/** The layout all search pages share (#1586), in the look of the landing page. */
export function SearchPageView({ searchPage }: { searchPage: SearchPage }) {
  return (
    <div className="flex flex-col">
      <SearchPageIntro searchPage={searchPage} />
      <ExampleSection example={searchPage.example} />
      <StepsSection steps={searchPage.steps} />
      <LimitsSection limits={searchPage.limits} />
      <QuestionsAndLinks searchPage={searchPage} />
    </div>
  );
}
