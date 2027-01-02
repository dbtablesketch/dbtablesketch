import { expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";

import { DescriptionText } from "../../components/reference/description-text";
import { FieldList } from "../../components/reference/field-list";
import { htmlInDescription } from "../../scripts/fixtures/html-in-description";
import { splitCode, splitParagraphs } from "./description-parts";

test("WS-08.2 a description has its paragraphs, their names and its code", () => {
  expect(splitParagraphs("First with `code`.\n\n**Limits.** Second.")).toEqual([
    {
      title: null,
      parts: [
        { kind: "text", text: "First with " },
        { kind: "code", text: "code" },
        { kind: "text", text: "." },
      ],
    },
    { title: "Limits", parts: [{ kind: "text", text: "Second." }] },
  ]);
});

test("WS-08.6 a lone backtick, stars and a Markdown link stay as they are written", () => {
  const text = "a ` b **c** [link](https://example.com)";
  expect(splitCode(text)).toEqual([{ kind: "text", text }]);
});

test("WS-08.6 HTML in a description and in a field leaves no element of its own", () => {
  const markup = renderToStaticMarkup(
    <>
      <DescriptionText text={`Text ${htmlInDescription} \`${htmlInDescription}\``} />
      <FieldList
        fields={[
          {
            name: "<i>name</i>",
            isRequired: true,
            typeText: "string",
            objectName: null,
            description: htmlInDescription,
            allowedValues: ['"<u>"'],
            rules: ["matches <s>"],
            fields: [],
          },
        ]}
      />
    </>,
  );
  expect(markup).not.toMatch(/<(img|b|i|u|s|a)[\s>]/);
  expect(markup.split("&lt;img src=")).toHaveLength(4);
});
