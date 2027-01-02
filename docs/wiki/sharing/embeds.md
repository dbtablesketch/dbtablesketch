---
title: Embeds
searchTitle: Embed an ER diagram in a web page
description: Show a public diagram, its documentation, or a private diagram for people with access inside another web page.
---

A diagram on a self-hosted server can be shown inside another page, such as a
wiki or your project's documentation. There are two kinds:

- a [public](./public-link.md) diagram, for everyone who can open the page;
- a [private](#a-private-diagram) one, for people who sign in and have access
  to it.

Everyone who can open the diagram in the editor can copy the HTML for it.

## A public diagram

1. Make the diagram [public](./public-link.md#make-a-diagram-public), if it is
   not yet.
2. Choose **Share > Embed**.
3. Under **What to show**, choose **Canvas** for the diagram or **Docs** for its
   [documentation](../editor/docs-view.md). A preview shows how it looks.
4. Click **Copy**, and paste the HTML into your page:

```html
<iframe src="https://diagrams.example.com/embed/SHARE-ID" title="Online shop" width="100%" height="600" style="border: 0" allow="fullscreen" allowfullscreen></iframe>
```

Change `width` and `height` to fit. The two `fullscreen` parts let visitors
open the diagram on the whole screen.

## A private diagram

1. In the editor of the private diagram, choose **Share > Embed**.
2. Click **Copy**, and paste the HTML into your page.

It shows the diagram only, not its documentation. The HTML has the diagram's
name in `title`. Change that if readers of your page should not know the name.

In place of the diagram, readers first see **Sign in to see this diagram.**
**Sign in** opens a small window of your server, where they sign in if they are
not yet. The window closes by itself and the diagram shows. Only people with
[access](../working-together/access.md) see it, and **Can view** is enough.
Others read **You do not have access to this diagram.**

Readers sign in again after 8 hours, when they load the page again, and after
they sign out of the server. If their access is taken away, the diagram goes
from the page within about 30 seconds.

If you make the diagram public later, this HTML still asks people to sign in.
Copy the HTML again for an embed that everyone can see.

## What visitors can do

They can drag to move around and zoom. The bar has **Fit to view**, zoom
buttons, **Full screen** and **Open in DBTableSketch**. That opens the
[public page](./public-link.md#what-visitors-see) in a new tab, or the editor
for a private diagram. Nothing can be changed in the embed.

The embed follows every save, within about 30 seconds.

## If it does not show

- **This diagram is not shared.** The diagram is private again or has a new
  link. Copy the HTML again.
- **The sign-in window does not open.** The browser blocked it. Allow pop-ups
  for the page and click **Sign in** again.
- **The space stays empty.** If your page uses HTTPS, your server must too. See
  [HTTPS and a proxy](../self-hosting/https-and-proxy.md). A proxy that adds its
  own [frame headers](../self-hosting/https-and-proxy.md#pages-in-other-sites)
  also blocks embeds.
- **The HTML shows as text, or disappears.** The site does not allow embeds in
  its pages; GitHub does not in a README. Use the
  [picture with a link](./public-link.md#put-it-in-a-readme-or-a-pull-request).
