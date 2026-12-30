# quizaroni-textbooks

Key terms and definitions from [OpenStax](https://openstax.org) textbooks, by chapter, as JSON for [Quizaroni](https://github.com/yusufaf/quizaroni).

This project isn't affiliated with or endorsed by OpenStax.

## Data

There are two feeds with the same layout. `v1/` is plain text only. `v2/` also has the entries whose equations need LaTeX, written between `\(` and `\)`, or `\[` and `\]` for an equation on its own line. It's checked against [KaTeX](https://katex.org).

- `v1/index.json` lists the books, with their license and card counts. `unavailable` holds the OpenStax books that have no glossary this build can use.
- `v1/books/<slug>.json` holds one book: its chapters, each with `cards` of `term` and `definition`. `skipped` counts the entries left out because the feed can't show them, such as images and, in `v1/`, equations with fractions and some subscripts. Simple equations are written on one line in both.

## Licenses

The files in `v1/` and `v2/` are adapted from OpenStax books and **aren't covered by this repository's MIT license**. Each one is under its book's own license, named in the file: CC BY-NC-SA 4.0 for most, which rules out commercial use, and CC BY 4.0 for a few. To reuse one, keep its `attribution` and say what you changed.

OpenStax also asks that its books not be used to train large language models, or put into generative AI tools, without its written permission.

The code is under the [MIT license](LICENSE).

## Build

```sh
bun install
bun test
bun run build
```

The build needs `git` and a signed-in `gh`. It reads each book from its public source repository. For books that have none, it reads the key terms pages on openstax.org.

A workflow runs the build every week and opens a pull request when something changed. The build fails if a book disappears, loses more than 20% of its cards or changes license. If the change is right, run the workflow by hand with **accept_changes** on.
