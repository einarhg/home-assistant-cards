# Any home, set up by an LLM: what was decided, and what is left

On 23 December 2026 the project moved from one home's dashboards to cards for any home. This is why it looks the way it
does. How things work now is in the other documents, and the plan that led here is in the history of this file.

**The goal.** Someone gives an LLM a map of their home, a connection to their Home Assistant through ha-mcp, and answers
to [a standard list of questions](setup.md#the-questions). They end up with working dashboards. Nobody changes `src/` on
the way, with one exception: when the home has a device the project doesn't know, the LLM says so and offers to write a
module for it.

## Decisions

| Decision | Why |
|---|---|
| A home's settings live in its Home Assistant, in the configuration of a hidden dashboard | People can edit them there, and an LLM with ha-mcp alone can. A change needs no build. Only people who can log in see the floor plan, which files in `www` don't guarantee. No integration in Python is needed for it |
| Anybody may use it: MIT licence | |
| New device modules belong in this repository, with made-up names, unless they are [private](devices.md#private-or-a-pull-request) | Every home with that device gets it |
| The code of a private module is in the settings, not in a file | It needs no connection to Home Assistant's folders and no build. An LLM with ha-mcp alone can write it, backups have it, and only people who can log in can read it |
| One kind for any device without its own, with a small fixed set of answers and no HTML from a module | A home doesn't wait for a pull request and a release to see its mower. What homes draw themselves would have to be kept working for ever |
| One file for all cards | One thing to install, one resource, one version. Home Assistant loads every card on every dashboard anyway |
| Devices are a list, each with a kind, a room and an ID | A home can have none, one or several of anything |
| Dashboards have almost no options of their own | The same fact in two places goes wrong. What differs between two screens is still an option |
| Walls, doors, windows and furniture are data | An LLM places a door between two points far more reliably than it draws one |
| The texts are in English in the code, where they belong, and every other language is one file with the English beside each translation | Whoever speaks the language can correct a line without knowing the code. TypeScript refuses a text that isn't in the file. What a library for translations adds isn't needed for less than a thousand texts |
| A screen has the language of whoever is signed in, and a home's own words win over the cards' | One home can have people with different languages. A wrong translation is corrected where it is seen, without a release |
| Three example homes in the tests: a flat with everything, a townhouse with only private modules, a room without devices | What only works in one home shows at once |

## What is left

- **Prove it with somebody new.** An LLM that has never seen the project, a home it doesn't know, and a person who only
  answers questions. Everything where it gets stuck is a fault in [setup.md](setup.md), the checks or the code. The
  parts are tested, the whole path by a stranger isn't.
- **Kinds of devices** nobody has asked for yet, such as window sensors. If several homes write the same module for
  [any other device](devices.md#any-other-device), it should become a kind.

## Left out on purpose

- Languages that are written from right to left. The layout would need work, and nobody has asked for one.
- Several homes in one dashboard, and a visual editor for the floor plan.
- An integration in Python that does the work of the helpers and blueprints. It would be a second language and a second
  thing to install. Think again if the Home Assistant side outgrows blueprints.
