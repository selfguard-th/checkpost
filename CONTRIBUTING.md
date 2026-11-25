# Contributing

Thanks for helping. Three rules come before everything else.

1. **No real posts, ever.** Not in rules, tests, issues, pull requests or screenshots. Not your own and not anyone else's. Write a mild synthetic example instead.
2. **No network.** No CDN, analytics, fonts, fetch calls or backend. The tests reject them.
3. **Own data only.** No feature may read an account by logging in, scraping, or taking a username or URL as input.

## Adding or changing a rule term
- Edit the right file in `rules/`. Each term needs `t` (plain text) or `re` (regular expression) and a weight `w` from 1 to 3.
- Use neutral wording: a topic word or a tone word, not a slur aimed at a named person and not a quoted phrase from a real case.
- Say in the pull request why the term matters and what harmless text it might wrongly catch. If it catches common harmless text, add a guard to the "false-positive guards" test.
- A mention on its own should score low. Risk should come from a topic combined with tone (see `rules/modifiers.json`).

## Code
```bash
node scripts/build.js   # rebuild index.html
node test/run.js        # must pass; commit the rebuilt index.html
```
Keep `src/core.js` free of browser-only code so the tests can run it in Node. No dependencies.

This project is not legal advice, and contributions do not make it so.
