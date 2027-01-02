# Languages

The cards speak English, [Icelandic](is.json), [French](fr.json) and [German](de.json). Each screen follows the signed-in
person’s Home Assistant profile, including regional choices such as `fr-CA` and `de-AT`. An unsupported language falls back
to English. To use one language on every screen, set [`home.language`](../docs/settings.md#home) to `en`, `is`, `fr` or `de`.

## Correct a text

| For | How |
|---|---|
| Your own home, at once | As an administrator open **Settings** behind the heart of the Home Map, or the page `/home-cards`, and press **Texts**. Search for what the screen says, change it and save |
| Every home | Change it in the language's file here. Homes get it with the next [release](../docs/development.md#releases) |

Translations are grouped by screen under `texts`. The English key stays on the left. For example, this excerpt comes from [Icelandic](is.json).

```json
{
  "Lights": {
    "Brightness": "Birta",
    "Dim to 30%": "Deyfa í 30%"
  }
}
```

Change only what is on the right, between its quotes. On GitHub the pencil above the file does that without a copy of the project.
No test depends on how something is worded. They only say what can't work: a line that is missing, a name in braces that nothing
fills in, or a text that doesn't fit on a screen.

Local overrides in [`texts`](../docs/settings.md#texts) take precedence over the language file. Offer improvements for other homes separately.

## What a line looks like

| In the English | What it is |
|---|---|
| `{name}` | Filled in when it shows. Keep it, wherever it belongs in the sentence |
| `{room:lower}` | The same in small letters. Leave out `:lower` where a name keeps its capital |
| `Open [button]` | The note in brackets tells apart what is one word only in English. Nobody sees it, so leave it out |
| `{n} light on\|{n} lights on` | Goes with a number. On the right is one text for every number, or one for each form that the language has: `{ "one": "…", "other": "…" }` |

- For quotes, use “ ” or what the language has.
- Keep it as short as the English. A button on a phone has little room.
- `name` is what its speakers call the language. `clock` is how it writes the time, 12 or 24 hours, unless the Home Assistant profile says
  otherwise. `decimal` is what stands between 21 and 5.
- Set `keepCase` to `true` when names and words keep their capital in the middle of a line, as in German.
- Use every form returned by `Intl.PluralRules` for counted texts that vary. French uses `one` for 0 and 1, `many` for
  whole multiples of a million above zero and `other` for the remaining whole numbers.

What isn't in the files: the names of rooms, devices and buttons, which are in the settings of the home, and what a device says
that the cards have no word for. It shows as it is, and the page **Texts** can give it other words.

## Add a language

1. Copy `is.json` to a file named after the language's code in Home Assistant, such as `es.json`, and translate what is on the right.
   An LLM can write the first version. Then somebody who speaks the language should read it on the screen.
2. Add it to `files` in [src/core/languages.ts](../src/core/languages.ts), and run `npm run reference`.
3. Run the [test suite](../docs/development.md#tests) to check coverage and layout. Update the language lists here and in the [README](../README.md#customize-your-home).

A language that is written from right to left needs work on the layout first.

## For whoever changes the code

Every text on the screen goes through `say` in [src/core/say.ts](../src/core/say.ts): `say('Close')`, `say('{name} is offline', { name })`,
or `sayCount(n, '{n} light on|{n} lights on')` with a number. A new one is written in every file here at once: TypeScript refuses it
until it is, and a test finds the ones that nothing uses any more.

- **Ask for it when it is drawn.** What `say` gives can't be kept in a constant of a file: when that runs, nobody knows the language yet.
  A table of texts has the English ones, with the type `Word`.
- **Decide by what a device reports,** never by the word that is shown for it.
- **A few words below a field.** Say what somebody needs to choose, and nothing that the name says already: "Made by a blueprint." At most
  two short sentences. How it all works belongs in the docs.
- **Numeric defaults.** Use `defaultNumber` on the label to show the fallback in an empty field. Keep the number out of the translated hint.
- **Whole sentences.** Pieces that are put together in English come in another order elsewhere. A text for each case is better than one with
  a hole for a word.
- **What a device says** goes through `humanize` or `sayWord`. They know the usual words, and leave the others as they are.
- **Numbers and dates:** `oneDecimal`, `numberText`, `timeText`, `dateText`. Use these helpers for consistent results even when the browser lacks locale data.
- **For people who work on it,** the browser's console, Home Assistant's log and the tools stay English.
