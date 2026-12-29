# Company story

A page that turns one made-up company's filings into a story a business owner can read in a minute. Take-home project for FileSure.

**Live page:** https://22bca10042-kartik.github.io/company-story/

![The top of the page on a laptop](docs/screenshot.png)

## Problems found in the data

| # | Problem | What the page does |
|---|---|---|
| 1 | 2023-24 accounts (S1239) say ₹8.91 **lakh**, between years of ₹6.38 crore and ₹11.25 crore | Keeps the filed figure, shows ₹8.91 crore beside it as a suggestion, and marks the year "Needs verification". No growth figure uses it |
| 2 | No accounts for 2020-21 in the list | Leaves the year blank, with no estimate. 2021-22 has no yearly growth figure. It is compared with 2019-20, and the page says that is two years earlier |
| 3 | Loan repaid (S1190, June 2019) before it was registered (S1102, January 2020) | Shows the loan as "Not confirmed", with no balance. The filing number suggests the date may have been typed wrong |
| 4 | Two sets of accounts for 2021-22 (S1166, S1171) | Uses S1171, which is marked "Revised", and shows what the first version said |
| 5 | Five annual returns not in the list | Says so. 2024-25 is not counted, because it was not due when the list ends |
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
| `src/domain/story.ts`, `turns.ts` | Turn the checked filings into the headline, turning points, chart figures and yearly chapters |
| `src/domain/exports.ts` | Writes the checklist and the CSV and JSON downloads |
| `src/ui/` | React components. They show the story and make no decisions about the data |

The checks and the story hold no names, amounts or filing numbers from Tarangini's file. The only financial years written into them are 2019-20 and 2020-21, for the Covid extensions of the yearly meeting. The company's name appears only in the page's title, links and footer, and in the cut-off sample file. Other companies' files open if they use the same layout; forms the page does not know are listed as "not understood". To add a check, write one function and add it to the list in `src/domain/checks/index.ts`.

## Decisions

- **Never replace a filed figure.** Another unit is suggested only if the years before and after both disagree with the filed one and another unit fits. On the chart, filed bars are solid. "With suggestion" adds the suggestion as a dashed outline.
- **Build nothing on a doubtful figure.** A year that needs verification is left out of growth, milestones and the headline.
- **Say how sure we are.** Labels separate what is settled, suggested, contradictory, probably a mistake, merely unusual, and unanswered.
- **"Not in this list", not "missing".** The page cannot see the official record, so it does not say a form was never filed.
- **Serious problems first.** Minor ones, and all of them on a phone, show one line with the details one tap away.
- **A checklist to take away.** One button copies everything that still needs checking.
- **No server.** Files are read in the browser and never uploaded.

## Known limits

- Two wrong units in a row get no suggestion. The page marks the sudden change instead.
- The limits for "too large a jump" (10 and 30 times) are judgements, not rules.
- Due dates use the usual last dates, with longer for a new company's first year, not each company's real meeting date. One Person Companies have different dates, which the page does not handle.
- The list cannot show whether a Registrar allowed a company a later 2020-21 meeting. The page says so and does not call those accounts on time.
- CHG-4 is for a charge settled in full. If its amount does not match the loan, the page shows "Not confirmed" and no balance.
- DIR-12 and CHG-1 are not read, because each form can mean several things.
- Opened on a real phone for a visual check only. Not tested in Safari or with a business owner.

## How it was tested

- Every figure, problem and headline for Tarangini is checked against expected values.
- 3,000 randomly damaged copies of the file must each give a story or a clear message, never a crash or stray text.
- A 24,000-record file must open within three seconds.
- Loans, impossible dates and amounts, form names and doubtful figures each have their own tests.
- Browser tests in Chromium cover the chart by mouse and keyboard, problem links, good and bad files, downloads, search, the checklist and a lost connection.
- An axe audit runs at 320, 375 and 1366 pixels wide, on the main page and the four awkward files below.

## Awkward files

Add these to the page address, or use "Open a file": `?try=empty`, `?try=broken`, `?try=damaged`, `?try=long`.

## Run it

```
npm install
npm run dev
npm test
npm run build
npx playwright install chromium
npm run test:browser
```

The browser tests use the built page, so build first. Pushing to `main` runs all the tests and publishes to GitHub Pages. In the repository settings, set Pages → Source to "GitHub Actions" first.
