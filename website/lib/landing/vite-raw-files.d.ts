// The app loads its templates' documents with Vite's `?raw`; the facts test imports the app's list
// of templates, never the documents, and the type check needs to know what such an import is.
declare module "*?raw" {
  const text: string;
  export default text;
}
