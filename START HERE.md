# help.domains

**Try it:** open the `website` folder and double-click `index.html`. The checks are live, so use real domains.

One part can't run from your computer: the deeper website check (error codes, certificate dates). It starts working once the site is on web hosting with PHP. Until then the site uses a simpler "does it load" test.

## What's in here

- `website`: the finished site. This is the only folder visitors can see.
- `source`: what the pages are built from. You don't need it unless you're changing the site.
- `LATER IDEAS.md`: ideas saved for later.

## Putting it online

The project lives in a private GitHub repository. cPanel keeps a copy of all of it in its own folder, and help.domains shows only the `website` folder inside that copy. Everything else stays private.

To update the live site: in cPanel, open **Git Version Control**, click **Manage** next to help.domains, open **Pull or Deploy**, and click **Update from Remote**.

It needs PHP 7.4 or newer with curl. It has no database and no paid services.

## Changing it

- Guide text: `source/content/guides.mjs`
- Home page, about page, header and footer: `source/build.mjs`
- Answers: `website/assets/rules.js`
- What the “ask in your own words” box understands: `website/assets/ask.js`. If someone asks something it misses, add the sentence to `source/tests/ask.test.js` first, then teach it.
- After any change, run `node source/build.mjs`, then `node --test source/tests/*.test.js`

The guides describe other companies' menus, which change. Recheck them every few months. Each guide has its own `checked` date in `guides.mjs`. Change it only when you’ve really rechecked that page.
