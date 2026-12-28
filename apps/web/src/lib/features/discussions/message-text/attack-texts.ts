// Texts that try to run something, to load something or to leave their place on the page (DS-10.2).
// The unit tests here and the browser tests of the panel use the same list, as message, author name
// and table name.

export const attackTexts: string[] = [
  // Elements that run or load something.
  "<script>alert(1)</script>",
  "<ScRiPt>alert(1)</sCrIpT>",
  "<img src=x onerror=alert(1)>",
  '<img src="https://other.example/a.png">',
  "<svg onload=alert(1)><circle r=9 /></svg>",
  "<svg><script>alert(1)</script></svg>",
  '<iframe srcdoc="<script>alert(1)</script>"></iframe>',
  "<style>@import 'https://other.example/a.css';</style>",
  "<details open ontoggle=alert(1)>x</details>",
  "<a href=javascript:alert(1)>x</a>",
  '<form action="https://other.example/"><button autofocus onfocus=alert(1)>x</button></form>',
  "{@html '<img src=x onerror=alert(1)>'}",
  // Tags that nothing closes, and ends of what the text is in.
  "<img src=x onerror=alert(1)",
  '<div title="',
  "<!-- <img src=x onerror=alert(1)>",
  "--><img src=x onerror=alert(1)>",
  "</p></div></body><img src=x onerror=alert(1)>",
  "text\n\n<div>\n<img src=x onerror=alert(1)>\n</div>",
  // Addresses that run something.
  "[a](javascript:alert(1))",
  "[a](JaVaScRiPt:alert(1))",
  "[a](java\tscript:alert(1))",
  "[a](<java\tscript:alert(1)>)",
  "[a](java&Tab;script:alert(1))",
  "[a](java&#10;script:alert(1))",
  "[a](&#106;avascript:alert(1))",
  "[a](javascript&colon;alert(1))",
  "[a](&#1;javascript:alert(1))",
  "[a](javascript://example.com/%0Aalert(1))",
  "<javascript:alert(1)>",
  "[a](vbscript:msgbox(1))",
  "[a](data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==)",
  "[a](blob:https://example.com/1)",
  "[a](file:///etc/passwd)",
  "[a]\n\n[a]: javascript:alert(1)",
  // Images, which would load from another server.
  "![a](https://other.example/a.png)",
  "![a][b]\n\n[b]: https://other.example/a.png",
  "[![a](https://other.example/a.png)](https://example.com)",
  // Ways out of an attribute made from the text.
  '[a](https://example.com/"onmouseover="alert(1))',
  '[a](<https://example.com/" onmouseover="alert(1)>)',
  'https://example.com/"onmouseover="alert(1)',
  '[a](https://example.com "x\\" onmouseover=\\"alert(1)")',
  // The same inside code and quotes.
  "`<img src=x onerror=alert(1)>`",
  "```\n</code></pre><img src=x onerror=alert(1)>\n```",
  '```"onclick="alert(1)\nx\n```',
  "> <img src=x onerror=alert(1)>",
];
