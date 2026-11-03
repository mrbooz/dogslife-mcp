# DogsLife MCP server

Puppy and dog care calculators for AI assistants, from [DogsLife](https://dogslifeapp.com), the dog and puppy tracker for Android and iPhone.

[![DogsLife: Puppy & Dog Calculators MCP server](https://mcprush.com/badge/dogslife-mcp/card.svg)](https://mcprush.com/to/dogslife-mcp?ref=badge)

- **Endpoint:** `https://dogslifeapp.com/mcp` (Streamable HTTP, read-only, no sign-in)
- **MCP Registry:** `com.dogslifeapp/dogslife`
- **Languages:** answers come back in the language the user writes in (23 languages)
- **Setup guide:** [dogslifeapp.com/connect.html](https://dogslifeapp.com/connect.html)

## Tools

| Tool | What it does |
| --- | --- |
| `calculate_puppy_potty_schedule` | Potty schedule for a puppy aged 8 to 52 weeks: how long it can hold it, how often to go out, night trips, a sample day with clock times |
| `calculate_puppy_sleep_needs` | Typical sleep per 24 hours for 8 weeks to 24 months, how much the night covers, nap hours left and the nap pattern |
| `calculate_dog_walk_needs` | Daily walking and exercise for a dog's age, size and energy level |
| `calculate_puppy_feeding_schedule` | Meals a day for the puppy's age, meal times and when to switch to adult food |
| `calculate_puppy_adult_weight` | Estimated adult weight from age and current weight |
| `calculate_dog_human_age` | A dog's age in human years (AVMA chart) |

Results come back as text plus a card with a summary and a day timeline (MCP Apps / ChatGPT Apps UI resource).
General guidance from vet and kennel-club sources, not veterinary advice.

## Connect

Claude Code:

```bash
claude mcp add --transport http dogslife https://dogslifeapp.com/mcp
```

Any MCP client that supports remote servers: add `https://dogslifeapp.com/mcp` as a Streamable HTTP server.

## Code

TypeScript on the official MCP SDK, deployed as a Firebase Cloud Function. `src/calc.ts` holds the maths, ported one to one from the
calculators on dogslifeapp.com; `src/format.ts` builds the text and card; `src/server.ts` registers the tools. The build and parity tests
run inside the DogsLife website repository (they read its calculator pages and translations), so this copy is for reading, not building.

## Contact

hello@dogslifeapp.com · DogsLife is made by mrbooz AB, Sweden.
