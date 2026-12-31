// How an HTML file holds the diagram (EX-14, D33): the names its writer, its own script and its reader
// share. Files are out there with them, so they never change.

/**
 * The attribute of the `<template>` that holds the document as a snapshot link's data: compressed
 * with `deflate-raw`, in base64url.
 */
export const diagramDataAttribute = "data-dbtablesketch-diagram";
