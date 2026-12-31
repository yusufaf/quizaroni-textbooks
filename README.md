# quizaroni-textbooks

Key terms and definitions from [OpenStax](https://openstax.org) textbooks, word lists from open language courses, and phrases from [Wikivoyage](https://en.wikivoyage.org) phrasebooks, by chapter, as JSON for [Quizaroni](https://github.com/yusufaf/quizaroni).

This project isn't affiliated with or endorsed by OpenStax, the University of Iowa or Wikivoyage.

## Data

There are two feeds with the same layout. `v1/` is plain text only. `v2/` also has the entries whose equations need LaTeX, written between `\(` and `\)`, or `\[` and `\]` for an equation on its own line. It's checked against [KaTeX](https://katex.org).

- `v1/index.json` lists the books, with their license and card counts. `unavailable` holds the OpenStax books that have no glossary this build can use.
- `v1/books/<slug>.json` holds one book: its chapters, each with `cards` of `term` and `definition`. `skipped` counts the entries left out because the feed can't show them, such as images and, in `v1/`, equations with fractions and some subscripts. Simple equations are written on one line in both.

### Language books

`languageBooks` in the index lists the language courses and phrasebooks. They're apart from `books`, and have more fields: `publisher`, and `termLanguage` and `definitionLanguage` as BCP 47 tags. A course's chapters also have a `label`, the book's own name for the lesson. Both feeds hold the same cards for them.

| Course | By | License |
|---|---|---|
| [Semillas: Elementary Spanish I](https://pressbooks.uiowa.edu/elementary-spanish-i/) | Gabriela Olivares, eden jones, Rachel Klevar and Giovanni Zimotti, University of Iowa | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| [Semillas: Elementary Spanish II](https://pressbooks.uiowa.edu/elementary-spanish-ii/) | Rachel Klevar, Gabriela Olivares and Giovanni Zimotti, University of Iowa | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |

The words and translations are the books' own. Entries that don't work as cards are left out: unfinished sentences, grammar patterns such as "ir + a", verbs given with a third form, a heading, and a few misprints and mistakes. The English lesson names are ours.

| Phrasebook | By | License |
|---|---|---|
| [French phrasebook](https://en.wikivoyage.org/wiki/French_phrasebook) | Wikivoyage volunteers | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) |
| [German phrasebook](https://en.wikivoyage.org/wiki/German_phrasebook) | Wikivoyage volunteers | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) |
| [Italian phrasebook](https://en.wikivoyage.org/wiki/Italian_phrasebook) | Wikivoyage volunteers | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) |
| [Spanish phrasebook](https://en.wikivoyage.org/wiki/Spanish_phrasebook) | Wikivoyage volunteers | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) |

The phrases are the pages' own, and no teacher has checked them. Each page is read at a fixed version, named in the file's `changes`, so later edits don't get in unseen. Sound spellings, signs, sentences with a gap and entries that aren't clear are left out, along with a few mistakes. Several answers are separated by "/", or only the first is kept.

## Licenses

The files in `languages/`, `v1/` and `v2/` are adapted from the books they name and **aren't covered by this repository's MIT license**. Each one is under its book's own license, named in the file: CC BY-NC-SA 4.0 for most OpenStax books, which rules out commercial use, and CC BY 4.0 for a few and for the language courses, and CC BY-SA 4.0 for the phrasebooks, which asks that adaptations keep the same license. To reuse one, keep its `attribution` and say what you changed.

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

The weekly build only copies the language books from `languages/`. To read them from their sites again, run `bun run fetch:languages` and review what changed. It stops if a course's title, authors or license are different. For newer phrasebooks, change the version numbers in `src/wikivoyage.ts`, run `bun run fetch:languages phrasebooks`, read every changed card and update the card counts in the test. `src/phrases-left-out.ts` lists the entries we leave out by hand. The script stops if one of them is no longer on the page.
