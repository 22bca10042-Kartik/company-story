# Company story

A page that turns one made-up company's filings into a story a business owner can read in a minute. Take-home project for FileSure.

## Problems found in the data

| # | Problem | What the page does |
|---|---|---|
| 1 | 2023-24 accounts (S1239) say ₹8.91 **lakh**, between years of ₹6.38 crore and ₹11.25 crore | Reads them as crores and marks this as a best reading, not a fact |
| 2 | No accounts for 2020-21 | Leaves the year blank, with no estimate and no growth figure across the gap |
| 3 | Loan repaid (S1190, June 2019) before it was registered (S1102, January 2020) | Treats the loan as repaid but keeps the date out of the story. The filing number suggests 2023 |
| 4 | Two sets of accounts for 2021-22 (S1166, S1171) | Uses S1171, which is marked "Revised" |
| 5 | Five annual returns missing | Says so. 2024-25 is not counted, because it was not due when the list ends |
| 6 | Accounts in rupees, lakhs and crores | Converts everything to rupees first |
| 7 | S1081 listed twice | Counts it once |
| 8 | 2019-20 accounts filed on 12 January 2021, out of number order | Uses the figures. Covid rules extended that year's meeting date, so they may have been on time |
| 9 | One date written as 29/10/2019 | Reads it day first |

## How it works

```
filings.json → readFile → checks → story → page
```

| Part | Job |
|---|---|
| `src/domain/readFile.ts` | Opens the file, rejects what cannot be read and says why |
| `src/domain/checks/` | One file per kind of problem. Each check takes the filings and returns them with the problems it found |
| `src/domain/story.ts` | Turns the checked filings into the headline, chart figures and yearly chapters |
| `src/ui/` | React components. They show the story and make no decisions about the data |

Nothing about Tarangini is written into the code, so any file with the same layout works. To add a check, write one function and add it to the list in `src/domain/checks/index.ts`.

## Decisions

- **Correct only with evidence on both sides.** A unit is changed only if the years before and after both disagree with it and another unit fits. At the start or end of the record, the page reports the jump and changes nothing.
- **Show the original.** "As filed" on the chart shows the figures before any correction, and every problem links to its filings.
- **Separate settled from unsettled.** Each problem is marked "Settled", "Our best reading" or "Needs an answer".
- **Serious problems first.** Minor ones show only what was done, with the details one tap away.
- **A checklist to take away.** One button copies everything that still needs checking.
- **No server.** Files are read in the browser and never uploaded.

## Known limits

- Two wrong units in a row can escape the unit check.
- Due dates use the usual 30 October and 29 November, not each company's meeting date.

## How it was tested

- Every figure, problem and headline for Tarangini is checked against expected values.
- 3,000 randomly damaged copies of the file must each give a story or a clear message, never a crash or stray text.
- A 24,000-record file must open within three seconds.
- The page was checked in a browser at 320, 375 and 1366 pixels wide, with an axe accessibility audit.

## Awkward files

Add these to the page address, or use "Open a file": `?try=empty`, `?try=broken`, `?try=damaged`, `?try=long`.

## Run it

```
npm install
npm run dev
npm test
npm run build
```

Pushing to `main` runs the tests and publishes to GitHub Pages. In the repository settings, set Pages → Source to "GitHub Actions" first.
