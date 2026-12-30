# SurveyInsight

**Turn a pile of student feedback comments into themes, without sending them anywhere.**

Course surveys produce hundreds of free-text comments that are slow to read and sensitive to share. SurveyInsight helps lecturers, programme leads, quality assurance teams and office staff group them, count them, pick example quotes and spot comments that need a person quickly.

## Features

- Opens a CSV export, keeps only the comment column and throws the rest away
- Hides emails, links, phone and ID numbers, names after titles, and any names you list
- Editable theme list with word matching; optional grouping by meaning with a local model
- Counts, shares and example quotes per theme
- "Read these first" list for possible self-harm, violence, bullying, abuse, safety hazards and distress
- A person must confirm the quotes before the report can be downloaded or printed
- CSV export with formula injection protection

## Offline and private

Everything runs in your browser with no AI model and no internet. Comments are not uploaded or saved. Only the theme list is stored, in this browser's local storage. The page's Content Security Policy allows it to contact only `127.0.0.1:11434` (Ollama on your computer).

## Anonymity

- Comments are sorted alphabetically, so their order cannot be matched to survey rows.
- Themes with fewer than 3 comments (you can change this) show no quotes.
- Flagged comments are never used as example quotes and are not in the report. They have their own download, to be shared only with the person responsible for safeguarding.

**This is not a guarantee of anonymity.** Names without a title, unusual events, writing style and small groups can still identify someone. Read the quotes before you share them.

## Flagged comments

The check is a short list of English word patterns. It raises false alarms and **it will miss things**, including hints, slang, spelling mistakes and other languages. It is not a safeguarding system. Someone must still read every comment, and follow your institution's procedure for anything worrying. If someone may be in immediate danger, contact emergency services.

## Use it

1. Open `index.html`.
2. Open a survey CSV ([fictional example](examples/survey.csv)) and choose the comment column, or paste one comment per line.
3. List any names to hide, adjust the themes if you like, and press **Find themes**.
4. Read the flagged list, then the themes and the comments.
5. Tick the confirmation box to download or print the report.

## Optional local AI models

1. Install [Ollama](https://ollama.com). For grouping run `ollama pull embeddinggemma` (about 620 MB, needs Ollama 0.11.10 or newer, [Gemma Terms of Use](https://ai.google.dev/gemma/terms)). For the second look run `ollama pull qwen3:4b` (about 2.5 GB, [Apache 2.0](https://huggingface.co/Qwen/Qwen3-8B)). Both need internet once.
2. Set the environment variable `OLLAMA_NO_CLOUD=1` and restart Ollama.
3. Serve this folder, then open <http://127.0.0.1:8000>:

```
python -m http.server 8000 --bind 127.0.0.1
```

4. In the report, open the local AI section and press **Find my models**.

**Group by meaning** puts comments with similar embeddings together. Group names are just their most common words, so rename them. **Look for more comments to read first** can only add flags, never remove one. The model receives the redacted comments.

## How word grouping works

Each theme line is a name followed by words or phrases. Comments are lower-cased and lightly stemmed, and matched on whole words. One comment can be in several themes.

## Limits

- Word matching does not understand meaning, sarcasm or negation. "Not clear" and "clear" land in the same theme.
- No sentiment or score is given.
- The accuracy of the themes, the flags and any model has not been measured.
- Built for English.
- Reads CSV, tab-separated or plain text, not `.xlsx`. Save spreadsheets as CSV first.
- Nothing is saved. Download what you need before you close the page.

## Run the tests

Needs [Node.js](https://nodejs.org) 20 or newer.

```
node --test
```

## Ideas for contributions

- Flag patterns and stemming for other languages
- Compare two terms
- Read `.xlsx` files

## License

[MIT](LICENSE)
