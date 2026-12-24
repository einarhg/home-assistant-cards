# Languages

The cards speak English and [Icelandic](is.json). A screen has the language that whoever is signed in has chosen in their Home
Assistant profile, or the one in [`home.language`](../docs/settings.md#home) for the whole home. When the cards don't have it, it is
English. All of this is new in 1.3.0. Older cards are in English, and take the settings for it for a mistake.

## Correct a text

| For | How |
|---|---|
| Your own home, at once | Open the page `/home-cards` as an administrator and press **Texts**. Search for what the screen says, change it and save |
| Every home | Change it in the language's file here. Homes get it with the next [release](../docs/development.md#releases) |

A file has the English on the left and the translation on the right, by where they show:

```json
"Lights": {
  "Brightness": "Birta",
  "Dim to 30%": "Deyfa í 30%",
```

Change only what is on the right, between its quotes. On GitHub the pencil above the file does that without a copy of the project.
No test depends on how something is worded. They only say what can't work: a line that is missing, a name in braces that nothing
fills in, or a text that doesn't fit on a screen.

What you say differently at home is kept in `texts` of [the home's settings](../config/README.md), and wins over the file. If it is
better for everybody, put it in the file too.

## What a line looks like

| In the English | What it is |
|---|---|
| `{name}` | Filled in when it shows. Keep it, wherever it belongs in the sentence |
| `{room:lower}` | The same in small letters. Leave out `:lower` where a name keeps its capital |
| `Open [button]` | The note in brackets tells apart what is one word only in English. Nobody sees it, so leave it out |
| `{n} light on\|{n} lights on` | Goes with a number. On the right is one text for every number, or one for each form that the language has: `{ "one": "…", "other": "…" }` |

- `<`, `>`, `"` and `&` can't be in a text. Use “ ” for quotes, or what the language has.
- Keep it as short as the English. A button on a phone has little room.
- `name` is what its speakers call the language. `clock` is how it writes the time, 12 or 24 hours, unless the Home Assistant profile says
  otherwise. `decimal` is what stands between 21 and 5.

What isn't in the files: the names of rooms, devices and buttons, which are in the settings of the home, and what a device says
that the cards have no word for. It shows as it is, and the page **Texts** can give it other words.

## Add a language

1. Copy `is.json` to a file named after the language's code in Home Assistant, such as `de.json`, and translate what is on the right.
   An LLM can write the first version. Then somebody who speaks the language should read it on the screen.
2. Add it to `FILES` in [src/core/languages.ts](../src/core/languages.ts), and run `npm run reference`.
3. `npm test` says what is missing or doesn't fit.

A language that is written from right to left needs work on the layout first.

## For whoever changes the code

Every text on the screen goes through `say` in [src/core/say.ts](../src/core/say.ts): `say('Close')`, `say('{name} is offline', { name })`,
or `sayCount(n, '{n} light on|{n} lights on')` with a number. A new one is written in every file here at once: TypeScript refuses it
until it is, and a test finds the ones that nothing uses any more.

- **Ask for it when it is drawn.** What `say` gives can't be kept in a constant of a file: when that runs, nobody knows the language yet.
  A table of texts has the English ones, with the type `Word`.
- **Decide by what a device reports,** never by the word that is shown for it.
- **Whole sentences.** Pieces that are put together in English come in another order elsewhere. A text for each case is better than one with
  a hole for a word.
- **`esc` as always** around a text that names or states fill in. One without holes is safe as it is.
- **What a device says** goes through `humanize` or `sayWord`. They know the usual words, and leave the others as they are.
- **Numbers and dates:** `oneDecimal`, `numberText`, `timeText`, `dateText`. A browser may not know the language: Chrome knows no Icelandic.
- **For people who work on it,** the browser's console, Home Assistant's log and the tools stay English.
